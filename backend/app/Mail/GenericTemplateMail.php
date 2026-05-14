<?php

namespace App\Mail;

use App\Models\EmailLog;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

class GenericTemplateMail extends Mailable
{
    public string $templateKey;

    public string $renderedSubject;

    public string $renderedBody;

    public string $recipientName;

    public string $recipientEmail;

    public ?string $sentBy;

    public function __construct(
        string $subject,
        string $body,
        string $recipientName,
        string $recipientEmail,
        ?string $templateKey = null
    ) {
        $this->templateKey = $templateKey ?? 'custom';
        $this->renderedSubject = $subject;
        $this->renderedBody = $body;
        $this->recipientName = $recipientName;
        $this->recipientEmail = $recipientEmail;
        $this->sentBy = null;
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: $this->renderedSubject,
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.generic',
            with: [
                'body' => $this->renderedBody,
                'recipientName' => $this->recipientName,
            ],
        );
    }

    /**
     * Set the user who triggered this email (for logging).
     */
    public function setSentBy(?string $sentBy): static
    {
        $this->sentBy = $sentBy;

        return $this;
    }

    /**
     * Send the message and log it automatically.
     *
     * Overrides the base Mailable::send() to ensure every email sent via
     * GenericTemplateMail is recorded in the email_logs table, regardless
     * of which controller initiated the send.
     *
     * @param  \Illuminate\Contracts\Mail\Factory|\Illuminate\Contracts\Mail\Mailer  $mailer
     * @return \Illuminate\Mail\SentMessage|null
     */
    public function send($mailer)
    {
        $result = parent::send($mailer);

        // If sending succeeded (no exception thrown), log it.
        if ($result) {
            EmailLog::logEmail(
                recipientEmail: $this->recipientEmail,
                subject: $this->renderedSubject,
                body: $this->renderedBody,
                status: 'sent',
                templateKey: $this->templateKey,
                recipientName: $this->recipientName,
                sentBy: $this->sentBy
            );
        }

        return $result;
    }
}
