<?php

namespace Database\Factories;

use App\Models\TeacherApiToken;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TeacherApiToken>
 */
class TeacherApiTokenFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $pair = TeacherApiToken::generateTokenPair();

        return [
            'user_id' => User::factory()->instructor(),
            'name' => fake()->words(2, true).' Integration Key',
            'token_hash' => $pair['hash'],
            'token_prefix' => $pair['prefix'],
            'abilities' => TeacherApiToken::SUPPORTED_ABILITIES,
            'is_active' => true,
            'last_used_at' => null,
            'expires_at' => now()->addYear(),
        ];
    }
}
