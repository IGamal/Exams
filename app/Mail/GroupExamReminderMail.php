<?php

namespace App\Mail;

use App\Models\Exam;
use App\Models\Group;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class GroupExamReminderMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public User $student,
        public Exam $exam,
        public Group $group,
        public string $examUrl,
        public string $teacherName,
        public ?string $dueAtLabel = null,
        public ?string $notes = null,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "Reminder: Pending Exam \"{$this->exam->title}\" ({$this->group->name})",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.group-exam-reminder',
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
