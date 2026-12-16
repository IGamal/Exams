<?php

namespace App\Models;

use Database\Factories\TeacherApiTokenFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

#[Fillable([
    'user_id',
    'name',
    'token_hash',
    'token_prefix',
    'abilities',
    'is_active',
    'last_used_at',
    'expires_at',
])]
#[Hidden(['token_hash'])]
class TeacherApiToken extends Model
{
    /** @use HasFactory<TeacherApiTokenFactory> */
    use HasFactory;

    /** @var array<int, string> */
    public const SUPPORTED_ABILITIES = [
        'exams:read',
        'results:read',
        'groups:read',
        'vouchers:write',
    ];

    protected function casts(): array
    {
        return [
            'abilities' => 'array',
            'is_active' => 'boolean',
            'last_used_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isValid(): bool
    {
        if (! $this->is_active) {
            return false;
        }

        if ($this->expires_at !== null && now()->greaterThan($this->expires_at)) {
            return false;
        }

        return true;
    }

    public function allowsAbility(string $ability): bool
    {
        $abilities = $this->abilities;
        if (! is_array($abilities) || $abilities === [] || in_array('*', $abilities, true)) {
            return true;
        }

        return in_array($ability, $abilities, true);
    }

    /**
     * @return array{plain: string, hash: string, prefix: string}
     */
    public static function generateTokenPair(): array
    {
        $plain = 'agx_'.Str::random(40);

        return [
            'plain' => $plain,
            'hash' => hash('sha256', $plain),
            'prefix' => substr($plain, 0, 12),
        ];
    }
}
