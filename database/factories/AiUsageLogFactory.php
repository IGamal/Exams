<?php

namespace Database\Factories;

use App\Models\AiUsageLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AiUsageLog>
 */
class AiUsageLogFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $status = fake()->randomElement(['success', 'success', 'success', 'fallback', 'failed']);
        $requested = fake()->numberBetween(1, 5);
        $generated = $status === 'failed' ? 0 : $requested;

        return [
            'user_id' => User::factory(),
            'exam_id' => null,
            'context' => fake()->randomElement(['question_generation', 'essay_grading', 'study_summary']),
            'provider' => 'gemini',
            'model' => fake()->randomElement(['gemini-2.5-flash', 'gemini-2.5-pro']),
            'items_requested' => $requested,
            'items_generated' => $generated,
            'estimated_tokens' => $generated * fake()->numberBetween(180, 420),
            'status' => $status,
            'error_message' => $status === 'failed' ? 'Upstream model timeout (504).' : null,
        ];
    }
}
