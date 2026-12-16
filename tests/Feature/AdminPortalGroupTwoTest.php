<?php

namespace Tests\Feature;

use App\Models\Exam;
use App\Models\Group;
use App\Models\SiteSetting;
use App\Models\Topic;
use App\Models\User;
use App\Notifications\VerifyEmailNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminPortalGroupTwoTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_verify_resend_and_force_logout_users_and_suspension_revokes_active_session(): void
    {
        Notification::fake();

        $admin = User::factory()->admin()->create();
        $student = User::factory()->student()->unverified()->create([
            'remember_token' => 'initial-token-123',
        ]);

        // Non-admin access blocked
        $this->actingAs($student)
            ->post(route('admin.users.verify-email', $student))
            ->assertForbidden();
        $this->actingAs($student)
            ->post(route('admin.users.resend-verification', $student))
            ->assertForbidden();
        $this->actingAs($student)
            ->post(route('admin.users.force-logout', $student))
            ->assertForbidden();

        // Resend verification
        $this->actingAs($admin)
            ->post(route('admin.users.resend-verification', $student))
            ->assertRedirect()
            ->assertSessionHas('success');

        Notification::assertSentTo($student, VerifyEmailNotification::class);

        // Manual verify email
        $this->actingAs($admin)
            ->post(route('admin.users.verify-email', $student))
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertTrue($student->fresh()->hasVerifiedEmail());
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'user.email_verified',
            'target_id' => $student->id,
        ]);

        // Force logout rotates remember_token and records audit
        $this->actingAs($admin)
            ->post(route('admin.users.force-logout', $student))
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertNotSame('initial-token-123', $student->fresh()->remember_token);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'user.forced_logout',
            'target_id' => $student->id,
        ]);

        // Cannot force-logout own admin session
        $this->actingAs($admin)
            ->post(route('admin.users.force-logout', $admin))
            ->assertSessionHas('error');

        // Suspending an authenticated user causes EnsureActiveAccount middleware to log them out on next request
        $student->update(['is_active' => false]);

        $this->actingAs($student)
            ->get(route('home'))
            ->assertRedirect(route('login'))
            ->assertSessionHas('error');

        $this->assertGuest();
    }

    public function test_admin_can_perform_bulk_actions_on_users(): void
    {
        $admin = User::factory()->admin()->create();
        $teacher = User::factory()->instructor()->create();
        $studentA = User::factory()->student()->unverified()->create();
        $studentB = User::factory()->student()->unverified()->create();
        $group = Group::factory()->for($teacher, 'teacher')->create();

        $this->actingAs($teacher)
            ->post(route('admin.users.bulk'), [
                'action' => 'activate',
                'user_ids' => [$studentA->id],
            ])
            ->assertForbidden();

        // Bulk verify email
        $this->actingAs($admin)
            ->post(route('admin.users.bulk'), [
                'action' => 'verify_email',
                'user_ids' => [$studentA->id, $studentB->id],
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertTrue($studentA->fresh()->hasVerifiedEmail());
        $this->assertTrue($studentB->fresh()->hasVerifiedEmail());

        // Bulk assign group
        $this->actingAs($admin)
            ->post(route('admin.users.bulk'), [
                'action' => 'assign_group',
                'user_ids' => [$studentA->id, $studentB->id],
                'group_id' => $group->id,
            ])
            ->assertRedirect();

        $this->assertTrue($group->members()->where('users.id', $studentA->id)->exists());
        $this->assertTrue($group->members()->where('users.id', $studentB->id)->exists());

        // Bulk suspend (even if admin ID is included, admin stays active)
        $this->actingAs($admin)
            ->post(route('admin.users.bulk'), [
                'action' => 'suspend',
                'user_ids' => [$admin->id, $studentA->id, $studentB->id],
            ])
            ->assertRedirect();

        $this->assertTrue($admin->fresh()->is_active);
        $this->assertFalse($studentA->fresh()->is_active);
        $this->assertFalse($studentB->fresh()->is_active);

        // Bulk reactivate
        $this->actingAs($admin)
            ->post(route('admin.users.bulk'), [
                'action' => 'activate',
                'user_ids' => [$studentA->id],
            ])
            ->assertRedirect();

        $this->assertTrue($studentA->fresh()->is_active);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'user.bulk_action',
        ]);
    }

    public function test_teacher_approval_queue_blocks_pending_applicants_until_admin_approves(): void
    {
        Notification::fake();

        $admin = User::factory()->admin()->create();
        $settings = SiteSetting::current();
        $settings->update([
            'allow_registration' => true,
            'allow_teacher_registration' => true,
            'require_teacher_approval' => true,
        ]);

        // Applicant registers as teacher while require_teacher_approval is enabled
        $this->post(route('register.store'), [
            'name' => 'Dr. Nadia Kamal',
            'email' => 'nadia.pending@exams.test',
            'role' => 'instructor',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])->assertRedirect(route('verification.notice'));

        $applicant = User::where('email', 'nadia.pending@exams.test')->firstOrFail();
        $this->assertSame('student', $applicant->role);
        $this->assertSame('pending', $applicant->teacher_approval_status);
        $this->assertFalse($applicant->isInstructor());

        // Pending applicant cannot open Teacher Studio yet
        $this->actingAs($applicant)->get(route('teacher.index'))->assertForbidden();

        // Admin received notification
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $admin->id,
            'type' => 'teacher_approval_requested',
        ]);

        // Admin sees pending count in Admin Panel
        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'users']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('kpis.pending_teachers_count', 1)
            );

        // Admin declines first
        $this->actingAs($admin)
            ->post(route('admin.users.reject-teacher', $applicant), [
                'reason' => 'Missing institutional ID',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $applicant->refresh();
        $this->assertSame('rejected', $applicant->teacher_approval_status);
        $this->assertSame('Missing institutional ID', $applicant->teacher_rejection_reason);
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $applicant->id,
            'type' => 'teacher_rejected',
        ]);

        // Admin approves later
        $this->actingAs($admin)
            ->post(route('admin.users.approve-teacher', $applicant))
            ->assertRedirect()
            ->assertSessionHas('success');

        $applicant->refresh();
        $this->assertSame('instructor', $applicant->role);
        $this->assertSame('approved', $applicant->teacher_approval_status);
        $this->assertTrue($applicant->isInstructor());

        $this->actingAs($applicant)->get(route('teacher.index'))->assertOk();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $applicant->id,
            'type' => 'teacher_approved',
        ]);
    }

    public function test_admin_can_transfer_exam_and_group_ownership_to_another_instructor(): void
    {
        $admin = User::factory()->admin()->create();
        $teacherA = User::factory()->instructor()->create();
        $teacherB = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacherA, 'creator')->for($topic)->create([
            'title' => 'Quantum Computing Exam',
        ]);
        $group = Group::factory()->for($teacherA, 'teacher')->create([
            'name' => 'Physics Cohort',
        ]);

        // Non-admin forbidden
        $this->actingAs($teacherA)
            ->patch(route('admin.exams.transfer-owner', $exam), ['new_owner_id' => $teacherB->id])
            ->assertForbidden();
        $this->actingAs($teacherA)
            ->patch(route('admin.groups.transfer-owner', $group), ['new_owner_id' => $teacherB->id])
            ->assertForbidden();

        // Cannot transfer ownership to a student
        $this->actingAs($admin)
            ->patch(route('admin.exams.transfer-owner', $exam), ['new_owner_id' => $student->id])
            ->assertSessionHasErrors('new_owner_id');

        // Transfer exam ownership
        $this->actingAs($admin)
            ->patch(route('admin.exams.transfer-owner', $exam), ['new_owner_id' => $teacherB->id])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame($teacherB->id, $exam->fresh()->creator_id);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'exam.ownership_transferred',
            'target_id' => $exam->id,
        ]);
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $teacherB->id,
            'type' => 'exam_ownership_transferred',
        ]);

        // Teacher B can now manage exam in Studio; Teacher A cannot
        $this->actingAs($teacherB)->get(route('studio.exams.show', $exam))->assertOk();
        $this->actingAs($teacherA)->get(route('studio.exams.show', $exam))->assertForbidden();

        // Transfer group ownership
        $this->actingAs($admin)
            ->patch(route('admin.groups.transfer-owner', $group), ['new_owner_id' => $teacherB->id])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame($teacherB->id, $group->fresh()->teacher_id);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'group.ownership_transferred',
            'target_id' => $group->id,
        ]);
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $teacherB->id,
            'type' => 'group_ownership_transferred',
        ]);
    }

    public function test_login_as_impersonation_endpoints_are_removed(): void
    {
        $admin = User::factory()->admin()->create();
        $student = User::factory()->student()->create();

        $this->actingAs($admin)
            ->post("/admin/users/{$student->id}/impersonate")
            ->assertNotFound();

        $this->actingAs($admin)
            ->post('/impersonation/leave')
            ->assertNotFound();
    }
}
