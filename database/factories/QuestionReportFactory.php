<?php

namespace Database\Factories;

use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\QuestionReport;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<QuestionReport>
 */
class QuestionReportFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'question_id' => Question::factory(),
            'exam_id' => Exam::factory(),
            'attempt_id' => ExamAttempt::factory(),
            'user_id' => User::factory()->student(),
            'reason' => fake()->randomElement(['typo', 'wrong_answer', 'unclear', 'technical_media', 'other']),
            'notes' => fake()->sentence(12),
            'status' => 'open',
            'resolved_by' => null,
            'resolution_note' => null,
            'resolved_at' => null,
        ];
    }

    public function resolved(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => 'resolved',
            'resolved_by' => User::factory()->instructor(),
            'resolution_note' => 'Verified and updated question wording and calibration.',
            'resolved_at' => now()->subHours(fake()->numberBetween(1, 48)),
        ]);
    }
}
