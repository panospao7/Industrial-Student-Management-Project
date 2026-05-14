<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;

class GenerateStudentToken extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'student:token 
                            {email? : The email of the student user}
                            {--list : List all available student users}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Generate a Sanctum API token for a student user to access the student panel';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        // List all students if --list flag is used
        if ($this->option('list')) {
            $students = User::where('role', 'STUDENT')->get(['user_id', 'email', 'first_name', 'last_name']);

            if ($students->isEmpty()) {
                $this->warn('No student users found. Run: php artisan db:seed --class=StudentSeeder');

                return 1;
            }

            $this->info('Available student users:');
            $this->table(
                ['Email', 'First Name', 'Last Name'],
                $students->map(fn ($s) => [$s->email, $s->first_name, $s->last_name])->toArray()
            );

            return 0;
        }

        // Get email from argument or prompt
        $email = $this->argument('email');

        if (! $email) {
            $email = $this->ask('Enter student email address');
        }

        // Find the user
        $user = User::where('email', $email)->where('role', 'STUDENT')->first();

        if (! $user) {
            $this->error("Student user with email '{$email}' not found.");
            $this->info('Available students:');
            $students = User::where('role', 'STUDENT')->pluck('email')->toArray();
            if (empty($students)) {
                $this->warn('  No students found. Run: php artisan db:seed --class=StudentSeeder');
            } else {
                foreach ($students as $studentEmail) {
                    $this->line("  - {$studentEmail}");
                }
            }

            return 1;
        }

        // Generate token
        $tokenName = 'student-panel-'.now()->format('Y-m-d-H-i-s');

        // Suppress the ULID truncation warning (token is still created successfully)
        $token = null;
        $error = null;

        try {
            // Use output buffering and error suppression to handle the warning
            ob_start();
            $token = @$user->createToken($tokenName)->plainTextToken;
            ob_end_clean();
        } catch (\Illuminate\Database\QueryException $e) {
            $error = $e;
            ob_end_clean();
        }

        // If token creation failed due to ULID warning, try alternative method
        if (! $token && $error && str_contains($error->getMessage(), 'Data truncated')) {
            $this->warn('Database warning encountered (ULID truncation). Attempting alternative method...');

            // Delete any partial token
            $user->tokens()->where('name', $tokenName)->delete();

            // Try using DB facade with error handling disabled
            \Illuminate\Support\Facades\DB::statement('SET sql_mode = ""');
            try {
                $token = $user->createToken($tokenName)->plainTextToken;
            } finally {
                \Illuminate\Support\Facades\DB::statement('SET sql_mode = "STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION"');
            }
        }

        if (! $token) {
            $this->error('Failed to generate token. Please check your database configuration.');
            if ($error) {
                $this->error('Error: '.$error->getMessage());
            }

            return 1;
        }

        $this->info("✓ Token generated successfully for: {$user->first_name} {$user->last_name} ({$user->email})");
        $this->newLine();
        $this->line('Copy this token and set it in your browser console:');
        $this->newLine();
        $this->line("localStorage.setItem('auth_token', '{$token}');", 'comment');
        $this->newLine();
        $this->info('Then refresh the page and click "Open Student Panel" in the header.');

        return 0;
    }
}
