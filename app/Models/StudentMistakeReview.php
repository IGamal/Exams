<?php

namespace App\Models;

use Database\Factories\StudentMistakeReviewFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'user_id',
    'question_id',
    'mastered_at',
    'notes',
    'repetitions',
    'interval_days',
    'ease_factor',
    'last_reviewed_at',
    'next_review_at',
    'last_confidence',
    'ai_tutor_explanation',
    'ai_tutor_locale',
    'ai_tutor_generated_at',
])]
class StudentMistakeReview extends Model
{
    /** @use HasFactory<StudentMistakeReviewFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'mastered_at' => 'datetime',
            'repetitions' => 'integer',
            'interval_days' => 'integer',
            'ease_factor' => 'float',
            'last_reviewed_at' => 'datetime',
            'next_review_at' => 'datetime',
            'ai_tutor_generated_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class);
    }

    public function isMastered(): bool
    {
        return $this->mastered_at !== null;
    }

    public function isDueForReview(): bool
    {
        if ($this->isMastered()) {
            return false;
        }

        if ($this->next_review_at === null) {
            return true;
        }

        return ! $this->next_review_at->isFuture();
    }

    /**
     * Update SM-2 spaced repetition state from a student's self-rating ('again' | 'hard' | 'good' | 'easy').
     */
    public function applySpacedRepetitionRating(string $rating): void
    {
        $quality = match ($rating) {
            'again' => 1,
            'hard' => 3,
            'easy' => 5,
            default => 4, // 'good'
        };

        $ease = max(1.30, (float) ($this->ease_factor ?: 2.50));
        $reps = (int) ($this->repetitions ?? 0);
        $interval = max(1, (int) ($this->interval_days ?? 1));

        if ($quality < 3) {
            $reps = 0;
            $interval = 1;
            $this->mastered_at = null;
        } else {
            if ($reps === 0) {
                $interval = $rating === 'easy' ? 4 : 1;
            } elseif ($reps === 1) {
                $interval = $rating === 'easy' ? 7 : ($rating === 'hard' ? 3 : 6);
            } else {
                $factor = $rating === 'hard' ? 0.85 : ($rating === 'easy' ? 1.3 : 1.0);
                $interval = max(2, (int) round($interval * $ease * $factor));
            }
            $reps++;
        }

        $ease = max(1.30, round($ease + (0.1 - (5 - $quality) * (0.08 + (5 - $quality) * 0.02)), 2));

        $this->repetitions = $reps;
        $this->interval_days = min(365, $interval);
        $this->ease_factor = $ease;
        $this->last_confidence = $rating;
        $this->last_reviewed_at = now();
        $this->next_review_at = now()->addDays($this->interval_days);

        if ($rating === 'easy' && $reps >= 3) {
            $this->mastered_at = now();
        }
    }
}
