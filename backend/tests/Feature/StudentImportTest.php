<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class StudentImportTest extends TestCase
{
    use RefreshDatabase;

    protected $adminUser;

    protected $adminToken;

    protected function setUp(): void
    {
        parent::setUp();

        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);
        $this->adminToken = $this->adminUser->createToken('test-token')->plainTextToken;

        $existing = DB::table('academic_years')->where('year_label', '2025/2026')->first();
        if (! $existing) {
            DB::table('academic_years')->insert([
                'year_label' => '2025/2026',
                'start_date' => '2025-09-01',
                'end_date' => '2026-06-30',
                'is_current' => true,
                'selection_open' => true,
            ]);
        }
    }

    public function test_can_import_students_from_csv()
    {
        $header = "registration_number,first_name,last_name,email\n";
        $row1 = "REG001,John,Doe,john.doe@example.com\n";
        $row2 = 'REG002,Jane,Smith,jane.smith@example.com';

        $file = UploadedFile::fake()->createWithContent('students.csv', $header.$row1.$row2);

        $response = $this->withToken($this->adminToken)->postJson('/api/students/import', [
            'file' => $file,
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'imported' => 2,
                'skipped' => 0,
            ]);

        $this->assertDatabaseHas('users', ['email' => 'john.doe@example.com', 'registration_number' => 'REG001']);
        $this->assertDatabaseHas('users', ['email' => 'jane.smith@example.com', 'registration_number' => 'REG002']);

        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        $john = DB::table('users')->where('email', 'john.doe@example.com')->first();

        $this->assertDatabaseHas('intake_students', [
            'user_id' => $john->user_id,
            'year_id' => $yearId,
            'is_active' => true,
        ]);
    }

    public function test_skips_existing_students()
    {
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        $userId = \Illuminate\Support\Str::ulid();

        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Existing',
            'last_name' => 'User',
            'email' => 'existing@example.com',
            'registration_number' => 'REG-EX1',
            'role' => 'student',
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'email' => 'existing@example.com',
            'email_canonical' => 'existing@example.com',
            'is_active' => true,
        ]);

        $header = "registration_number,first_name,last_name,email\n";
        $row1 = "REG-EX1,Existing,User,existing@example.com\n";
        $row2 = 'REG-NEW,New,User,new@example.com';

        $file = UploadedFile::fake()->createWithContent('students.csv', $header.$row1.$row2);

        $response = $this->withToken($this->adminToken)->postJson('/api/students/import', [
            'file' => $file,
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'imported' => 1,
                'skipped' => 1,
            ]);

        $this->assertDatabaseHas('users', ['email' => 'new@example.com', 'registration_number' => 'REG-NEW']);
    }

    public function test_csv_rejects_missing_registration_number()
    {
        $header = "registration_number,first_name,last_name,email\n";
        $row1 = ',John,Doe,john@example.com';

        $file = UploadedFile::fake()->createWithContent('students.csv', $header.$row1);

        $response = $this->withToken($this->adminToken)->postJson('/api/students/import', [
            'file' => $file,
        ]);

        $response->assertStatus(200);
        $data = $response->json();
        $this->assertEquals(0, $data['imported']);
        $this->assertNotEmpty($data['errors']);
    }

    public function test_csv_rejects_duplicate_registration_number()
    {
        $userId = (string) \Illuminate\Support\Str::ulid();
        DB::table('users')->insert([
            'user_id' => $userId, 'first_name' => 'Existing', 'last_name' => 'User',
            'email' => 'existing@example.com', 'registration_number' => 'REG-DUP',
            'role' => 'STUDENT', 'status' => 'ACTIVE',
        ]);

        $header = "registration_number,first_name,last_name,email\n";
        $row1 = 'REG-DUP,Different,Person,different@example.com';

        $file = UploadedFile::fake()->createWithContent('students.csv', $header.$row1);

        $response = $this->withToken($this->adminToken)->postJson('/api/students/import', [
            'file' => $file,
        ]);

        $response->assertStatus(200);
        $data = $response->json();
        $this->assertEquals(0, $data['imported']);
        $this->assertNotEmpty($data['errors']);
    }

    public function test_validates_csv_headers()
    {
        $content = 'Invalid,Format';
        $file = UploadedFile::fake()->createWithContent('bad.csv', $content);

        $response = $this->withToken($this->adminToken)->postJson('/api/students/import', [
            'file' => $file,
        ]);

        $response->assertStatus(200);
    }

    public function test_can_toggle_student_active_status()
    {
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        $userId = \Illuminate\Support\Str::ulid();

        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Test',
            'last_name' => 'Student',
            'email' => 'test@example.com',
            'role' => 'student',
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'email' => 'test@example.com',
            'email_canonical' => 'test@example.com',
            'is_active' => true,
        ]);

        $response = $this->withToken($this->adminToken)->patchJson("/api/students/{$userId}/toggle-active");

        $response->assertStatus(200)
            ->assertJson([
                'is_active' => false,
            ]);

        $this->assertDatabaseHas('intake_students', [
            'user_id' => $userId,
            'is_active' => false,
        ]);

        $response = $this->withToken($this->adminToken)->patchJson("/api/students/{$userId}/toggle-active");

        $response->assertStatus(200)
            ->assertJson([
                'is_active' => true,
            ]);
    }

    public function test_manual_import_single_student()
    {
        $response = $this->withToken($this->adminToken)->postJson('/api/students/manual', [
            'students' => [
                ['registration_number' => 'MAN001', 'first_name' => 'Alice', 'last_name' => 'Wonder', 'email' => 'alice@example.com'],
            ],
        ]);

        $response->assertStatus(200)
            ->assertJson(['imported' => 1, 'skipped' => 0]);

        $this->assertDatabaseHas('users', ['email' => 'alice@example.com', 'role' => 'STUDENT', 'registration_number' => 'MAN001']);

        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        $user = DB::table('users')->where('email', 'alice@example.com')->first();
        $this->assertDatabaseHas('intake_students', ['user_id' => $user->user_id, 'year_id' => $yearId, 'is_active' => true]);
    }

    public function test_manual_import_multiple_students()
    {
        $response = $this->withToken($this->adminToken)->postJson('/api/students/manual', [
            'students' => [
                ['registration_number' => 'MAN002', 'first_name' => 'Bob', 'last_name' => 'Builder', 'email' => 'bob@example.com'],
                ['registration_number' => 'MAN003', 'first_name' => 'Carol', 'last_name' => 'Cruz', 'email' => 'carol@example.com'],
                ['registration_number' => 'MAN004', 'first_name' => 'Dan', 'last_name' => 'Daniels', 'email' => 'dan@example.com'],
            ],
        ]);

        $response->assertStatus(200)
            ->assertJson(['imported' => 3, 'skipped' => 0]);
    }

    public function test_manual_import_skips_duplicates()
    {
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        $userId = (string) \Illuminate\Support\Str::ulid();
        DB::table('users')->insert([
            'user_id' => $userId, 'first_name' => 'Dup', 'last_name' => 'User',
            'email' => 'dup@example.com', 'registration_number' => 'DUP001',
            'role' => 'STUDENT', 'status' => 'ACTIVE',
        ]);
        DB::table('intake_students')->insert([
            'user_id' => $userId, 'year_id' => $yearId,
            'email' => 'dup@example.com', 'email_canonical' => 'dup@example.com', 'is_active' => true,
        ]);

        $response = $this->withToken($this->adminToken)->postJson('/api/students/manual', [
            'students' => [
                ['registration_number' => 'DUP001', 'first_name' => 'Dup', 'last_name' => 'User', 'email' => 'dup@example.com'],
                ['registration_number' => 'NEW001', 'first_name' => 'New', 'last_name' => 'Person', 'email' => 'new@example.com'],
            ],
        ]);

        $response->assertStatus(200)
            ->assertJson(['imported' => 1, 'skipped' => 1]);
    }

    public function test_manual_import_validates_required_fields()
    {
        $response = $this->withToken($this->adminToken)->postJson('/api/students/manual', [
            'students' => [
                ['registration_number' => '', 'first_name' => '', 'last_name' => 'Test', 'email' => 'bad'],
            ],
        ]);

        $response->assertStatus(422);
    }

    public function test_manual_import_rejects_over_max()
    {
        $students = array_fill(0, 11, ['registration_number' => 'A1', 'first_name' => 'A', 'last_name' => 'B', 'email' => 'a@b.com']);
        $response = $this->withToken($this->adminToken)->postJson('/api/students/manual', [
            'students' => $students,
        ]);

        $response->assertStatus(422);
    }

    public function test_manual_import_rejects_duplicate_registration_number()
    {
        $userId = (string) \Illuminate\Support\Str::ulid();
        DB::table('users')->insert([
            'user_id' => $userId, 'first_name' => 'Existing', 'last_name' => 'User',
            'email' => 'existing@example.com', 'registration_number' => 'REG-TAKEN',
            'role' => 'STUDENT', 'status' => 'ACTIVE',
        ]);

        $response = $this->withToken($this->adminToken)->postJson('/api/students/manual', [
            'students' => [
                ['registration_number' => 'REG-TAKEN', 'first_name' => 'Different', 'last_name' => 'Person', 'email' => 'different@example.com'],
            ],
        ]);

        $response->assertStatus(200);
        $data = $response->json();
        $this->assertEquals(0, $data['imported']);
        $this->assertNotEmpty($data['errors']);
    }

    public function test_manual_import_updates_registration_number_for_existing_user()
    {
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        $userId = (string) \Illuminate\Support\Str::ulid();
        DB::table('users')->insert([
            'user_id' => $userId, 'first_name' => 'Test', 'last_name' => 'User',
            'email' => 'test@example.com', 'registration_number' => 'OLD-REG',
            'role' => 'STUDENT', 'status' => 'ACTIVE',
        ]);

        $response = $this->withToken($this->adminToken)->postJson('/api/students/manual', [
            'students' => [
                ['registration_number' => 'NEW-REG', 'first_name' => 'Test', 'last_name' => 'User', 'email' => 'test@example.com'],
            ],
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('users', ['email' => 'test@example.com', 'registration_number' => 'NEW-REG']);
    }

    public function test_student_list_includes_registration_number()
    {
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        $userId = (string) \Illuminate\Support\Str::ulid();
        DB::table('users')->insert([
            'user_id' => $userId, 'first_name' => 'Test', 'last_name' => 'Student',
            'email' => 'testreg@example.com', 'registration_number' => 'REG-LIST',
            'role' => 'STUDENT', 'status' => 'ACTIVE',
        ]);
        DB::table('intake_students')->insert([
            'user_id' => $userId, 'year_id' => $yearId,
            'email' => 'testreg@example.com', 'email_canonical' => 'testreg@example.com', 'is_active' => true,
        ]);

        $response = $this->withToken($this->adminToken)->getJson('/api/students');

        $response->assertStatus(200);
        $students = $response->json('data');
        $testStudent = collect($students)->firstWhere('email', 'testreg@example.com');
        $this->assertNotNull($testStudent);
        $this->assertEquals('REG-LIST', $testStudent['registration_number']);
    }

    // --- Profile Update Tests ---

    public function test_can_update_student_profile()
    {
        $userId = (string) \Illuminate\Support\Str::ulid();
        DB::table('users')->insert([
            'user_id' => $userId, 'first_name' => 'Old', 'last_name' => 'Name',
            'email' => 'old@example.com', 'registration_number' => 'REG-OLD',
            'role' => 'STUDENT', 'status' => 'ACTIVE',
        ]);

        $response = $this->withToken($this->adminToken)->patchJson("/api/students/{$userId}/profile", [
            'registration_number' => 'REG-NEW',
            'first_name' => 'New',
            'last_name' => 'Updated',
            'email' => 'new@example.com',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('student.registration_number', 'REG-NEW')
            ->assertJsonPath('student.name', 'New Updated')
            ->assertJsonPath('student.email', 'new@example.com');

        $this->assertDatabaseHas('users', [
            'user_id' => $userId,
            'registration_number' => 'REG-NEW',
            'first_name' => 'New',
            'last_name' => 'Updated',
            'email' => 'new@example.com',
        ]);
    }

    public function test_update_profile_rejects_duplicate_registration_number()
    {
        $userId1 = (string) \Illuminate\Support\Str::ulid();
        $userId2 = (string) \Illuminate\Support\Str::ulid();
        DB::table('users')->insert([
            ['user_id' => $userId1, 'first_name' => 'A', 'last_name' => 'A', 'email' => 'a@example.com', 'registration_number' => 'REG-A', 'role' => 'STUDENT', 'status' => 'ACTIVE'],
            ['user_id' => $userId2, 'first_name' => 'B', 'last_name' => 'B', 'email' => 'b@example.com', 'registration_number' => 'REG-B', 'role' => 'STUDENT', 'status' => 'ACTIVE'],
        ]);

        $response = $this->withToken($this->adminToken)->patchJson("/api/students/{$userId2}/profile", [
            'registration_number' => 'REG-A',
        ]);

        $response->assertStatus(422)
            ->assertJsonPath('errors.registration_number.0', 'This registration number is already assigned to another student.');
    }

    public function test_update_profile_rejects_duplicate_email()
    {
        $userId1 = (string) \Illuminate\Support\Str::ulid();
        $userId2 = (string) \Illuminate\Support\Str::ulid();
        DB::table('users')->insert([
            ['user_id' => $userId1, 'first_name' => 'A', 'last_name' => 'A', 'email' => 'taken@example.com', 'role' => 'STUDENT', 'status' => 'ACTIVE'],
            ['user_id' => $userId2, 'first_name' => 'B', 'last_name' => 'B', 'email' => 'b@example.com', 'role' => 'STUDENT', 'status' => 'ACTIVE'],
        ]);

        $response = $this->withToken($this->adminToken)->patchJson("/api/students/{$userId2}/profile", [
            'email' => 'taken@example.com',
        ]);

        $response->assertStatus(422)
            ->assertJsonPath('errors.email.0', 'This email is already assigned to another user.');
    }

    public function test_update_profile_returns_404_for_unknown_user()
    {
        $response = $this->withToken($this->adminToken)->patchJson('/api/students/nonexistent/profile', [
            'first_name' => 'Ghost',
        ]);

        $response->assertStatus(404);
    }

    public function test_update_profile_no_changes_detected()
    {
        $userId = (string) \Illuminate\Support\Str::ulid();
        DB::table('users')->insert([
            'user_id' => $userId, 'first_name' => 'Same', 'last_name' => 'Name',
            'email' => 'same@example.com', 'registration_number' => 'REG-SAME',
            'role' => 'STUDENT', 'status' => 'ACTIVE',
        ]);

        $response = $this->withToken($this->adminToken)->patchJson("/api/students/{$userId}/profile", [
            'first_name' => 'Same',
            'registration_number' => 'REG-SAME',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('message', 'No changes detected');
    }

    public function test_update_profile_creates_activity_log()
    {
        $userId = (string) \Illuminate\Support\Str::ulid();
        DB::table('users')->insert([
            'user_id' => $userId, 'first_name' => 'Log', 'last_name' => 'Test',
            'email' => 'logtest@example.com', 'registration_number' => 'REG-LOG',
            'role' => 'STUDENT', 'status' => 'ACTIVE',
        ]);

        $this->withToken($this->adminToken)->patchJson("/api/students/{$userId}/profile", [
            'first_name' => 'Updated',
        ]);

        $this->assertDatabaseHas('activity_logs', [
            'action' => 'student_profile_updated',
            'loggable_type' => 'student',
            'loggable_id' => $userId,
        ]);
    }

    public function test_update_profile_syncs_email_to_intake_students()
    {
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        $userId = (string) \Illuminate\Support\Str::ulid();
        DB::table('users')->insert([
            'user_id' => $userId, 'first_name' => 'Sync', 'last_name' => 'Test',
            'email' => 'sync@example.com', 'role' => 'STUDENT', 'status' => 'ACTIVE',
        ]);
        DB::table('intake_students')->insert([
            'user_id' => $userId, 'year_id' => $yearId,
            'email' => 'sync@example.com', 'email_canonical' => 'sync@example.com', 'is_active' => true,
        ]);

        $this->withToken($this->adminToken)->patchJson("/api/students/{$userId}/profile", [
            'email' => 'synced@example.com',
        ]);

        $this->assertDatabaseHas('intake_students', [
            'user_id' => $userId,
            'email' => 'synced@example.com',
            'email_canonical' => 'synced@example.com',
        ]);
    }
}
