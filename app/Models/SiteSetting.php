<?php

namespace App\Models;

use Database\Factories\SiteSettingFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

#[Fillable([
    'site_name_en',
    'site_name_ar',
    'tagline_en',
    'tagline_ar',
    'announcement_en',
    'announcement_ar',
    'default_locale',
    'default_theme',
    'allow_registration',
    'allow_teacher_registration',
    'require_teacher_approval',
    'default_proctoring_enabled',
    'default_require_fullscreen',
    'default_max_violations',
    'default_time_limit_minutes',
    'default_adaptive_mode',
    'maintenance_mode',
    'support_email',
    'ai_enabled',
    'ai_model',
    'ai_daily_quota',
    'ai_monthly_quota',
    'logo_path',
    'favicon_path',
    'certificate_signature_path',
    'certificate_signer_name',
    'certificate_signer_title',
    'privacy_en',
    'privacy_ar',
    'terms_en',
    'terms_ar',
    'faq_json',
])]
class SiteSetting extends Model
{
    /** @use HasFactory<SiteSettingFactory> */
    use HasFactory;

    /** @var array<int, string> */
    public const AVAILABLE_AI_MODELS = [
        'gemini-2.5-flash',
        'gemini-2.5-pro',
        'gemini-2.5-flash-lite',
        'gemini-2.0-flash',
    ];

    protected function casts(): array
    {
        return [
            'allow_registration' => 'boolean',
            'allow_teacher_registration' => 'boolean',
            'require_teacher_approval' => 'boolean',
            'default_proctoring_enabled' => 'boolean',
            'default_require_fullscreen' => 'boolean',
            'default_max_violations' => 'integer',
            'default_time_limit_minutes' => 'integer',
            'maintenance_mode' => 'boolean',
            'ai_enabled' => 'boolean',
            'ai_daily_quota' => 'integer',
            'ai_monthly_quota' => 'integer',
            'faq_json' => 'array',
        ];
    }

    public static function current(): self
    {
        if (! Schema::hasTable('site_settings')) {
            return new self(self::defaults());
        }

        return self::query()->first() ?? self::query()->create(self::defaults());
    }

    /**
     * @return array<string, mixed>
     */
    public static function defaults(): array
    {
        return [
            'site_name_en' => 'Adaptive Exams',
            'site_name_ar' => 'منصة الاختبارات التكيفية',
            'tagline_en' => 'Precision assessments that adapt to every response',
            'tagline_ar' => 'تقييمات دقيقة تتكيف مع كل إجابة في الوقت الفعلي',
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
            'certificate_signer_name' => 'Academic Examination Board',
            'certificate_signer_title' => 'Director of Assessment',
            'privacy_en' => self::defaultPrivacyEn(),
            'privacy_ar' => self::defaultPrivacyAr(),
            'terms_en' => self::defaultTermsEn(),
            'terms_ar' => self::defaultTermsAr(),
            'faq_json' => self::defaultFaqs(),
        ];
    }

    public function logoUrl(): ?string
    {
        return $this->resolveAssetUrl($this->logo_path);
    }

    public function faviconUrl(): ?string
    {
        return $this->resolveAssetUrl($this->favicon_path);
    }

    public function certificateSignatureUrl(): ?string
    {
        return $this->resolveAssetUrl($this->certificate_signature_path);
    }

    private function resolveAssetUrl(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        if (Str::startsWith($path, ['http://', 'https://', '/'])) {
            return $path;
        }

        return '/storage/'.ltrim($path, '/');
    }

    public static function defaultPrivacyEn(): string
    {
        return "We collect account details, exam response telemetry, and proctoring integrity events strictly to deliver adaptive testing, verify certificates, and maintain academic fairness.\n\nData is encrypted at rest where sensitive (including 2FA secrets) and is never sold to third parties. Contact the institution administrator to request account export or removal.";
    }

    public static function defaultPrivacyAr(): string
    {
        return "تجمع المنصة بيانات الحساب وإجابات الاختبارات وسجلات النزاهة الأكاديمية حصرياً لتشغيل محرك التقييم التكيفي والتحقق من الشهادات والحفاظ على نزاهة الاختبارات.\n\nيتم تشفير البيانات الحساسة (بما فيها مفاتيح المصادقة الثنائية) ولا تتم مشاركتها أو بيعها لأي طرف ثالث.";
    }

    public static function defaultTermsEn(): string
    {
        return "By starting a graded assessment, examinees agree to abide by institutional academic integrity guidelines, time limits, and proctoring policies.\n\nAutomated integrity checks log fullscreen exits, tab switches, and session anomalies for instructor and administrator review.";
    }

    public static function defaultTermsAr(): string
    {
        return "ببدء أي اختبار مقيّم، يلتزم المختبر بقواعد النزاهة الأكاديمية وحدود الوقت وسياسات المراقبة الخاصة بالمؤسسة التعليمية.\n\nيتم تسجيل خروج وضع ملء الشاشة أو مغادرة نافذة الاختبار أو تنبيهات الجلسة لمراجعتها من المعلم والإدارة.";
    }

    /**
     * @return array<int, array<string, string>>
     */
    public static function defaultFaqs(): array
    {
        return [
            [
                'q_en' => 'How does the adaptive engine select my next question?',
                'a_en' => 'Using 3-Parameter Logistic (3PL) Item Response Theory, the engine estimates your ability (theta) after each response and selects the item that maximizes Fisher information near your current estimate.',
                'q_ar' => 'كيف يختار المحرك التكيفي السؤال التالي؟',
                'a_ar' => 'يعتمد المحرك على نموذج نظرية الاستجابة للمفردة (3PL IRT) لتقدير مستواك (ثيتا) بعد كل إجابة واختيار السؤال الأكثر دقة وملاءمة لمستواك الحالي.',
            ],
            [
                'q_en' => 'What happens if my browser disconnects during an exam?',
                'a_en' => 'Your session progress and answered items are persisted on the server. When permitted by your instructor or accommodation rules, you can resume until the exam window closes.',
                'q_ar' => 'ماذا يحدث إذا انقطع الاتصال أثناء الاختبار؟',
                'a_ar' => 'يتم حفظ جميع إجاباتك وتقدمك على الخادم تلقائياً، ويمكنك استئناف الجلسة طالما كانت نافذة الاختبار مفتوحة وضمن المدة المحددة.',
            ],
            [
                'q_en' => 'How can employers or universities verify a certificate?',
                'a_en' => 'Every issued certificate contains a unique verification code and QR link that anyone can validate on the public Verify page.',
                'q_ar' => 'كيف يمكن التحقق من صحة الشهادات الصادرة؟',
                'a_ar' => 'تحمل كل شهادة رمز تحقق فريد ورمز استجابة سريعة (QR) يمكن فحصه عبر صفحة التحقق العامة للتأكد من صلاحيتها.',
            ],
        ];
    }
}
