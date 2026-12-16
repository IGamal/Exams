<?php

namespace Database\Factories;

use App\Models\StudentStudyGoal;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StudentStudyGoal>
 */
class StudentStudyGoalFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $targetTheta = fake()->randomElement([0.5, 0.85, 1.2, 1.5]);

        return [
            'user_id' => User::factory()->student(),
            'topic_id' => Topic::factory(),
            'title' => fake()->randomElement([
                'Master Algorithms & IRT Fundamentals',
                'Reach Senior Certification Readiness',
                'Backend Architecture Mastery Target',
                'Quantitative Problem-Solving Sprint',
            ]),
            'target_theta' => $targetTheta,
            'target_score' => min(99.0, max(50.0, round(50.0 + ($targetTheta * 15.0), 1))),
            'weekly_hours' => fake()->numberBetween(3, 12),
            'daily_question_goal' => fake()->randomElement([10, 15, 20, 25]),
            'target_exam_date' => now()->addDays(fake()->numberBetween(14, 60))->format('Y-m-d'),
            'status' => 'active',
            'notes' => fake()->sentence(8),
            'ai_roadmap' => null,
            'ai_roadmap_generated_at' => null,
        ];
    }
}
