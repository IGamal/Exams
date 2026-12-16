<?php

namespace App\Models;

use Database\Factories\ExamStudentAccommodationFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'exam_id',
    'user_id',
    'granted_by',
    'time_multiplier',
    'extra_minutes',
    'extra_attempts',
    'custom_closes_at',
    'notes',
])]
class ExamStudentAccommodation extends Model
{
    /** @use HasFactory<ExamStudentAccommodationFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'time_multiplier' => 'float',
            'extra_minutes' => 'integer',
            'extra_attempts' => 'integer',
            'custom_closes_at' => 'datetime',
        ];
    }

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function grantedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'granted_by');
    }

    /**
     * Compute the effective exam time limit in minutes for a student with this accommodation.
     */
    public function effectiveTimeLimitMinutes(int $baseMinutes): int
    {
        $multiplier = max(1.0, (float) $this->time_multiplier);
        $extra = max(0, (int) $this->extra_minutes);

        return (int) ceil($baseMinutes * $multiplier) + $extra;
    }
}
