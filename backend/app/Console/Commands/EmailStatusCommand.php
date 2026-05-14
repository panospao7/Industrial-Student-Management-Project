<?php

namespace App\Console\Commands;

use App\Models\EmailLog;
use Illuminate\Console\Command;

/**
 * Quick diagnostic for email system: shows mail config, recent logs, and where to find evidence.
 */
class EmailStatusCommand extends Command
{
    protected $signature = 'email:status {--limit=10 : Number of recent email logs to show}';

    protected $description = 'Show email system status and recent email evidence';

    public function handle(): int
    {
        $this->info('=== Email System Status ===');
        $this->newLine();

        // 1. Mail config
        $mailer = config('mail.default');
        $this->line('<fg=cyan>Mail driver:</> '.$mailer);

        if ($mailer === 'log') {
            $this->warn('  → Emails are written to the log file, NOT sent to real inboxes.');
            $this->line('  → To actually send emails, set MAIL_MAILER=smtp and configure SMTP in .env');
        } elseif ($mailer === 'smtp') {
            $this->line('  → SMTP configured: '.config('mail.mailers.smtp.host').':'.config('mail.mailers.smtp.port'));
        }

        $this->line('  Log channel: '.(config('mail.mailers.log.channel') ?: 'default (stack)'));
        $this->line('  Log path: '.storage_path('logs/laravel.log'));
        $this->newLine();

        // 2. Recent email_logs
        $limit = (int) $this->option('limit');
        $logs = EmailLog::orderBy('created_at', 'desc')->limit($limit)->get();

        if ($logs->isEmpty()) {
            $this->comment('No email logs found in database.');
            $this->line('  → If you sent emails, check storage/logs/laravel.log for raw MIME output (when MAIL_MAILER=log)');

            return 0;
        }

        $this->info("Recent email logs (last {$limit}):");
        $this->table(
            ['Date', 'To', 'Subject', 'Status', 'Template'],
            $logs->map(fn ($l) => [
                $l->created_at?->format('Y-m-d H:i:s'),
                $l->recipient_email,
                \Illuminate\Support\Str::limit($l->subject, 40),
                $l->status,
                $l->template_key ?? '-',
            ])->toArray()
        );

        $this->newLine();
        $this->line('To view full logs in the UI: Admin → Email → Logs tab');
        $this->line('To search Laravel log: grep -i "Message-ID\|To:\|Subject:" storage/logs/laravel.log');

        return 0;
    }
}
