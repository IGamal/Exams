<?php

namespace Tests\Feature;

use App\Models\AttemptViolation;
use App\Models\Certificate;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Group;
use App\Models\Question;
use App\Models\QuestionReport;
use App\Models\Topic;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminPortalGroupOneTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_list_revoke_and_restore_certificates_and_non_admins_are_forbidden(): void
    {
        $admin = User::factory()->admin()->create();
        $instructor = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();
        $exam = Exam::factory()->for($instructor, 'creator')->for($topic)->create();
        $attempt = ExamAttempt::factory()->for($exam)->for($student, 'user')->create([
            'passed' => true,
            'status' => 'completed',
        ]);

        $certificate = Certificate::factory()->create([
            'attempt_id' => $attempt->id,
            'user_id' => $student->id,
            'exam_id' => $exam->id,
            'recipient_name' => $student->name,
            'exam_title' => $exam->title,
        ]);

        $this->actingAs($student)
            ->patch(route('admin.certificates.revoke', $certificate))
            ->assertForbidden();

        $this->actingAs($instructor)
            ->patch(route('admin.certificates.restore', $certificate))
            ->assertForbidden();

        $this->actingAs($admin)
            ->get(route('admin.index', ['tab' => 'certificates']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Index')
                ->where('initialTab', 'certificates')
                ->has('certificates', 1)
                ->where('kpis.certificates_count', 1)
                ->where('kpis.revoked_certificates_count', 0)
            );

        $this->actingAs($admin)
            ->patch(route('admin.certificates.revoke', $certificate), [
                'reason' => 'Confirmed proctoring breach after audit',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $certificate->refresh();
        $this->assertTrue($certificate->isRevoked());

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'certificate.revoked',
            'target_id' => $certificate->id,
        ]);

        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $student->id,
            'type' => 'certificate_revoked',
        ]);

        $this->get(route('certificates.show', $certificate->certificate_code))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('certificate.is_valid', false)
            );

        $this->actingAs($admin)
            ->patch(route('admin.certificates.restore', $certificate))
            ->assertRedirect()
            ->assertSessionHas('success');

        $certificate->refresh();
        $this->assertFalse($certificate->isRevoked());

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'certificate.restored',
            'target_id' => $certificate->id,
        ]);

        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $student->id,
            'type' => 'certificate_restored',
        ]);

        $this->get(route('certificates.show', $certificate->certificate_code))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('certificate.is_valid', true)
            );
    }

    public function test_admin_can_broadcast_targeted_bilingual_notifications(): void
    {
        $admin = User::factory()->admin()->create();
        $teacher = User::factory()->instructor()->create();
        $activeStudent = User::factory()->student()->create();
        $suspendedStudent = User::factory()->student()->suspended()->create();

        $group = Group::factory()->for($teacher, 'teacher')->create();
        $group->members()->attach($activeStudent->id, ['joined_at' => now()]);

        $this->actingAs($teacher)
            ->post(route('admin.notifications.broadcast'), [])
            ->assertForbidden();

        // Reject unsafe javascript: URLs
        $this->actingAs($admin)
            ->post(route('admin.notifications.broadcast'), [
                'audience' => 'students',
                'title_en' => 'Unsafe Link Test',
                'title_ar' => 'اختبار رابط غير آمن',
                'body_en' => 'Should fail validation.',
                'body_ar' => 'يجب أن يفشل التحقق.',
                'action_url' => 'javascript:alert(1)',
            ])
            ->assertSessionHasErrors('action_url');

        // Broadcast to active students only
        $this->actingAs($admin)
            ->post(route('admin.notifications.broadcast'), [
                'audience' => 'students',
                'title_en' => 'Exam Window Reminder',
                'title_ar' => 'تذكير بموعد الاختبار',
                'body_en' => 'Please finish your scheduled assessment before Friday.',
                'body_ar' => 'يرجى إكمال الاختبار المجدول قبل يوم الجمعة.',
                'action_url' => '/',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $activeStudent->id,
            'type' => 'admin_broadcast',
            'title_en' => 'Exam Window Reminder',
            'title_ar' => 'تذكير بموعد الاختبار',
            'action_url' => '/',
        ]);

        $this->assertDatabaseMissing('user_notifications', [
            'user_id' => $suspendedStudent->id,
            'type' => 'admin_broadcast',
        ]);

        $this->assertDatabaseMissing('user_notifications', [
            'user_id' => $teacher->id,
            'type' => 'admin_broadcast',
        ]);

        // Broadcast to instructors only
        $this->actingAs($admin)
            ->post(route('admin.notifications.broadcast'), [
                'audience' => 'instructors',
                'title_en' => 'Calibration Guidelines',
                'title_ar' => 'إرشادات المعايرة',
                'body_en' => 'Review item parameters before publishing.',
                'body_ar' => 'راجع معاملات الأسئلة قبل النشر.',
                'action_url' => '/teacher',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $teacher->id,
            'type' => 'admin_broadcast',
            'title_en' => 'Calibration Guidelines',
        ]);

        // Broadcast to a specific group
        $this->actingAs($admin)
            ->post(route('admin.notifications.broadcast'), [
                'audience' => 'group',
                'group_id' => $group->id,
                'title_en' => 'Group Notice',
                'title_ar' => 'تنويه للمجموعة',
                'body_en' => 'Cohort review session tomorrow.',
                'body_ar' => 'جلسة مراجعة للمجموعة غداً.',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame(
            2,
            UserNotification::query()
                ->where('user_id', $activeStudent->id)
                ->where('type', 'admin_broadcast')
                ->count()
        );

        // Broadcast to a specific user
        $this->actingAs($admin)
            ->post(route('admin.notifications.broadcast'), [
                'audience' => 'user',
                'target_user_id' => $activeStudent->id,
                'title_en' => 'Direct Support Update',
                'title_ar' => 'تحديث مباشر من الدعم',
                'body_en' => 'Your session has been unlocked.',
                'body_ar' => 'تم فتح قفل جلستك بنجاح.',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'notification.broadcast',
            'target_label' => 'Direct Support Update',
        ]);

        $this->actingAs($admin)
            ->get(route('admin.index', ['tab' => 'notifications']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Index')
                ->where('initialTab', 'notifications')
                ->has('recentBroadcasts', 4)
            );
    }

    public function test_admin_moderation_center_manages_reports_violations_and_live_sessions(): void
    {
        $admin = User::factory()->admin()->create();
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'status' => 'published',
            'proctoring_enabled' => true,
            'max_violations' => 3,
        ]);
        $question = Question::factory()->for($exam)->for($topic)->create();

        $liveAttempt = ExamAttempt::factory()->inProgress()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'active_session_token' => 'locked-session-token-123',
            'violations_count' => 1,
            'last_heartbeat_at' => now(),
            'expires_at' => now()->addMinutes(10),
        ]);

        AttemptViolation::factory()->create([
            'attempt_id' => $liveAttempt->id,
            'type' => 'tab_switch',
            'details' => 'Switched browser tab',
        ]);

        $report = QuestionReport::factory()->create([
            'question_id' => $question->id,
            'exam_id' => $exam->id,
            'attempt_id' => $liveAttempt->id,
            'user_id' => $student->id,
            'status' => 'open',
        ]);

        // Non-admins are forbidden from admin moderation endpoints
        $this->actingAs($teacher)
            ->patch(route('admin.reports.resolve', $report), ['status' => 'resolved'])
            ->assertForbidden();
        $this->actingAs($student)
            ->post(route('admin.attempts.extend', $liveAttempt), ['minutes' => 10])
            ->assertForbidden();
        $this->actingAs($student)
            ->post(route('admin.attempts.unlock', $liveAttempt))
            ->assertForbidden();
        $this->actingAs($student)
            ->post(route('admin.attempts.terminate', $liveAttempt))
            ->assertForbidden();

        // Admin views moderation tab props
        $this->actingAs($admin)
            ->get(route('admin.index', ['tab' => 'moderation']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Index')
                ->where('initialTab', 'moderation')
                ->has('questionReports', 1)
                ->has('liveSessions', 1)
                ->has('recentViolations', 1)
                ->where('kpis.open_reports_count', 1)
            );

        // Resolve and reopen report
        $this->actingAs($admin)
            ->patch(route('admin.reports.resolve', $report), [
                'status' => 'resolved',
                'resolution_note' => 'Fixed typo in stem.',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $report->refresh();
        $this->assertSame('resolved', $report->status);
        $this->assertSame($admin->id, $report->resolved_by);

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'report.updated',
            'target_id' => $report->id,
        ]);

        $this->actingAs($admin)
            ->patch(route('admin.reports.resolve', $report), [
                'status' => 'open',
            ])
            ->assertRedirect();

        $this->assertSame('open', $report->fresh()->status);
        $this->assertNull($report->fresh()->resolved_by);

        // Extend live session time
        $previousExpiry = $liveAttempt->expires_at->copy();
        $this->actingAs($admin)
            ->post(route('admin.attempts.extend', $liveAttempt), ['minutes' => 15])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertTrue($liveAttempt->fresh()->expires_at->greaterThan($previousExpiry->addMinutes(14)));

        // Unlock device session lock
        $this->actingAs($admin)
            ->post(route('admin.attempts.unlock', $liveAttempt))
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertNull($liveAttempt->fresh()->active_session_token);

        // Terminate live session
        $this->actingAs($admin)
            ->post(route('admin.attempts.terminate', $liveAttempt))
            ->assertRedirect()
            ->assertSessionHas('success');

        $liveAttempt->refresh();
        $this->assertSame('completed', $liveAttempt->status);
        $this->assertSame('admin_terminated', $liveAttempt->termination_reason);

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'attempt.extended',
            'target_id' => $liveAttempt->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'attempt.session_unlocked',
            'target_id' => $liveAttempt->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'attempt.terminated',
            'target_id' => $liveAttempt->id,
        ]);
    }
}
