<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class StudentImportController extends Controller
{
    /**
     * Manually add one or more students (JSON payload, max 10).
     */
    public function manualImport(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'students' => 'required|array|min:1|max:10',
            'students.*.registration_number' => 'required|string|max:50',
            'students.*.first_name' => 'required|string|max:255',
            'students.*.last_name' => 'required|string|max:255',
            'students.*.email' => 'required|email|max:255',
        ]);

        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        if (! $yearId) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        $imported = 0;
        $skipped = 0;
        $errors = [];

        foreach ($validated['students'] as $index => $entry) {
            $regNumber = trim($entry['registration_number']);
            $firstName = trim($entry['first_name']);
            $lastName = trim($entry['last_name']);
            $email = strtolower(trim($entry['email']));

            // Check for duplicate registration number on a different user
            $existingReg = DB::table('users')
                ->where('registration_number', $regNumber)
                ->where('email', '!=', $email)
                ->exists();

            if ($existingReg) {
                $errors[] = 'Row '.($index + 1).": Registration number '{$regNumber}' is already assigned to a different student";

                continue;
            }

            try {
                DB::transaction(function () use ($regNumber, $firstName, $lastName, $email, $yearId, &$imported, &$skipped) {
                    $user = DB::table('users')->where('email', $email)->first();

                    if (! $user) {
                        $userId = (string) \Illuminate\Support\Str::ulid();
                        DB::table('users')->insert([
                            'user_id' => $userId,
                            'registration_number' => $regNumber,
                            'first_name' => $firstName,
                            'last_name' => $lastName,
                            'email' => $email,
                            'role' => 'STUDENT',
                            'status' => 'ACTIVE',
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                    } else {
                        $userId = $user->user_id;
                        // Update registration number and names if provided
                        $updates = ['updated_at' => now()];
                        if ($user->registration_number !== $regNumber) {
                            $updates['registration_number'] = $regNumber;
                        }
                        if (! empty($firstName) && $user->first_name !== $firstName) {
                            $updates['first_name'] = $firstName;
                        }
                        if (! empty($lastName) && $user->last_name !== $lastName) {
                            $updates['last_name'] = $lastName;
                        }

                        if (count($updates) > 1) {
                            DB::table('users')->where('user_id', $userId)->update($updates);
                        }
                    }

                    $exists = DB::table('intake_students')
                        ->where('user_id', $userId)
                        ->where('year_id', $yearId)
                        ->exists();

                    if (! $exists) {
                        DB::table('intake_students')->insert([
                            'user_id' => $userId,
                            'year_id' => $yearId,
                            'email' => $email,
                            'email_canonical' => $email,
                            'is_active' => true,
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                        $imported++;
                    } else {
                        $skipped++;
                    }
                });
            } catch (\Exception $e) {
                $errors[] = 'Row '.($index + 1).': '.$e->getMessage();
            }
        }

        return response()->json([
            'message' => 'Manual import completed',
            'imported' => $imported,
            'skipped' => $skipped,
            'errors' => $errors,
        ]);
    }

    /**
     * Import students from CSV
     * Expected CSV format: registration_number, first_name, last_name, email
     */
    public function import(Request $request): JsonResponse
    {
        try {
            $request->validate([
                'file' => 'required|file|mimes:csv,txt|max:2048',
            ]);

            $file = $request->file('file');
            $path = $file->getRealPath();
            $data = array_map('str_getcsv', file($path));

            // Detect and remove header row
            $header = $data[0] ?? [];
            $headerLower = array_map('strtolower', array_map('trim', $header));
            $hasHeader = in_array('email', $headerLower) || in_array('registration_number', $headerLower);

            // Map columns by header if present, otherwise use positional
            $colMap = null;
            if ($hasHeader) {
                $colMap = [
                    'registration_number' => array_search('registration_number', $headerLower),
                    'first_name' => array_search('first_name', $headerLower),
                    'last_name' => array_search('last_name', $headerLower),
                    'email' => array_search('email', $headerLower),
                ];
                array_shift($data);
            }

            $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
            if (! $yearId) {
                return response()->json(['message' => 'No active academic year found'], 404);
            }

            $imported = 0;
            $skipped = 0;
            $errors = [];

            foreach ($data as $rowIndex => $row) {
                if ($colMap) {
                    $regNumber = ($colMap['registration_number'] !== false) ? trim($row[$colMap['registration_number']] ?? '') : '';
                    $firstName = ($colMap['first_name'] !== false) ? ($row[$colMap['first_name']] ?? null) : null;
                    $lastName = ($colMap['last_name'] !== false) ? ($row[$colMap['last_name']] ?? null) : null;
                    $email = ($colMap['email'] !== false) ? ($row[$colMap['email']] ?? null) : null;
                } else {
                    // Positional: registration_number, first_name, last_name, email
                    $regNumber = trim($row[0] ?? '');
                    $firstName = $row[1] ?? null;
                    $lastName = $row[2] ?? null;
                    $email = $row[3] ?? null;
                }

                if (! $email || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
                    $errors[] = 'Row '.($rowIndex + 1).': Invalid or missing email';

                    continue;
                }

                if (empty($regNumber)) {
                    $errors[] = 'Row '.($rowIndex + 1).': Missing registration number';

                    continue;
                }

                // Check for duplicate registration number on a different user
                $existingReg = DB::table('users')
                    ->where('registration_number', $regNumber)
                    ->where('email', '!=', strtolower(trim($email)))
                    ->exists();

                if ($existingReg) {
                    $errors[] = 'Row '.($rowIndex + 1).": Registration number '{$regNumber}' is already assigned to a different student";

                    continue;
                }

                DB::transaction(function () use ($regNumber, $firstName, $lastName, $email, $yearId, &$imported, &$skipped) {
                    $user = DB::table('users')->where('email', $email)->first();

                    if (! $user) {
                        $userId = (string) \Illuminate\Support\Str::ulid();
                        DB::table('users')->insert([
                            'user_id' => $userId,
                            'registration_number' => $regNumber,
                            'first_name' => $firstName ?? 'Unknown',
                            'last_name' => $lastName ?? 'Unknown',
                            'email' => $email,
                            'role' => 'STUDENT',
                            'status' => 'ACTIVE',
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                    } else {
                        $userId = $user->user_id;
                        // Update registration number and names if provided
                        $updates = ['updated_at' => now()];
                        if ($user->registration_number !== $regNumber) {
                            $updates['registration_number'] = $regNumber;
                        }
                        if (! empty($firstName) && $user->first_name !== $firstName) {
                            $updates['first_name'] = $firstName;
                        }
                        if (! empty($lastName) && $user->last_name !== $lastName) {
                            $updates['last_name'] = $lastName;
                        }

                        if (count($updates) > 1) {
                            DB::table('users')->where('user_id', $userId)->update($updates);
                        }
                    }

                    $exists = DB::table('intake_students')
                        ->where('user_id', $userId)
                        ->where('year_id', $yearId)
                        ->exists();

                    if (! $exists) {
                        DB::table('intake_students')->insert([
                            'user_id' => $userId,
                            'year_id' => $yearId,
                            'email' => $email,
                            'email_canonical' => strtolower(trim($email)),
                            'is_active' => true,
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                        $imported++;
                    } else {
                        $skipped++;
                    }
                });
            }

            return response()->json([
                'message' => 'Import completed',
                'imported' => $imported,
                'skipped' => $skipped,
                'errors' => $errors,
            ]);
        } catch (\Exception $e) {
            Log::error('Student import failed', ['exception' => $e]);
            $message = config('app.debug')
                ? 'Import failed: '.$e->getMessage()
                : 'Import failed. Please try again later.';

            return response()->json([
                'message' => $message,
            ], 500);
        }
    }
}
