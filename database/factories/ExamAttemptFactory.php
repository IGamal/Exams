<?php

namespace Database\Factories;

use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ExamAttempt>
 */
class ExamAttemptFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $theta = fake()->randomFloat(3, -2.0, 2.5);
        $passed = $theta >= 0.25;
        $answered = fake()->numberBetween(5, 10);
        $correct = $passed ? fake()->numberBetween((int) ceil($answered * 0.6), $answered) : fake()->numberBetween(1, (int) floor($answered * 0.5));
        $startedAt = now()->subDays(fake()->numberBetween(1, 20))->subMinutes(fake()->numberBetween(10, 50));

        return [
            'exam_id' => Exam::factory(),
            'user_id' => User::factory()->student(),
            'status' => 'completed',
            'is_practice' => false,
            'current_theta' => $theta,
            'current_se' => fake()->randomFloat(3, 0.28, 0.65),
            'final_score' => round(max(5, min(99, 50 + ($theta * 15))), 2),
            'passed' => $passed,
            'questions_answered' => $answered,
            'correct_count' => $correct,
            'termination_reason' => fake()->randomElement(['precision_reached', 'max_questions', 'manual_submit']),
            'instructor_feedback' => null,
            'instructor_feedback_at' => null,
            'current_question_id' => null,
            'active_session_token' => null,
            'violations_count' => 0,
            'last_heartbeat_at' => (clone $startedAt)->addMinutes(4),
            'last_violation_at' => null,
            'started_at' => $startedAt,
            'expires_at' => (clone $startedAt)->addMinutes(20),
            'completed_at' => (clone $startedAt)->addMinutes(fake()->numberBetween(4, 15)),
        ];
    }

    public function inProgress(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => 'in_progress',
            'final_score' => null,
            'passed' => null,
            'termination_reason' => null,
            'instructor_feedback' => null,
            'instructor_feedback_at' => null,
            'last_heartbeat_at' => now(),
            'started_at' => now()->subMinutes(3),
            'expires_at' => now()->addMinutes(17),
            'completed_at' => null,
        ]);
    }

    public function withFeedback(?string $feedback = null): static
    {
        return $this->state(fn (array $attributes) => [
            'instructor_feedback' => $feedback ?? fake()->sentence(14),
            'instructor_feedback_at' => now(),
        ]);
    }

    public function practice(): static
    {
        return $this->state(fn (array $attributes) => [
            'is_practice' => true,
        ]);
    }

    public function withAiSummary(): static
    {
        return $this->state(fn (array $attributes) => [
            'ai_summary' => [
                'headline' => 'Solid adaptive performance with room to sharpen upper-tier items.',
                'summary' => 'You demonstrated consistent mastery on foundational and intermediate questions while losing accuracy on high-discrimination advanced concepts.',
                'strengths' => ['Consistent response pacing', 'Strong foundational recall'],
                'focus_areas' => ['High-difficulty analytical items', 'Edge-case verification'],
                'recommendations' => [
                    'Review missed questions in the Mistake Bank.',
                    'Practice targeted advanced drills before your next official attempt.',
                ],
                'provider' => 'local_analyzer',
            ],
            'ai_summary_generated_at' => now()->subHour(),
        ]);
    }
}
