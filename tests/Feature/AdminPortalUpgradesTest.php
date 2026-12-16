<?php

namespace Tests\Feature;

use App\Models\AiUsageLog;
use App\Models\Exam;
use App\Models\ExamAssignment;
use App\Models\ExamAttempt;
use App\Models\Group;
use App\Models\LoginHistory;
use App\Models\Question;
use App\Models\SiteSetting;
use App\Models\Topic;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\TotpService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminPortalUpgradesTest extends TestCase
{
    use RefreshDatabase;

    public function test_soft_deletes_recycle_bin_restore_and_force_delete(): void
    {
        $admin = User::factory()->admin()->create(['admin_subrole' => 'super_admin']);
        $student = User::factory()->student()->create(['name' => 'Trash Candidate']);
        $topic = Topic::factory()->create();
        $exam = Exam::factory()->create(['topic_id' => $topic->id, 'title' => 'Trash Exam']);
        $question = Question::factory()->create(['exam_id' => $exam->id, 'topic_id' => $topic->id]);
        $group = Group::factory()->create(['name' => 'Trash Cohort']);

        // Deleting user and exam soft-deletes them
        $this->actingAs($admin)->delete(route('admin.users.destroy', $student))->assertRedirect();
        $this->actingAs($admin)->delete(route('admin.exams.destroy', $exam))->assertRedirect();
        $question->delete();
        $group->delete();

        $this->assertSoftDeleted('users', ['id' => $student->id]);
        $this->assertSoftDeleted('exams', ['id' => $exam->id]);
        $this->assertSoftDeleted('questions', ['id' => $question->id]);
        $this->assertSoftDeleted('groups', ['id' => $group->id]);

        // Admin Trash tab displays deleted items
        $this->actingAs($admin)
            ->get(route('admin.section', 'trash'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Index')
                ->where('initialTab', 'trash')
                ->has('trashItems.users', 1)
                ->has('trashItems.exams', 1)
                ->has('trashItems.questions', 1)
                ->has('trashItems.groups', 1)
            );

        // Admin restores exam and purges user
        $this->actingAs($admin)
            ->post(route('admin.trash.restore', ['type' => 'exams', 'id' => $exam->id]))
            ->assertRedirect();
        $this->assertNull($exam->fresh()->deleted_at);

        $this->actingAs($admin)
            ->delete(route('admin.trash.force', ['type' => 'users', 'id' => $student->id]))
            ->assertRedirect();
        $this->assertDatabaseMissing('users', ['id' => $student->id]);
    }

    public function test_ai_governance_kill_switch_quotas_and_telemetry_logging(): void
    {
        $admin = User::factory()->admin()->create();
        $teacher = User::factory()->instructor()->create();

        // Teacher generates a draft -> AiUsageLog is created
        $this->actingAs($teacher)
            ->postJson(route('studio.exams.ai-generate'), [
                'title' => 'Graph Algorithms',
                'topic' => 'Shortest Paths',
                'question_type' => 'mcq',
                'count' => 2,
                'language' => 'en',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true);

        $this->assertDatabaseHas('ai_usage_logs', [
            'user_id' => $teacher->id,
            'context' => 'question_generation',
            'status' => 'success',
        ]);

        // Lower daily quota to 1 -> next call from teacher is blocked with 429
        $this->actingAs($admin)
            ->patch(route('admin.ai-governance.update'), [
                'ai_enabled' => true,
                'ai_model' => 'gemini-2.5-pro',
                'ai_daily_quota' => 1,
                'ai_monthly_quota' => 50,
            ])
            ->assertRedirect();

        $this->actingAs($teacher)
            ->postJson(route('studio.exams.ai-generate'), [
                'title' => 'Graph Algorithms',
                'topic' => 'Dynamic Programming',
                'count' => 1,
            ])
            ->assertStatus(429)
            ->assertJsonPath('reason', 'daily_quota_exceeded');

        $this->assertDatabaseHas('ai_usage_logs', [
            'user_id' => $teacher->id,
            'status' => 'blocked_quota',
        ]);

        // Disable global AI switch -> blocked with 403
        $this->actingAs($admin)
            ->patch(route('admin.ai-governance.update'), [
                'ai_enabled' => false,
                'ai_model' => 'gemini-2.5-flash',
                'ai_daily_quota' => 30,
                'ai_monthly_quota' => 300,
            ])
            ->assertRedirect();

        $this->actingAs($teacher)
            ->postJson(route('studio.exams.ai-generate'), [
                'title' => 'Graph Algorithms',
                'topic' => 'Trees',
                'count' => 1,
            ])
            ->assertStatus(403)
            ->assertJsonPath('reason', 'ai_disabled');

        $this->actingAs($admin)
            ->get(route('admin.section', 'ai_governance'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('aiGovernance.summary.ai_enabled', false)
                ->has('aiGovernance.recentLogs')
            );
    }

    public function test_scheduler_commands_and_admin_smtp_diagnostic(): void
    {
        Mail::fake();

        $admin = User::factory()->admin()->create();
        $student = User::factory()->student()->create();
        $exam = Exam::factory()->create([
            'status' => 'published',
            'time_limit_minutes' => 15,
            'closes_at' => now()->addHours(12),
        ]);
        Question::factory()->count(2)->create(['exam_id' => $exam->id]);

        $expiredAttempt = ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'status' => 'in_progress',
            'started_at' => now()->subMinutes(45),
        ]);

        // Assign exam to student's group with due_at within 24h for reminder command
        $otherStudent = User::factory()->student()->create();
        $group = Group::factory()->create(['is_active' => true]);
        $group->members()->attach($otherStudent->id, ['joined_at' => now()]);
        ExamAssignment::factory()->create([
            'group_id' => $group->id,
            'exam_id' => $exam->id,
            'due_at' => now()->addHours(18),
        ]);

        // Old read notification for pruning command
        UserNotification::factory()->create([
            'user_id' => $student->id,
            'read_at' => now()->subDays(120),
        ]);

        // Admin executes scheduler commands on-demand
        $this->actingAs($admin)
            ->post(route('admin.system.run-command'), ['command' => 'exams:finalize-expired'])
            ->assertRedirect();
        $this->assertSame('completed', $expiredAttempt->fresh()->status);

        $this->actingAs($admin)
            ->post(route('admin.system.run-command'), ['command' => 'exams:send-deadline-reminders'])
            ->assertRedirect();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $otherStudent->id,
            'type' => 'exam_deadline_reminder',
        ]);

        $this->actingAs($admin)
            ->post(route('admin.system.run-command'), ['command' => 'system:prune-stale'])
            ->assertRedirect();

        // SMTP diagnostic
        $this->actingAs($admin)
            ->post(route('admin.system.test-smtp'), ['to_email' => 'ops@exams.test'])
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertDatabaseHas('audit_logs', ['action' => 'system.smtp_tested']);
    }

    public function test_shared_question_bank_requires_admin_moderation_before_publishing(): void
    {
        $admin = User::factory()->admin()->create();
        $author = User::factory()->instructor()->create();
        $otherTeacher = User::factory()->instructor()->create();

        $exam = Exam::factory()->create(['creator_id' => $author->id]);
        $question = Question::factory()->create([
            'exam_id' => $exam->id,
            'is_shared' => false,
            'shared_status' => 'none',
            'stem' => 'Teacher Shared Bank Moderation Item',
        ]);

        // Teacher submits question to shared bank -> status is pending, NOT visible to otherTeacher
        $this->actingAs($author)
            ->patch(route('studio.questions.toggle-shared', $question))
            ->assertRedirect();

        $question->refresh();
        $this->assertTrue($question->is_shared);
        $this->assertSame('pending', $question->shared_status);

        $this->actingAs($otherTeacher)
            ->get(route('teacher.section', 'questions'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('questionBank', fn ($rows): bool => collect($rows)->where('id', $question->id)->isEmpty())
            );

        // Admin approves -> becomes visible to otherTeacher and notifies author
        $this->actingAs($admin)
            ->patch(route('admin.shared-bank.approve', $question))
            ->assertRedirect();

        $this->assertSame('approved', $question->fresh()->shared_status);
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $author->id,
            'type' => 'shared_question_approved',
        ]);

        $this->actingAs($otherTeacher)
            ->get(route('teacher.section', 'questions'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('questionBank', fn ($rows): bool => collect($rows)->where('id', $question->id)->isNotEmpty())
            );

        // Admin rejects with reason
        $this->actingAs($admin)
            ->patch(route('admin.shared-bank.reject', $question), ['reason' => 'Needs clearer distractors'])
            ->assertRedirect();

        $question->refresh();
        $this->assertSame('rejected', $question->shared_status);
        $this->assertSame('Needs clearer distractors', $question->shared_rejection_reason);
    }

    public function test_branding_legal_cms_admin_subrole_and_two_factor_login_history_work(): void
    {
        Storage::fake('public');

        $admin = User::factory()->admin()->create([
            'email' => 'boss@exams.test',
            'password' => 'secret1234',
            'admin_subrole' => 'super_admin',
        ]);

        // 1. Admin creates a sub-role admin
        $this->actingAs($admin)
            ->post(route('admin.users.store'), [
                'name' => 'Proctor Lead',
                'email' => 'proctor@exams.test',
                'password' => 'secret1234',
                'role' => 'admin',
                'admin_subrole' => 'exam_proctor',
                'is_active' => true,
                'email_verified' => true,
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('users', [
            'email' => 'proctor@exams.test',
            'role' => 'admin',
            'admin_subrole' => 'exam_proctor',
        ]);

        // 2. Upload logo, favicon, signature & update legal/FAQ CMS
        $this->actingAs($admin)
            ->post(route('admin.settings.update'), [
                'site_name_en' => 'Apex Adaptive',
                'site_name_ar' => 'أبيكس التكيفية',
                'tagline_en' => 'Smart assessment',
                'tagline_ar' => 'تقييم ذكي',
                'default_locale' => 'en',
                'default_theme' => 'light',
                'certificate_signer_name' => 'Dr. Nadia Kareem',
                'certificate_signer_title' => 'Dean of Assessment',
                'privacy_en' => 'Custom Privacy En',
                'privacy_ar' => 'خصوصية مخصصة',
                'terms_en' => 'Custom Terms En',
                'terms_ar' => 'شروط مخصصة',
                'faq_json' => [
                    [
                        'q_en' => 'What is IRT?',
                        'a_en' => 'Item Response Theory.',
                        'q_ar' => 'ما هي نظرية الاستجابة؟',
                        'a_ar' => 'نموذج قياس نفسي.',
                    ],
                ],
                'logo' => UploadedFile::fake()->image('logo.png', 128, 128),
                'favicon' => UploadedFile::fake()->image('favicon.png', 32, 32),
                'certificate_signature' => UploadedFile::fake()->image('sig.png', 240, 80),
            ])
            ->assertRedirect();

        $settings = SiteSetting::current();
        $this->assertNotNull($settings->logo_path);
        $this->assertNotNull($settings->favicon_path);
        $this->assertNotNull($settings->certificate_signature_path);
        Storage::disk('public')->assertExists($settings->logo_path);

        // Public Legal & FAQ routes render cleanly
        $this->get('/privacy')->assertOk()->assertInertia(fn (Assert $p) => $p->component('Legal/StaticPage')->where('pageKey', 'privacy'));
        $this->get('/terms')->assertOk()->assertInertia(fn (Assert $p) => $p->component('Legal/StaticPage')->where('pageKey', 'terms'));
        $this->get('/faq')->assertOk()->assertInertia(fn (Assert $p) => $p->component('Legal/StaticPage')->where('pageKey', 'faq'));

        // 3. Two-Factor Authentication Setup, Confirm, Login Challenge & Login History
        $this->actingAs($admin)->post(route('account.two-factor.setup'))->assertRedirect();
        $secret = session('two_factor_setup_secret');
        $this->assertNotEmpty($secret);

        $totp = app(TotpService::class);
        $validCode = $totp->currentCode($secret);

        $this->actingAs($admin)
            ->post(route('account.two-factor.confirm'), ['code' => $validCode])
            ->assertRedirect();

        $this->assertTrue($admin->fresh()->hasTwoFactorEnabled());
        $recoveryCodes = $admin->fresh()->two_factor_recovery_codes;
        $this->assertCount(8, $recoveryCodes);

        // Logout and attempt login -> triggers failed log then 2FA challenge -> recovery code login
        $this->post('/logout');

        $this->post('/login', [
            'email' => 'boss@exams.test',
            'password' => 'wrong-pass',
        ])->assertSessionHasErrors('email');

        $this->assertDatabaseHas('login_histories', [
            'email' => 'boss@exams.test',
            'status' => 'failed',
        ]);

        $this->post('/login', [
            'email' => 'boss@exams.test',
            'password' => 'secret1234',
        ])->assertRedirect(route('two-factor.login'));

        $this->assertGuest();

        $this->post(route('two-factor.verify'), [
            'recovery_code' => $recoveryCodes[0],
        ])->assertRedirect(route('admin.index'));

        $this->assertAuthenticatedAs($admin);
        $this->assertCount(7, $admin->fresh()->two_factor_recovery_codes);
        $this->assertSame(
            LoginHistory::query()->where('user_id', $admin->id)->where('status', 'success')->count() >= 1,
            true
        );

        // Disable 2FA
        $this->actingAs($admin)
            ->delete(route('account.two-factor.disable'), ['current_password' => 'secret1234'])
            ->assertRedirect();
        $this->assertFalse($admin->fresh()->hasTwoFactorEnabled());
    }
}
