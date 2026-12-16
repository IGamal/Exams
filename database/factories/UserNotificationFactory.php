<?php

namespace Database\Factories;

use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<UserNotification>
 */
class UserNotificationFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory()->student(),
            'type' => fake()->randomElement(['exam_assigned', 'deadline_reminder', 'instructor_feedback', 'certificate_issued']),
            'title_en' => 'New Adaptive Exam Assigned',
            'title_ar' => 'تم تكليفك باختبار تكيفي جديد',
            'body_en' => fake()->sentence(10),
            'body_ar' => 'لديك اختبار تكيفي جديد جاهز للأداء في لوحة الطالب.',
            'action_url' => '/',
            'metadata' => null,
            'read_at' => null,
        ];
    }

    public function read(): static
    {
        return $this->state(fn (array $attributes) => [
            'read_at' => now()->subMinutes(fake()->numberBetween(5, 180)),
        ]);
    }
}
