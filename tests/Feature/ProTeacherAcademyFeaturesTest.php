<?php

namespace Tests\Feature;

use App\Models\AttemptAnswer;
use App\Models\AttemptProctorSnapshot;
use App\Models\Certificate;
use App\Models\Exam;
use App\Models\ExamAssignment;
use App\Models\ExamAttempt;
use App\Models\ExamVoucher;
use App\Models\Group;
use App\Models\GroupMembership;
use App\Models\Question;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionTier;
use App\Models\SubscriptionTierFeature;
use App\Models\TeacherBranding;
use App\Models\TeacherWebhook;
use App\Models\Topic;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ProTeacherAcademyFeaturesTest extends TestCase
{
    use RefreshDatabase;

    public function test_free_teacher_is_blocked_from_pro_features_and_pro_teacher_is_allowed(): void
    {
        $freeTier = SubscriptionTier::factory()->free()->create([
            'slug' => 'free-starter',
            'is_default' => true,
        ]);
        $proTier = SubscriptionTier::factory()->pro()->create([
            'slug' => 'teacher-pro',
        ]);

        $proKeys = [
            'custom_branding',
            'ai_exam_translator',
            'diagnostics_auto_calibration',
            'paid_exam_vouchers',
            'webhooks_api',
            'bulk_import_export_printable',
            'proctoring_lockdown',
        ];

        foreach ($proKeys as $key) {
            $feat = SubscriptionFeature::factory()->proOnly()->create(['key' => $key]);
            SubscriptionTierFeature::create([
                'subscription_tier_id' => $proTier->id,
                'subscription_feature_id' => $feat->id,
                'is_enabled' => true,
            ]);
        }

        $instructor = User::factory()->instructor()->create([
            'subscription_tier_id' => $freeTier->id,
        ]);
        $exam = Exam::factory()->create(['creator_id' => $instructor->id]);
        $question = Question::factory()->create(['exam_id' => $exam->id]);

        $this->actingAs($instructor)
            ->post('/studio/pro/branding', ['academy_name' => 'Free Blocked Academy'])
            ->assertForbidden();

        $this->actingAs($instructor)
            ->post("/studio/exams/{$exam->id}/translate", ['target_language' => 'ar'])
            ->assertForbidden();

        $this->actingAs($instructor)
            ->postJson("/studio/exams/{$exam->id}/questions/{$question->id}/ai-doctor")
            ->assertForbidden();

        $this->actingAs($instructor)
            ->post("/studio/exams/{$exam->id}/vouchers", ['quantity' => 2])
            ->assertForbidden();

        $this->actingAs($instructor)
            ->post('/studio/pro/webhooks', [
                'name' => 'Blocked Hook',
                'url' => 'https://lms.example.test/hook',
                'events' => ['attempt.completed'],
            ])
            ->assertForbidden();

        $this->actingAs($instructor)
            ->post('/studio/pro/api-tokens', ['name' => 'Blocked Key'])
            ->assertForbidden();

        $this->actingAs($instructor)
            ->post("/studio/exams/{$exam->id}/questions/import", [
                'format' => 'moodle_xml',
                'raw_content' => '<quiz><question type="multichoice"><questiontext><text>Q</text></questiontext><answer fraction="100"><text>A</text></answer><answer fraction="0"><text>B</text></answer><answer fraction="0"><text>C</text></answer><answer fraction="0"><text>D</text></answer></question></quiz>',
            ])
            ->assertForbidden();

        $this->actingAs($instructor)
            ->put("/studio/exams/{$exam->id}", [
                'title' => $exam->title,
                'description' => $exam->description,
                'status' => $exam->status,
                'adaptive_mode' => $exam->adaptive_mode,
                'min_questions' => $exam->min_questions,
                'max_questions' => $exam->max_questions,
                'target_se' => $exam->target_se,
                'initial_theta' => $exam->initial_theta,
                'passing_theta' => $exam->passing_theta,
                'time_limit_minutes' => $exam->time_limit_minutes,
                'require_webcam' => true,
            ])
            ->assertSessionHasErrors('require_webcam');

        // Upgrade instructor to Teacher Pro
        $instructor->update([
            'subscription_tier_id' => $proTier->id,
            'subscription_expires_at' => now()->addMonth(),
        ]);

        $this->actingAs($instructor)
            ->post('/studio/pro/branding', [
                'academy_name' => 'Rostova Pro Academy',
                'brand_color' => '#0f766e',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('teacher_brandings', [
            'user_id' => $instructor->id,
            'academy_name' => 'Rostova Pro Academy',
            'brand_color' => '#0f766e',
        ]);
    }

    public function test_white_label_branding_renders_on_pro_suite_certificates_printable_and_group_reports(): void
    {
        Storage::fake('public');

        $instructor = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();
        $exam = Exam::factory()->create([
            'creator_id' => $instructor->id,
            'topic_id' => $topic->id,
        ]);
        $group = Group::factory()->create(['teacher_id' => $instructor->id]);

        $this->actingAs($instructor)
            ->post('/studio/pro/branding', [
                'academy_name' => 'Atlas Psychometric Institute',
                'academy_tagline' => 'Certified Adaptive Testing',
                'brand_color' => '#1d4ed8',
                'certificate_signer_name' => 'Dr. Nadia Kareem',
                'certificate_signer_title' => 'Academic Dean',
                'report_footer_note' => 'Verified White-Label Footer',
                'show_platform_branding' => false,
                'logo' => UploadedFile::fake()->image('logo.png', 160, 60),
                'certificate_signature' => UploadedFile::fake()->image('sig.png', 180, 60),
            ])
            ->assertRedirect();

        $branding = TeacherBranding::query()->where('user_id', $instructor->id)->firstOrFail();
        $this->assertNotNull($branding->logo_path);
        $this->assertNotNull($branding->certificate_signature_path);
        Storage::disk('public')->assertExists($branding->logo_path);
        Storage::disk('public')->assertExists($branding->certificate_signature_path);

        $attempt = ExamAttempt::factory()->create([
            'user_id' => $student->id,
            'exam_id' => $exam->id,
            'status' => 'completed',
            'completed_at' => now(),
        ]);
        $cert = Certificate::query()->create([
            'attempt_id' => $attempt->id,
            'user_id' => $student->id,
            'exam_id' => $exam->id,
            'certificate_code' => 'CERT-WHITE-001',
            'recipient_name' => $student->name,
            'exam_title' => $exam->title,
            'final_score' => 91.5,
            'theta' => 1.45,
            'proficiency_band' => 'master',
            'issued_at' => now(),
        ]);

        $this->actingAs($instructor)
            ->get('/teacher/pro')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/Index')
                ->where('initialTab', 'pro')
                ->where('proSuite.branding.academy_name', 'Atlas Psychometric Institute')
                ->where('proSuite.branding.brand_color', '#1d4ed8')
            );

        $this->get(route('certificates.show', $cert->certificate_code))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Certificates/Show')
                ->where('certificate.teacher_branding.academy_name', 'Atlas Psychometric Institute')
                ->where('certificate.teacher_branding.certificate_signer_name', 'Dr. Nadia Kareem')
            );

        $this->actingAs($instructor)
            ->get(route('studio.exams.printable', $exam))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/ExamPrintable')
                ->where('teacherBranding.academy_name', 'Atlas Psychometric Institute')
            );

        $this->actingAs($instructor)
            ->get(route('teacher.groups.show', $group))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/GroupDetail')
                ->where('teacherBranding.academy_name', 'Atlas Psychometric Institute')
            );
    }

    public function test_bilingual_ai_translator_and_ai_item_doctor_preserve_latex_and_apply_fixes(): void
    {
        $instructor = User::factory()->instructor()->create();
        $exam = Exam::factory()->create([
            'creator_id' => $instructor->id,
            'title' => 'Calculus & IRT Readiness',
            'description' => 'Assess derivatives and $\\theta$ estimation.',
        ]);
        $question = Question::factory()->create([
            'exam_id' => $exam->id,
            'stem' => 'Compute the derivative of $f(x) = x^2$ at $x = 3$.',
            'difficulty' => 1.25,
            'discrimination' => 0.52,
            'correct_option' => 'b',
        ]);

        // Translate duplicate copy
        $this->actingAs($instructor)
            ->post("/studio/exams/{$exam->id}/translate", [
                'target_language' => 'ar',
                'mode' => 'duplicate',
            ])
            ->assertRedirect();

        $translatedExam = Exam::query()->where('id', '!=', $exam->id)->latest('id')->firstOrFail();
        $this->assertSame('draft', $translatedExam->status);
        $translatedQ = $translatedExam->questions()->firstOrFail();
        $this->assertSame(1.25, (float) $translatedQ->difficulty);
        $this->assertStringContainsString('$f(x) = x^2$', $translatedQ->stem);

        // Run AI Item Doctor & apply suggested fix
        $doctorResponse = $this->actingAs($instructor)
            ->postJson("/studio/exams/{$exam->id}/questions/{$question->id}/ai-doctor", [
                'locale' => 'en',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->json('diagnosis');

        $this->assertNotEmpty($doctorResponse['diagnosis_summary'] ?? null);
        $this->assertNotEmpty($doctorResponse['improved_stem'] ?? null);

        $this->actingAs($instructor)
            ->patch("/studio/exams/{$exam->id}/questions/{$question->id}/apply-ai-doctor", [
                'stem' => 'What is the value of $f\'(3)$ when $f(x) = x^2$?',
                'options' => [
                    ['id' => 'a', 'text' => '3'],
                    ['id' => 'b', 'text' => '6'],
                    ['id' => 'c', 'text' => '9'],
                    ['id' => 'd', 'text' => '12'],
                ],
                'explanation' => 'Using the power rule $f\'(x)=2x$, so $f\'(3)=6$.',
                'hint' => 'Apply the derivative power rule.',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $question->refresh();
        $this->assertStringContainsString('f\'(3)', $question->stem);
        $this->assertSame('Apply the derivative power rule.', $question->hint);
    }

    public function test_enhanced_proctoring_records_webcam_snapshots_device_drift_and_risk_score(): void
    {
        Storage::fake('public');

        $instructor = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $exam = Exam::factory()->create([
            'creator_id' => $instructor->id,
            'proctoring_enabled' => true,
            'require_webcam' => true,
            'webcam_interval_seconds' => 30,
            'max_violations' => 10,
        ]);
        Question::factory()->count(3)->create(['exam_id' => $exam->id, 'is_active' => true]);

        // Start attempt from IP 10.0.0.10 + UA Browser-A
        $this->actingAs($student)
            ->withServerVariables([
                'REMOTE_ADDR' => '10.0.0.10',
                'HTTP_USER_AGENT' => 'Browser-A/1.0',
            ])
            ->post(route('exams.start', $exam))
            ->assertRedirect();

        $attempt = ExamAttempt::query()->where('user_id', $student->id)->latest('id')->firstOrFail();
        $this->assertSame('10.0.0.10', $attempt->initial_ip);

        // Upload webcam snapshot (1x1 transparent PNG base64)
        $sampleB64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
        $this->actingAs($student)
            ->withServerVariables(['REMOTE_ADDR' => '10.0.0.10'])
            ->postJson("/attempts/{$attempt->id}/proctor-snapshot", [
                'capture_type' => 'pre_exam',
                'image_data' => $sampleB64,
                'face_detected' => true,
            ])
            ->assertCreated()
            ->assertJsonPath('ok', true);

        $snapshot = AttemptProctorSnapshot::query()->where('attempt_id', $attempt->id)->firstOrFail();
        Storage::disk('public')->assertExists($snapshot->image_path);

        // Trigger IP/UA drift from another browser/IP
        $sessionToken = $attempt->fresh()->active_session_token;
        $this->actingAs($student)
            ->withSession(["exam_lock_{$attempt->id}" => $sessionToken])
            ->withServerVariables([
                'REMOTE_ADDR' => '198.51.100.77',
                'HTTP_USER_AGENT' => 'Browser-B/99.0',
            ])
            ->postJson(route('attempts.heartbeat', $attempt))
            ->assertOk();

        $attempt->refresh();
        $this->assertSame('198.51.100.77', $attempt->last_ip);
        $this->assertGreaterThanOrEqual(1, $attempt->device_mismatch_count);
        $this->assertGreaterThan(0, $attempt->integrity_risk_score);

        // Finish attempt & verify instructor sees snapshots + risk score in Results
        $this->actingAs($student)->post(route('attempts.finish', $attempt));

        $this->actingAs($instructor)
            ->get(route('attempts.results', $attempt))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Exam/Results')
                ->where('attempt.device_mismatch_count', 2)
                ->has('proctorSnapshots', 1)
            );
    }

    public function test_cohort_learning_gain_and_rapid_guessing_analytics_appear_in_group_report(): void
    {
        $instructor = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $group = Group::factory()->create(['teacher_id' => $instructor->id]);
        GroupMembership::create([
            'group_id' => $group->id,
            'user_id' => $student->id,
            'joined_at' => now(),
        ]);

        $exam1 = Exam::factory()->create(['creator_id' => $instructor->id]);
        $exam2 = Exam::factory()->create(['creator_id' => $instructor->id]);
        $q1 = Question::factory()->create(['exam_id' => $exam1->id]);
        $q2 = Question::factory()->create(['exam_id' => $exam2->id]);

        $att1 = ExamAttempt::factory()->create([
            'exam_id' => $exam1->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'current_theta' => -0.60,
            'final_score' => 42.0,
            'completed_at' => now()->subDays(5),
        ]);
        AttemptAnswer::factory()->create([
            'attempt_id' => $att1->id,
            'question_id' => $q1->id,
            'step_number' => 1,
            'response_time_seconds' => 25,
        ]);

        $att2 = ExamAttempt::factory()->create([
            'exam_id' => $exam2->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'current_theta' => 0.50,
            'final_score' => 76.0,
            'integrity_risk_score' => 55,
            'completed_at' => now()->subHour(),
        ]);
        AttemptAnswer::factory()->create([
            'attempt_id' => $att2->id,
            'question_id' => $q2->id,
            'step_number' => 1,
            'response_time_seconds' => 2, // Rapid guess < 4s
        ]);

        $this->actingAs($instructor)
            ->get(route('teacher.groups.show', $group))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/GroupDetail')
                ->where('cohortReport.summary.avg_delta_theta', 1.1)
                ->where('cohortReport.summary.improved_count', 1)
                ->where('cohortReport.summary.rapid_guess_attempts', 1)
                ->where('cohortReport.summary.high_risk_attempts', 1)
                ->where('cohortReport.student_gains.0.delta_theta', 1.1)
            );
    }

    public function test_paid_exam_voucher_generation_redemption_csv_export_and_single_use_gate(): void
    {
        $instructor = User::factory()->instructor()->create();
        $studentA = User::factory()->student()->create();
        $studentB = User::factory()->student()->create();

        $exam = Exam::factory()->create([
            'creator_id' => $instructor->id,
            'requires_voucher' => true,
            'access_price' => 35.00,
            'access_currency' => 'USD',
        ]);
        Question::factory()->count(2)->create(['exam_id' => $exam->id, 'is_active' => true]);

        $this->actingAs($instructor)
            ->post("/studio/exams/{$exam->id}/vouchers", [
                'quantity' => 1,
                'max_uses' => 1,
                'prefix' => 'PAID',
                'label' => 'VIP Seat',
                'price' => 35.00,
                'currency' => 'USD',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $voucher = ExamVoucher::query()->where('exam_id', $exam->id)->firstOrFail();

        $exportResponse = $this->actingAs($instructor)
            ->get("/studio/exams/{$exam->id}/vouchers/export")
            ->assertOk();
        $this->assertStringContainsString($voucher->code, $exportResponse->streamedContent());

        // Student A sees AccessPin via exams.take with requires_voucher = true
        $this->actingAs($studentA)
            ->get(route('exams.take', $exam))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Exam/AccessPin')
                ->where('exam.requires_voucher', true)
            );

        // Wrong code fails validation
        $this->actingAs($studentA)
            ->post(route('exams.start', $exam), ['voucher_code' => 'BAD-CODE'])
            ->assertSessionHasErrors('voucher_code');

        // Valid single-use code redeems atomically & enrolls Student A
        $this->actingAs($studentA)
            ->post(route('exams.start', $exam), ['voucher_code' => $voucher->code])
            ->assertRedirect();

        $this->assertTrue($exam->hasEnrollmentFor($studentA));
        $this->assertSame(1, $voucher->fresh()->uses_count);

        // Student B cannot reuse an exhausted single-use voucher
        $this->actingAs($studentB)
            ->post(route('exams.start', $exam), ['voucher_code' => $voucher->code])
            ->assertSessionHasErrors('voucher_code');
    }

    public function test_moodle_xml_and_qti_xml_importers_create_calibrated_questions(): void
    {
        $instructor = User::factory()->instructor()->create();
        $exam = Exam::factory()->create(['creator_id' => $instructor->id]);

        $moodleXml = <<<'XML'
<quiz>
  <question type="multichoice">
    <questiontext format="html"><text>Which layer encrypts TLS?</text></questiontext>
    <answer fraction="0"><text>Physical</text></answer>
    <answer fraction="100"><text>Transport / Presentation</text></answer>
    <answer fraction="0"><text>Data Link</text></answer>
    <answer fraction="0"><text>ARP</text></answer>
    <generalfeedback><text>TLS protects transport security.</text></generalfeedback>
  </question>
</quiz>
XML;

        $this->actingAs($instructor)
            ->post("/studio/exams/{$exam->id}/questions/import", [
                'format' => 'moodle_xml',
                'raw_content' => $moodleXml,
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('questions', [
            'exam_id' => $exam->id,
            'stem' => 'Which layer encrypts TLS?',
            'correct_option' => 'b',
        ]);

        $qtiXml = <<<'XML'
<questestinterop>
  <item title="CAT Basics">
    <presentation>
      <material><mattext>What is Standard Error in IRT?</mattext></material>
      <response_lid ident="resp1">
        <render_choice>
          <response_label ident="a"><material><mattext>Ability threshold</mattext></material></response_label>
          <response_label ident="b"><material><mattext>Guessing floor</mattext></material></response_label>
          <response_label ident="c"><material><mattext>Measurement uncertainty</mattext></material></response_label>
          <response_label ident="d"><material><mattext>Sample size</mattext></material></response_label>
        </render_choice>
      </response_lid>
    </presentation>
    <resprocessing>
      <respcondition><conditionvar><varequal respident="resp1">c</varequal></conditionvar><setvar>1</setvar></respcondition>
    </resprocessing>
  </item>
</questestinterop>
XML;

        $this->actingAs($instructor)
            ->post("/studio/exams/{$exam->id}/questions/import", [
                'format' => 'qti_xml',
                'raw_content' => $qtiXml,
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('questions', [
            'exam_id' => $exam->id,
            'stem' => 'What is Standard Error in IRT?',
            'correct_option' => 'c',
        ]);
    }

    public function test_webhooks_rest_api_tokens_and_scheduled_reminders_work_end_to_end(): void
    {
        Http::fake([
            'https://hooks.example.test/*' => Http::response(['received' => true], 200),
        ]);

        $instructor = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $exam = Exam::factory()->create([
            'creator_id' => $instructor->id,
            'status' => 'published',
            'auto_reminders_enabled' => true,
            'closes_at' => now()->addMinutes(90),
        ]);
        $group = Group::factory()->create(['teacher_id' => $instructor->id, 'is_active' => true]);
        GroupMembership::create([
            'group_id' => $group->id,
            'user_id' => $student->id,
            'joined_at' => now(),
        ]);
        ExamAssignment::create([
            'exam_id' => $exam->id,
            'group_id' => $group->id,
            'assigned_by' => $instructor->id,
            'due_at' => now()->addMinutes(90),
        ]);

        // Webhook creation & HMAC ping
        $this->actingAs($instructor)
            ->post('/studio/pro/webhooks', [
                'name' => 'LMS Sync Hook',
                'url' => 'https://hooks.example.test/events',
                'events' => ['attempt.completed', 'certificate.issued'],
            ])
            ->assertRedirect()
            ->assertSessionHas('new_webhook_secret');

        $webhook = TeacherWebhook::query()->where('user_id', $instructor->id)->firstOrFail();

        $this->actingAs($instructor)
            ->post("/studio/pro/webhooks/{$webhook->id}/ping")
            ->assertRedirect()
            ->assertSessionHas('success');

        Http::assertSent(fn ($req) => $req->hasHeader('X-Webhook-Signature'));
        $this->assertSame(200, $webhook->fresh()->last_status_code);

        // REST API Token Auth & Scopes
        $tokenRes = $this->actingAs($instructor)
            ->post('/studio/pro/api-tokens', [
                'name' => 'Read-Only Key',
                'abilities' => ['exams:read', 'groups:read'],
            ]);
        $plainToken = $tokenRes->getSession()->get('new_api_token');
        $this->assertNotEmpty($plainToken);

        $this->getJson('/api/v1/studio/exams')->assertUnauthorized();

        $this->withHeader('Authorization', "Bearer {$plainToken}")
            ->getJson('/api/v1/studio/exams')
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('count', 1);

        $this->withHeader('Authorization', "Bearer {$plainToken}")
            ->getJson('/api/v1/studio/groups')
            ->assertOk()
            ->assertJsonPath('count', 1);

        // Missing vouchers:write scope should return 403
        $this->withHeader('Authorization', "Bearer {$plainToken}")
            ->postJson("/api/v1/studio/exams/{$exam->id}/vouchers", ['quantity' => 2])
            ->assertForbidden();

        // Scheduled 2h stage deadline reminder
        $this->artisan('exams:send-deadline-reminders')->assertExitCode(0);
        $this->assertSame(
            1,
            UserNotification::query()
                ->where('user_id', $student->id)
                ->where('type', 'exam_deadline_reminder')
                ->count()
        );

        // Running again does not duplicate the 2h stage notification
        $this->artisan('exams:send-deadline-reminders')->assertExitCode(0);
        $this->assertSame(
            1,
            UserNotification::query()
                ->where('user_id', $student->id)
                ->where('type', 'exam_deadline_reminder')
                ->count()
        );
    }
}
