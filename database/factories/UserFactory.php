<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    /**
     * The current password being used by the factory.
     */
    protected static ?string $password;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'role' => 'student',
            'teacher_approval_status' => 'approved',
            'headline' => fake()->jobTitle(),
            'is_active' => true,
            'remember_token' => Str::random(10),
        ];
    }

    public function admin(): static
    {
        return $this->state(fn (array $attributes) => [
            'role' => 'admin',
            'headline' => 'Platform Administrator',
        ]);
    }

    public function instructor(): static
    {
        return $this->state(fn (array $attributes) => [
            'role' => 'instructor',
            'headline' => fake()->randomElement([
                'Senior Assessment Author',
                'Computer Science Instructor',
                'Psychometrics Specialist',
                'Lead Technical Educator',
            ]),
        ]);
    }

    public function student(): static
    {
        return $this->state(fn (array $attributes) => [
            'role' => 'student',
            'headline' => fake()->randomElement([
                'Software Engineering Candidate',
                'Computer Science Student',
                'Full-Stack Developer',
                'Graduate Candidate',
            ]),
        ]);
    }

    public function suspended(): static
    {
        return $this->state(fn (array $attributes) => [
            'is_active' => false,
        ]);
    }

    public function withAvatar(string $path = 'avatars/sample-avatar.png'): static
    {
        return $this->state(fn (array $attributes) => [
            'avatar_path' => $path,
        ]);
    }

    public function mustChangePassword(): static
    {
        return $this->state(fn (array $attributes) => [
            'must_change_password' => true,
        ]);
    }

    public function pendingTeacher(): static
    {
        return $this->state(fn (array $attributes) => [
            'role' => 'student',
            'teacher_approval_status' => 'pending',
            'headline' => fake()->randomElement([
                'Physics Lecturer (Applicant)',
                'Computer Science Instructor (Pending)',
                'STEM Assessment Author (Applicant)',
            ]),
        ]);
    }

    /**
     * Indicate that the model's email address should be unverified.
     */
    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }
}
