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

class GroupExamAssignedMail extends Mailable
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
            subject: "New Exam Assigned: {$this->exam->title} ({$this->group->name})",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.group-exam-assigned',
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
