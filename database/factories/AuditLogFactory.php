<?php

namespace Database\Factories;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AuditLog>
 */
class AuditLogFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'actor_id' => User::factory()->admin(),
            'action' => fake()->randomElement([
                'user.role_changed',
                'exam.deleted',
                'exam.status_changed',
                'attempt.extended',
                'attempt.terminated',
                'settings.updated',
            ]),
            'target_type' => fake()->randomElement(['User', 'Exam', 'ExamAttempt', 'SiteSetting']),
            'target_id' => fake()->numberBetween(1, 50),
            'target_label' => fake()->sentence(3),
            'metadata' => ['note' => fake()->sentence(5)],
            'ip_address' => fake()->ipv4(),
            'created_at' => now()->subMinutes(fake()->numberBetween(5, 600)),
        ];
    }
}
