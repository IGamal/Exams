<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\SiteSetting;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminPortalGroupThreeTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_tabs_support_server_side_pagination_and_multi_criteria_filtering(): void
    {
        $admin = User::factory()->admin()->create(['name' => 'Root Admin']);
        $instructor = User::factory()->instructor()->create(['name' => 'Dr. Ada Lovelace']);
        $students = User::factory()->count(15)->student()->create();
        $pendingTeacher = User::factory()->instructor()->pendingTeacher()->create([
            'name' => 'Pending Prof',
        ]);
        $unverifiedStudent = User::factory()->student()->unverified()->create([
            'name' => 'Unverified Sam',
        ]);
        $suspendedStudent = User::factory()->student()->create([
            'name' => 'Suspended Bob',
            'is_active' => false,
        ]);

        $topicAlpha = Topic::factory()->create(['name' => 'Algorithms', 'slug' => 'algorithms']);
        $topicBeta = Topic::factory()->create(['name' => 'Networks', 'slug' => 'networks']);

        $publishedExams = Exam::factory()->count(10)->create([
            'topic_id' => $topicAlpha->id,
            'creator_id' => $instructor->id,
            'status' => 'published',
        ]);
        Exam::factory()->count(4)->draft()->create([
            'topic_id' => $topicBeta->id,
            'creator_id' => $instructor->id,
        ]);

        // 18 attempts (> 15 per page) across outcomes and dates
        foreach (range(1, 12) as $i) {
            ExamAttempt::factory()->create([
                'user_id' => $students[$i % $students->count()]->id,
                'exam_id' => $publishedExams->first()->id,
                'status' => 'completed',
                'passed' => true,
                'final_score' => 88,
                'current_theta' => 1.1,
                'started_at' => now()->subDays(2),
                'completed_at' => now()->subDays(2),
            ]);
        }
        foreach (range(1, 6) as $i) {
            ExamAttempt::factory()->create([
                'user_id' => $students[$i % $students->count()]->id,
                'exam_id' => $publishedExams->last()->id,
                'status' => 'completed',
                'passed' => false,
                'final_score' => 35,
                'current_theta' => -0.9,
                'started_at' => now()->subDays(20),
                'completed_at' => now()->subDays(20),
            ]);
        }

        // 24 audit logs (> 20 per page)
        foreach (range(1, 22) as $i) {
            AuditLog::query()->create([
                'actor_id' => $admin->id,
                'action' => 'exam.updated',
                'target_label' => "Exam Change #{$i}",
                'created_at' => now()->subDays(1),
            ]);
        }
        AuditLog::query()->create([
            'actor_id' => $admin->id,
            'action' => 'system.ai_tested',
            'target_label' => 'AI Health Check',
            'created_at' => now(),
        ]);

        // Non-admin denied
        $this->actingAs($students->first())
            ->get(route('admin.section', ['tab' => 'system']))
            ->assertForbidden();

        // Users pagination (page 2)
        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'users', 'users_page' => 2]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Index')
                ->where('initialTab', 'users')
                ->where('usersPage.current_page', 2)
                ->where('usersPage.per_page', 12)
                ->has('pendingTeachers', 1)
            );

        // Users special filters
        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'users', 'user_role' => 'pending_teachers']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('usersPage.total', 1)
                ->where('usersPage.data.0.id', $pendingTeacher->id)
            );

        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'users', 'user_role' => 'unverified']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('usersPage.data.0.id', $unverifiedStudent->id)
            );

        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'users', 'user_role' => 'suspended']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('usersPage.total', 1)
                ->where('usersPage.data.0.id', $suspendedStudent->id)
            );

        // Users server-side sorting (role, activity, status, name)
        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'users', 'user_sort' => 'role', 'user_dir' => 'asc']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.user_sort', 'role')
                ->where('filters.user_dir', 'asc')
                ->where('usersPage.data.0.role', 'admin')
            );

        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'users', 'user_sort' => 'activity', 'user_dir' => 'desc']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.user_sort', 'activity')
                ->where('filters.user_dir', 'desc')
                ->where('usersPage.data.0.id', $instructor->id)
            );

        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'users', 'user_sort' => 'status', 'user_dir' => 'asc']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('usersPage.data.0.id', $suspendedStudent->id)
            );

        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'users', 'user_sort' => 'name', 'user_dir' => 'asc']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.user_sort', 'name')
                ->where('filters.user_dir', 'asc')
            );

        // Exams pagination & topic/status filter
        $this->actingAs($admin)
            ->get(route('admin.section', [
                'tab' => 'exams',
                'exam_status' => 'draft',
                'exam_topic_id' => $topicBeta->id,
            ]))
            ->assertInertia(fn (Assert $page) => $page
                ->where('examsPage.total', 4)
                ->where('examsPage.per_page', 12)
            );

        // Attempts pagination (> 15 rows -> page 2 has 3 rows) & outcome/date filter
        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'attempts', 'attempts_page' => 2]))
            ->assertInertia(fn (Assert $page) => $page
                ->where('attemptsPage.current_page', 2)
                ->where('attemptsPage.per_page', 15)
                ->where('attemptsPage.total', 18)
                ->has('attemptsPage.data', 3)
            );

        $this->actingAs($admin)
            ->get(route('admin.section', [
                'tab' => 'attempts',
                'attempt_passed' => 'passed',
                'attempt_from' => now()->subDays(5)->format('Y-m-d'),
                'attempt_to' => now()->format('Y-m-d'),
            ]))
            ->assertInertia(fn (Assert $page) => $page
                ->where('attemptsPage.total', 12)
            );

        // Audit pagination & system category filter
        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'audit', 'audit_cat' => 'system']))
            ->assertInertia(fn (Assert $page) => $page
                ->where('auditLogsPage.total', 1)
                ->where('auditLogsPage.data.0.action', 'system.ai_tested')
            );
    }

    public function test_admin_csv_exports_include_utf8_bom_apply_filters_and_sanitize_formulas(): void
    {
        $admin = User::factory()->admin()->create();
        $student = User::factory()->student()->create([
            'name' => '=CMD|calc',
            'email' => 'formula-student@exams.test',
        ]);
        $topic = Topic::factory()->create(['name' => 'Cybersecurity']);
        $exam = Exam::factory()->create([
            'topic_id' => $topic->id,
            'creator_id' => $admin->id,
            'title' => '+SUM(1,2) Security Exam',
        ]);
        ExamAttempt::factory()->create([
            'user_id' => $student->id,
            'exam_id' => $exam->id,
            'status' => 'completed',
            'passed' => true,
            'final_score' => 92,
            'current_theta' => 1.4,
            'started_at' => now()->subHour(),
            'completed_at' => now(),
        ]);

        // Non-admin blocked
        $this->actingAs($student)->get(route('admin.export.users'))->assertForbidden();
        $this->actingAs($student)->get(route('admin.export.attempts'))->assertForbidden();
        $this->actingAs($student)->get(route('admin.export.audit'))->assertForbidden();

        // Users export
        $usersResponse = $this->actingAs($admin)->get(route('admin.export.users', [
            'user_q' => 'formula-student',
        ]));
        $usersResponse->assertOk();
        $this->assertStringContainsString('text/csv', (string) $usersResponse->headers->get('Content-Type'));
        $usersCsv = $usersResponse->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $usersCsv);
        $this->assertStringContainsString("'=CMD|calc", $usersCsv);
        $this->assertStringNotContainsString($admin->email, $usersCsv);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.exported_csv']);

        // Attempts export
        $attemptsResponse = $this->actingAs($admin)->get(route('admin.export.attempts', [
            'attempt_passed' => 'passed',
        ]));
        $attemptsResponse->assertOk();
        $attemptsCsv = $attemptsResponse->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $attemptsCsv);
        $this->assertStringContainsString("'+SUM(1,2) Security Exam", $attemptsCsv);
        $this->assertStringContainsString("'=CMD|calc", $attemptsCsv);
        $this->assertDatabaseHas('audit_logs', ['action' => 'attempt.exported_csv']);

        // Audit log export
        $auditResponse = $this->actingAs($admin)->get(route('admin.export.audit', [
            'audit_cat' => 'attempt',
        ]));
        $auditResponse->assertOk();
        $auditCsv = $auditResponse->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $auditCsv);
        $this->assertStringContainsString('attempt.exported_csv', $auditCsv);
        $this->assertStringNotContainsString('user.exported_csv', $auditCsv);
    }

    public function test_admin_overview_analytics_and_default_exam_proctoring_settings_propagate_to_studio(): void
    {
        $admin = User::factory()->admin()->create();
        $instructor = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create(['name' => 'Statistics', 'color' => '#4f46e5']);
        $exam = Exam::factory()->create([
            'topic_id' => $topic->id,
            'creator_id' => $instructor->id,
        ]);

        ExamAttempt::factory()->create([
            'user_id' => $student->id,
            'exam_id' => $exam->id,
            'status' => 'completed',
            'passed' => true,
            'final_score' => 90,
            'current_theta' => 1.6,
            'started_at' => now()->subDays(1),
            'completed_at' => now()->subDays(1),
        ]);

        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'overview']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('analytics.dailyTrend', 14)
                ->has('analytics.topicPerformance', 1)
                ->where('analytics.topicPerformance.0.name', 'Statistics')
                ->where('analytics.topicPerformance.0.pass_rate', 100)
                ->has('analytics.thetaDistribution', 5)
            );

        // Update exam & proctoring defaults in admin settings
        $this->actingAs($admin)
            ->put(route('admin.settings.update'), [
                'site_name_en' => 'Adaptive Exams',
                'site_name_ar' => 'منصة الاختبارات التكيفية',
                'tagline_en' => 'Precision CAT Platform',
                'tagline_ar' => 'منصة اختبارات تكيفية دقيقة',
                'default_locale' => 'en',
                'default_theme' => 'dark',
                'allow_registration' => true,
                'allow_teacher_registration' => true,
                'require_teacher_approval' => false,
                'default_proctoring_enabled' => true,
                'default_require_fullscreen' => true,
                'default_max_violations' => 6,
                'default_time_limit_minutes' => 45,
                'default_adaptive_mode' => 'irt_2pl',
                'maintenance_mode' => false,
            ])
            ->assertRedirect();

        $settings = SiteSetting::current();
        $this->assertTrue($settings->default_proctoring_enabled);
        $this->assertTrue($settings->default_require_fullscreen);
        $this->assertSame(6, $settings->default_max_violations);
        $this->assertSame(45, $settings->default_time_limit_minutes);
        $this->assertSame('irt_2pl', $settings->default_adaptive_mode);

        // Teacher ExamCreate receives those updated defaults via HandleInertiaRequests shared props
        $this->actingAs($instructor)
            ->get(route('teacher.exams.create'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/ExamCreate')
                ->where('siteSettings.default_proctoring_enabled', true)
                ->where('siteSettings.default_require_fullscreen', true)
                ->where('siteSettings.default_max_violations', 6)
                ->where('siteSettings.default_time_limit_minutes', 45)
                ->where('siteSettings.default_adaptive_mode', 'irt_2pl')
            );
    }

    public function test_admin_system_health_ai_diagnostic_and_failed_jobs_management(): void
    {
        config(['services.gemini.key' => '']);

        $admin = User::factory()->admin()->create();
        $student = User::factory()->student()->create();

        // Non-admin blocked
        $this->actingAs($student)->post(route('admin.system.test-ai'))->assertForbidden();
        $this->actingAs($student)->post(route('admin.system.failed-jobs.retry-all'))->assertForbidden();
        $this->actingAs($student)->delete(route('admin.system.failed-jobs.flush'))->assertForbidden();

        // Insert 2 failed jobs using valid serialized job payloads
        $uuid1 = (string) Str::uuid();
        $uuid2 = (string) Str::uuid();
        foreach ([$uuid1, $uuid2] as $uuid) {
            DB::table('failed_jobs')->insert([
                'uuid' => $uuid,
                'connection' => 'database',
                'queue' => 'default',
                'payload' => json_encode([
                    'uuid' => $uuid,
                    'displayName' => 'stdClass',
                    'job' => 'Illuminate\\Queue\\CallQueuedHandler@call',
                    'maxTries' => null,
                    'maxExceptions' => null,
                    'failOnTimeout' => false,
                    'backoff' => null,
                    'timeout' => null,
                    'data' => [
                        'commandName' => 'stdClass',
                        'command' => serialize(new \stdClass),
                    ],
                ], JSON_THROW_ON_ERROR),
                'exception' => "RuntimeException: Simulated failure for {$uuid}\n#0 trace",
                'failed_at' => now(),
            ]);
        }

        // System tab renders health diagnostics and failed jobs
        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'system']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Index')
                ->where('initialTab', 'system')
                ->where('systemHealth.ai.active_provider', 'local_synthesizer')
                ->where('systemHealth.queue.failed_jobs_count', 2)
                ->has('systemHealth.queue.failed_jobs', 2)
            );

        // AI diagnostic button logs audit event
        $this->actingAs($admin)
            ->post(route('admin.system.test-ai'))
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'system.ai_tested',
        ]);

        // Retry single failed job
        $this->actingAs($admin)
            ->post(route('admin.system.failed-jobs.retry', ['uuid' => $uuid1]))
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseMissing('failed_jobs', ['uuid' => $uuid1]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'system.job_retried']);

        // Forget remaining single job
        $this->actingAs($admin)
            ->delete(route('admin.system.failed-jobs.forget', ['uuid' => $uuid2]))
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseMissing('failed_jobs', ['uuid' => $uuid2]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'system.job_forgotten']);

        // Insert another failed job to verify retry-all & flush
        $uuid3 = (string) Str::uuid();
        DB::table('failed_jobs')->insert([
            'uuid' => $uuid3,
            'connection' => 'database',
            'queue' => 'default',
            'payload' => json_encode([
                'uuid' => $uuid3,
                'displayName' => 'stdClass',
                'job' => 'Illuminate\\Queue\\CallQueuedHandler@call',
                'data' => [
                    'commandName' => 'stdClass',
                    'command' => serialize(new \stdClass),
                ],
            ], JSON_THROW_ON_ERROR),
            'exception' => 'RuntimeException: Temporary failure',
            'failed_at' => now(),
        ]);

        $this->actingAs($admin)
            ->post(route('admin.system.failed-jobs.retry-all'))
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame(0, DB::table('failed_jobs')->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'system.jobs_retried_all']);

        // Flush failed jobs
        $uuid4 = (string) Str::uuid();
        DB::table('failed_jobs')->insert([
            'uuid' => $uuid4,
            'connection' => 'database',
            'queue' => 'default',
            'payload' => json_encode(['uuid' => $uuid4]),
            'exception' => 'RuntimeException: Flush test',
            'failed_at' => now(),
        ]);

        $this->actingAs($admin)
            ->delete(route('admin.system.failed-jobs.flush'))
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame(0, DB::table('failed_jobs')->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'system.jobs_flushed']);
    }
}
