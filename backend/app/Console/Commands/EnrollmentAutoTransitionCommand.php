<?php

namespace App\Console\Commands;

use App\Services\EnrollmentAutoTransitionService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class EnrollmentAutoTransitionCommand extends Command
{
    protected $signature = 'enrollment:auto-transition';

    protected $description = 'Run automatic enrollment form open/close based on configured dates';

    public function handle(): int
    {
        try {
            EnrollmentAutoTransitionService::performAutoTransitions();

            return Command::SUCCESS;
        } catch (\Exception $e) {
            Log::error('Enrollment auto-transition command failed', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);
            $this->error('Auto-transition failed: '.$e->getMessage());

            return Command::FAILURE;
        }
    }
}
