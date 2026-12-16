<?php

namespace App\Models;

use Database\Factories\TeacherWebhookFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'user_id',
    'name',
    'url',
    'secret',
    'events',
    'is_active',
    'last_triggered_at',
    'last_status_code',
    'last_error',
])]
#[Hidden(['secret'])]
class TeacherWebhook extends Model
{
    /** @use HasFactory<TeacherWebhookFactory> */
    use HasFactory;

    /** @var array<int, string> */
    public const SUPPORTED_EVENTS = [
        'attempt.completed',
        'certificate.issued',
        'proctoring.violation_limit',
        'voucher.redeemed',
    ];

    protected function casts(): array
    {
        return [
            'events' => 'array',
            'is_active' => 'boolean',
            'last_triggered_at' => 'datetime',
            'last_status_code' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
