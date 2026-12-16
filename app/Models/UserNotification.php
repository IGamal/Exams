<?php

namespace App\Models;

use Database\Factories\UserNotificationFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'user_id',
    'type',
    'title_en',
    'title_ar',
    'body_en',
    'body_ar',
    'action_url',
    'metadata',
    'read_at',
])]
class UserNotification extends Model
{
    /** @use HasFactory<UserNotificationFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'metadata' => 'array',
            'read_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isRead(): bool
    {
        return $this->read_at !== null;
    }

    /**
     * @param  array<string, mixed>  $metadata
     */
    public static function notifyUser(
        int $userId,
        string $type,
        string $titleEn,
        string $titleAr,
        string $bodyEn,
        string $bodyAr,
        ?string $actionUrl = null,
        array $metadata = []
    ): self {
        return self::create([
            'user_id' => $userId,
            'type' => $type,
            'title_en' => $titleEn,
            'title_ar' => $titleAr,
            'body_en' => $bodyEn,
            'body_ar' => $bodyAr,
            'action_url' => $actionUrl,
            'metadata' => $metadata !== [] ? $metadata : null,
        ]);
    }
}
