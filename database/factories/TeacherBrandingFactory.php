<?php

namespace Database\Factories;

use App\Models\TeacherBranding;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TeacherBranding>
 */
class TeacherBrandingFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory()->instructor(),
            'academy_name' => fake()->company().' Academy',
            'academy_tagline' => fake()->catchPhrase(),
            'brand_color' => fake()->randomElement(['#4f46e5', '#0891b2', '#059669', '#7c3aed', '#d97706']),
            'logo_path' => null,
            'certificate_signature_path' => null,
            'certificate_signer_name' => fake()->name(),
            'certificate_signer_title' => 'Director of Academic Assessment',
            'report_footer_note' => 'Verified Institutional Adaptive Assessment Report',
            'show_platform_branding' => true,
        ];
    }
}
