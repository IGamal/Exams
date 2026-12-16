<?php

namespace Database\Factories;

use App\Models\TeacherWebhook;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<TeacherWebhook>
 */
class TeacherWebhookFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory()->instructor(),
            'name' => fake()->words(2, true).' LMS Hook',
            'url' => 'https://lms.example.test/webhooks/adaptive-exams',
            'secret' => 'whsec_'.Str::random(32),
            'events' => ['attempt.completed', 'certificate.issued'],
            'is_active' => true,
            'last_triggered_at' => null,
            'last_status_code' => null,
            'last_error' => null,
        ];
    }
}
