<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class StudentAccountCreatedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public User $student,
        public string $temporaryPassword,
        public string $changePasswordUrl,
        public string $teacherName,
        public ?string $groupName = null,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Your Student Account Credentials & Password Setup',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.student-account-created',
        );
    }

    /**
     * @return array<int, Attachment>
     */
    public function attachments(): array
    {
        return [];
    }
}
