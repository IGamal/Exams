<?php

namespace Database\Factories;

use App\Models\AttemptProctorSnapshot;
use App\Models\ExamAttempt;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AttemptProctorSnapshot>
 */
class AttemptProctorSnapshotFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'attempt_id' => ExamAttempt::factory(),
            'capture_type' => fake()->randomElement(['pre_exam', 'periodic']),
            'image_path' => 'proctor-snapshots/sample-frame.png',
            'ip_address' => fake()->ipv4(),
            'face_detected' => true,
            'notes' => null,
            'captured_at' => now()->subMinutes(fake()->numberBetween(1, 30)),
        ];
    }
}
