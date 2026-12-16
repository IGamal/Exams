<?php

namespace App\Models;

use Database\Factories\ExamEnrollmentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'exam_id',
    'user_id',
    'voucher_id',
    'amount_paid',
    'currency',
    'unlocked_at',
])]
class ExamEnrollment extends Model
{
    /** @use HasFactory<ExamEnrollmentFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'amount_paid' => 'float',
            'unlocked_at' => 'datetime',
        ];
    }

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function voucher(): BelongsTo
    {
        return $this->belongsTo(ExamVoucher::class, 'voucher_id');
    }
}
