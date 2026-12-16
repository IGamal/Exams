<?php

namespace Database\Factories;

use App\Models\Certificate;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Certificate>
 */
class CertificateFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'certificate_code' => 'CERT-'.Str::upper(Str::random(10)),
            'attempt_id' => ExamAttempt::factory(),
            'user_id' => User::factory()->student(),
            'exam_id' => Exam::factory(),
            'recipient_name' => fake()->name(),
            'exam_title' => fake()->sentence(4),
            'final_score' => fake()->randomFloat(1, 65, 98),
            'theta' => fake()->randomFloat(3, 0.3, 2.4),
            'proficiency_band' => fake()->randomElement(['Proficient', 'Mastery']),
            'issued_at' => now()->subDays(fake()->numberBetween(0, 14)),
            'revoked_at' => null,
        ];
    }

    public function revoked(): static
    {
        return $this->state(fn (array $attributes) => [
            'revoked_at' => now()->subHour(),
        ]);
    }
}
