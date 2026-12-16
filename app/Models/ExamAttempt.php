<?php

namespace App\Models;

use Database\Factories\ExamAttemptFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable([
    'exam_id',
    'user_id',
    'status',
    'is_practice',
    'practice_focus_config',
    'current_theta',
    'current_se',
    'final_score',
    'passed',
    'questions_answered',
    'correct_count',
    'termination_reason',
    'instructor_feedback',
    'instructor_feedback_at',
    'ai_summary',
    'ai_summary_generated_at',
    'current_question_id',
    'active_session_token',
    'initial_ip',
    'initial_user_agent_hash',
    'last_ip',
    'last_user_agent_hash',
    'violations_count',
    'device_mismatch_count',
    'integrity_risk_score',
    'last_heartbeat_at',
    'last_violation_at',
    'started_at',
    'expires_at',
    'completed_at',
])]
#[Hidden(['active_session_token'])]
class ExamAttempt extends Model
{
    /** @use HasFactory<ExamAttemptFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'is_practice' => 'boolean',
            'practice_focus_config' => 'array',
            'current_theta' => 'float',
            'current_se' => 'float',
            'final_score' => 'float',
            'passed' => 'boolean',
            'questions_answered' => 'integer',
            'correct_count' => 'integer',
            'violations_count' => 'integer',
            'device_mismatch_count' => 'integer',
            'integrity_risk_score' => 'integer',
            'started_at' => 'datetime',
            'expires_at' => 'datetime',
            'completed_at' => 'datetime',
            'instructor_feedback_at' => 'datetime',
            'ai_summary' => 'array',
            'ai_summary_generated_at' => 'datetime',
            'last_heartbeat_at' => 'datetime',
            'last_violation_at' => 'datetime',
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

    public function currentQuestion(): BelongsTo
    {
        return $this->belongsTo(Question::class, 'current_question_id');
    }

    public function answers(): HasMany
    {
        return $this->hasMany(AttemptAnswer::class, 'attempt_id')->orderBy('step_number');
    }

    public function violations(): HasMany
    {
        return $this->hasMany(AttemptViolation::class, 'attempt_id')->orderByDesc('occurred_at');
    }

    public function proctorSnapshots(): HasMany
    {
        return $this->hasMany(AttemptProctorSnapshot::class, 'attempt_id')->orderByDesc('captured_at');
    }

    public function certificate(): HasOne
    {
        return $this->hasOne(Certificate::class, 'attempt_id');
    }

    public function isInProgress(): bool
    {
        return $this->status === 'in_progress';
    }

    public function isExpired(): bool
    {
        return $this->expires_at !== null && now()->greaterThan($this->expires_at);
    }

    public function hasPendingGrading(): bool
    {
        if ($this->relationLoaded('answers')) {
            return $this->answers->contains(fn (AttemptAnswer $answer): bool => $answer->isPendingGrading());
        }

        return $this->answers()->where('grading_status', 'pending')->exists();
    }

    public function scopeOfficial($query)
    {
        return $query->where('is_practice', false);
    }

    public function scopePractice($query)
    {
        return $query->where('is_practice', true);
    }

    protected static function booted(): void
    {
        static::deleting(function (ExamAttempt $attempt): void {
            $attempt->proctorSnapshots()->get()->each->delete();
        });
    }
}
