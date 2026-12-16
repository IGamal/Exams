<?php

namespace Database\Factories;

use App\Models\SiteSetting;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SiteSetting>
 */
class SiteSettingFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'site_name_en' => 'Adaptive Exams',
            'site_name_ar' => 'منصة الاختبارات التكيفية',
            'tagline_en' => 'Precision assessments that adapt to every response',
            'tagline_ar' => 'تقييمات دقيقة تتكيف مع كل إجابة في الوقت الفعلي',
            'announcement_en' => null,
            'announcement_ar' => null,
            'default_locale' => 'en',
            'default_theme' => 'light',
            'allow_registration' => true,
            'allow_teacher_registration' => true,
            'require_teacher_approval' => false,
            'default_proctoring_enabled' => false,
            'default_require_fullscreen' => false,
            'default_max_violations' => 3,
            'default_time_limit_minutes' => 15,
            'default_adaptive_mode' => 'irt_3pl',
            'maintenance_mode' => false,
            'support_email' => 'support@exams.test',
            'ai_enabled' => true,
            'ai_model' => 'gemini-2.5-flash',
            'ai_daily_quota' => 30,
            'ai_monthly_quota' => 300,
            'logo_path' => null,
            'favicon_path' => null,
            'certificate_signature_path' => null,
            'certificate_signer_name' => 'Academic Examination Board',
            'certificate_signer_title' => 'Director of Assessment',
        ];
    }
}
