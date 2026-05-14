<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EmailLog extends Model
{
    protected $fillable = [
        'template_key',
        'recipient_email',
        'recipient_name',
        'subject',
        'body',
        'status',
        'error_message',
        'sent_by',
        'metadata',
    ];

    protected $casts = [
        'metadata' => 'array',
    ];

    /**
     * Log a sent email
     */
    public static function logEmail(
        string $recipientEmail,
        string $subject,
        string $body,
        string $status = 'sent',
        ?string $templateKey = null,
        ?string $recipientName = null,
        ?string $sentBy = null,
        ?array $metadata = null,
        ?string $errorMessage = null
    ): self {
        return static::create([
            'template_key' => $templateKey,
            'recipient_email' => $recipientEmail,
            'recipient_name' => $recipientName,
            'subject' => $subject,
            'body' => $body,
            'status' => $status,
            'error_message' => $errorMessage,
            'sent_by' => $sentBy,
            'metadata' => $metadata,
        ]);
    }
}
