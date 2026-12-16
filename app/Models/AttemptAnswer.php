<?php

namespace App\Models;

use Database\Factories\AttemptAnswerFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'attempt_id',
    'question_id',
    'step_number',
    'selected_option',
    'is_correct',
    'grading_status',
    'awarded_points',
    'max_points',
    'grader_feedback',
    'graded_by',
    'graded_at',
    'response_time_seconds',
    'theta_before',
    'theta_after',
    'se_after',
    'item_difficulty',
    'item_information',
    'answered_at',
])]
class AttemptAnswer extends Model
{
    /** @use HasFactory<AttemptAnswerFactory> */
    use HasFactory;

    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'step_number' => 'integer',
            'is_correct' => 'boolean',
            'awarded_points' => 'float',
            'max_points' => 'float',
            'graded_at' => 'datetime',
            'response_time_seconds' => 'integer',
            'theta_before' => 'float',
            'theta_after' => 'float',
            'se_after' => 'float',
            'item_difficulty' => 'float',
            'item_information' => 'float',
            'answered_at' => 'datetime',
        ];
    }

    public function attempt(): BelongsTo
    {
        return $this->belongsTo(ExamAttempt::class, 'attempt_id');
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class);
    }

    public function grader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'graded_by');
    }

    public function isPendingGrading(): bool
    {
        return ($this->grading_status ?? 'auto') === 'pending';
    }
}
