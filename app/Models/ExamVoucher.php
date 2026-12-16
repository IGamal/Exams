<?php

namespace App\Models;

use Database\Factories\ExamVoucherFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

#[Fillable([
    'exam_id',
    'created_by',
    'code',
    'label',
    'max_uses',
    'uses_count',
    'price',
    'currency',
    'expires_at',
    'is_active',
    'redeemed_by_user_id',
    'redeemed_at',
])]
class ExamVoucher extends Model
{
    /** @use HasFactory<ExamVoucherFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'max_uses' => 'integer',
            'uses_count' => 'integer',
            'price' => 'float',
            'expires_at' => 'datetime',
            'is_active' => 'boolean',
            'redeemed_at' => 'datetime',
        ];
    }

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function redeemedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'redeemed_by_user_id');
    }

    public function enrollments(): HasMany
    {
        return $this->hasMany(ExamEnrollment::class, 'voucher_id');
    }

    public function isRedeemable(): bool
    {
        if (! $this->is_active) {
            return false;
        }

        if ($this->expires_at !== null && now()->greaterThan($this->expires_at)) {
            return false;
        }

        return (int) $this->uses_count < max(1, (int) $this->max_uses);
    }

    public static function generateUniqueCode(string $prefix = 'EXM'): string
    {
        $cleanPrefix = Str::upper(preg_replace('/[^A-Za-z0-9]/', '', $prefix) ?: 'EXM');
        $cleanPrefix = Str::limit($cleanPrefix, 6, '');

        do {
            $code = $cleanPrefix.'-'.Str::upper(Str::random(4)).'-'.Str::upper(Str::random(4));
        } while (self::query()->where('code', $code)->exists());

        return $code;
    }
}
