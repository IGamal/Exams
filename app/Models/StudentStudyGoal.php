<?php

namespace App\Models;

use Database\Factories\StudentStudyGoalFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'user_id',
    'topic_id',
    'title',
    'target_theta',
    'target_score',
    'weekly_hours',
    'daily_question_goal',
    'target_exam_date',
    'status',
    'notes',
    'ai_roadmap',
    'ai_roadmap_generated_at',
])]
class StudentStudyGoal extends Model
{
    /** @use HasFactory<StudentStudyGoalFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'target_theta' => 'float',
            'target_score' => 'float',
            'weekly_hours' => 'integer',
            'daily_question_goal' => 'integer',
            'target_exam_date' => 'date',
            'ai_roadmap' => 'array',
            'ai_roadmap_generated_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function topic(): BelongsTo
    {
        return $this->belongsTo(Topic::class);
    }

    /**
     * @return array<string, mixed>
     */
    public function toFrontendPayload(?float $currentTheta = null): array
    {
        $baselineTheta = $currentTheta ?? 0.0;
        $deltaNeeded = round((float) $this->target_theta - $baselineTheta, 2);

        return [
            'id' => $this->id,
            'topic_id' => $this->topic_id,
            'topic' => $this->relationLoaded('topic') && $this->topic ? [
                'id' => $this->topic->id,
                'name' => $this->topic->name,
                'color' => $this->topic->color,
            ] : null,
            'title' => $this->title,
            'target_theta' => round((float) $this->target_theta, 2),
            'target_score' => round((float) $this->target_score, 1),
            'weekly_hours' => (int) $this->weekly_hours,
            'daily_question_goal' => (int) $this->daily_question_goal,
            'target_exam_date' => $this->target_exam_date?->format('Y-m-d'),
            'status' => $this->status,
            'notes' => $this->notes ?? '',
            'delta_needed' => $deltaNeeded,
            'ai_roadmap' => $this->ai_roadmap,
            'ai_roadmap_generated_at' => $this->ai_roadmap_generated_at?->toIso8601String(),
        ];
    }
}
