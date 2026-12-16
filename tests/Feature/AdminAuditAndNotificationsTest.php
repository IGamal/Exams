<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Exam;
use App\Models\ExamAssignment;
use App\Models\ExamAttempt;
use App\Models\Group;
use App\Models\Topic;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminAuditAndNotificationsTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_and_studio_sensitive_actions_record_audit_logs_visible_on_admin_panel(): void
    {
        $admin = User::factory()->admin()->create();
        $instructor = User::factory()->instructor()->create();
        $targetUser = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($instructor, 'creator')->for($topic)->create([
            'title' => 'Audited Physics CAT',
            'status' => 'draft',
        ]);

        // Admin role promotion + exam delete
        $this->actingAs($admin)
            ->put(route('admin.users.update', $targetUser), [
                'name' => $targetUser->name,
                'email' => $targetUser->email,
                'role' => 'instructor',
                'is_active' => true,
            ])
            ->assertRedirect();

        // Teacher extends live attempt
        $liveAttempt = ExamAttempt::factory()->inProgress()->create([
            'exam_id' => $exam->id,
            'user_id' => $targetUser->id,
            'expires_at' => now()->addMinutes(10),
        ]);

        $this->actingAs($instructor)
            ->post(route('studio.attempts.extend', $liveAttempt), ['minutes' => 15])
            ->assertRedirect();

        $this->actingAs($admin)
            ->delete(route('admin.exams.destroy', $exam))
            ->assertRedirect();

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'user.role_changed',
            'target_id' => $targetUser->id,
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $instructor->id,
            'action' => 'attempt.extended',
            'target_id' => $liveAttempt->id,
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'exam.deleted',
            'target_label' => 'Audited Physics CAT',
        ]);

        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'audit']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Index')
                ->where('initialTab', 'audit')
                ->has('auditLogs', 3)
            );

        // Factory state check
        $factoryAudit = AuditLog::factory()->create();
        $this->assertNotNull($factoryAudit->action);
    }

    public function test_student_receives_bilingual_in_app_notifications_and_can_mark_them_read(): void
    {
        Mail::fake();

        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $otherStudent = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'status' => 'published',
        ]);
        $group = Group::factory()->for($teacher, 'teacher')->create();
        $group->members()->attach($student->id, ['joined_at' => now()]);

        // 1. Assigning exam creates notification
        $this->actingAs($teacher)
            ->post(route('studio.groups.assignments.store', $group), [
                'exam_id' => $exam->id,
                'due_at' => now()->addDays(2)->toDateString(),
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $student->id,
            'type' => 'exam_assigned',
        ]);

        // 2. Saving instructor feedback creates notification
        $attempt = ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
        ]);

        $this->actingAs($teacher)
            ->patch(route('studio.attempts.feedback', $attempt), [
                'instructor_feedback' => 'Great improvement on recursion problems.',
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $student->id,
            'type' => 'instructor_feedback',
        ]);

        // 3. Approaching due-soon assignment triggers automatic deadline reminder on Dashboard
        $dueSoonExam = Exam::factory()->for($teacher, 'creator')->for($topic)->create(['status' => 'published']);
        $assignment = ExamAssignment::factory()->for($group)->for($dueSoonExam)->create([
            'assigned_by' => $teacher->id,
            'due_at' => now()->addHours(12),
        ]);

        $this->actingAs($student)
            ->get(route('home'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('notifications.unread_count', 3)
                ->has('notifications.items', 3)
            );

        $notification = UserNotification::where('user_id', $student->id)->firstOrFail();

        // Another user cannot mark someone else's notification read
        $this->actingAs($otherStudent)
            ->post(route('notifications.read', $notification))
            ->assertForbidden();

        // Owner marks one read, then marks all read
        $this->actingAs($student)
            ->postJson(route('notifications.read', $notification))
            ->assertOk()
            ->assertJson(['ok' => true, 'unread_count' => 2]);

        $this->actingAs($student)
            ->postJson(route('notifications.read-all'))
            ->assertOk()
            ->assertJson(['ok' => true, 'unread_count' => 0]);

        $factoryRead = UserNotification::factory()->read()->create(['user_id' => $student->id]);
        $this->assertTrue($factoryRead->isRead());
        $this->assertNotNull($assignment->id);
    }
}
