<?php

namespace Tests\Feature;

use App\Mail\GroupExamAssignedMail;
use App\Models\Exam;
use App\Models\Group;
use App\Models\GroupMembership;
use App\Models\Question;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminGroupsTest extends TestCase
{
    use RefreshDatabase;

    public function test_teachers_and_admins_can_access_teacher_groups_page_while_students_are_forbidden(): void
    {
        $student = User::factory()->student()->create();
        $teacher = User::factory()->instructor()->create();
        $admin = User::factory()->admin()->create();

        $this->actingAs($student)->get(route('teacher.groups.index'))->assertForbidden();
        $this->actingAs($student)->post(route('studio.groups.store'), [
            'name' => 'Unauthorized',
            'color' => '#4f46e5',
        ])->assertForbidden();

        $this->actingAs($teacher)
            ->get(route('teacher.groups.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/Groups')
                ->has('groups')
                ->has('teachers')
                ->has('sidebarCounts')
            );

        $this->actingAs($admin)
            ->get(route('teacher.groups.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Studio/Groups'));
    }

    public function test_teacher_can_crud_own_groups_add_or_remove_students_and_cannot_modify_other_teachers_groups(): void
    {
        $teacherA = User::factory()->instructor()->create();
        $teacherB = User::factory()->instructor()->create();
        $studentA = User::factory()->student()->create();
        $studentB = User::factory()->student()->create();

        // Create group
        $this->actingAs($teacherA)->post(route('studio.groups.store'), [
            'name' => 'CS Year 1',
            'code' => 'cs-y1',
            'description' => 'First year computer science batch.',
            'color' => '#4f46e5',
            'is_active' => true,
        ])->assertRedirect();

        $group = Group::where('code', 'CS-Y1')->firstOrFail();
        $this->assertSame('CS Year 1', $group->name);
        $this->assertSame($teacherA->id, $group->teacher_id);

        // Teacher can open Group Details page, while other teachers and students are forbidden
        $this->actingAs($teacherA)
            ->get(route('teacher.groups.show', $group))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/GroupDetail')
                ->where('group.id', $group->id)
                ->has('exams')
                ->has('students')
                ->has('teachers')
                ->has('sidebarCounts')
            );

        $this->actingAs($teacherB)->get(route('teacher.groups.show', $group))->assertForbidden();
        $this->actingAs($studentA)->get(route('teacher.groups.show', $group))->assertForbidden();

        // Update group
        $this->actingAs($teacherA)->put(route('studio.groups.update', $group), [
            'name' => 'CS Year 1 Honors',
            'code' => 'CS-Y1H',
            'description' => 'Updated batch description.',
            'color' => '#059669',
            'is_active' => true,
        ])->assertRedirect();

        $group->refresh();
        $this->assertSame('CS Year 1 Honors', $group->name);
        $this->assertSame('CS-Y1H', $group->code);

        // Add students by user_id and by email
        $this->actingAs($teacherA)->post(route('studio.groups.members.store', $group), [
            'user_id' => $studentA->id,
        ])->assertRedirect();
        $this->actingAs($teacherA)->post(route('studio.groups.members.store', $group), [
            'email' => $studentB->email,
        ])->assertRedirect();

        $this->assertDatabaseHas('group_memberships', [
            'group_id' => $group->id,
            'user_id' => $studentA->id,
        ]);
        $this->assertDatabaseHas('group_memberships', [
            'group_id' => $group->id,
            'user_id' => $studentB->id,
        ]);

        // Teacher B cannot update, add member, or delete Teacher A's group
        $this->actingAs($teacherB)->put(route('studio.groups.update', $group), [
            'name' => 'Hijacked',
            'color' => '#000000',
        ])->assertForbidden();
        $this->actingAs($teacherB)->post(route('studio.groups.members.store', $group), [
            'user_id' => $studentA->id,
        ])->assertForbidden();
        $this->actingAs($teacherB)->delete(route('studio.groups.destroy', $group))->assertForbidden();

        // Remove student
        $this->actingAs($teacherA)->delete(route('studio.groups.members.destroy', [$group, $studentA]))->assertRedirect();
        $this->assertDatabaseMissing('group_memberships', [
            'group_id' => $group->id,
            'user_id' => $studentA->id,
        ]);

        // Delete group (soft-delete)
        $this->actingAs($teacherA)->delete(route('studio.groups.destroy', $group))->assertRedirect();
        $this->assertSoftDeleted('groups', ['id' => $group->id]);
    }

    public function test_admin_can_assign_groups_when_creating_and_updating_users(): void
    {
        $admin = User::factory()->admin()->create();
        $groupOne = Group::factory()->create();
        $groupTwo = Group::factory()->create();

        // Create student assigned to groupOne
        $this->actingAs($admin)->post(route('admin.users.store'), [
            'name' => 'Grouped Student',
            'email' => 'grouped.student@exams.test',
            'password' => 'password123',
            'role' => 'student',
            'is_active' => true,
            'group_ids' => [$groupOne->id],
        ])->assertRedirect();

        $student = User::where('email', 'grouped.student@exams.test')->firstOrFail();
        $this->assertDatabaseHas('group_memberships', [
            'group_id' => $groupOne->id,
            'user_id' => $student->id,
        ]);

        // Create teacher assigned to groupTwo
        $this->actingAs($admin)->post(route('admin.users.store'), [
            'name' => 'Grouped Teacher',
            'email' => 'grouped.teacher@exams.test',
            'password' => 'password123',
            'role' => 'teacher',
            'is_active' => true,
            'group_ids' => [$groupTwo->id],
        ])->assertRedirect();

        $teacher = User::where('email', 'grouped.teacher@exams.test')->firstOrFail();
        $this->assertDatabaseHas('group_memberships', [
            'group_id' => $groupTwo->id,
            'user_id' => $teacher->id,
        ]);

        // Update student groups to groupTwo
        $this->actingAs($admin)->put(route('admin.users.update', $student), [
            'name' => 'Grouped Student',
            'email' => 'grouped.student@exams.test',
            'role' => 'student',
            'is_active' => true,
            'group_ids' => [$groupTwo->id],
        ])->assertRedirect();

        $this->assertDatabaseMissing('group_memberships', [
            'group_id' => $groupOne->id,
            'user_id' => $student->id,
        ]);
        $this->assertDatabaseHas('group_memberships', [
            'group_id' => $groupTwo->id,
            'user_id' => $student->id,
        ]);
    }

    public function test_teacher_can_add_new_student_to_a_group_when_creating_student(): void
    {
        Mail::fake();

        $teacher = User::factory()->instructor()->create();
        $group = Group::factory()->create(['teacher_id' => $teacher->id, 'is_active' => true]);

        $this->actingAs($teacher)->post(route('studio.students.store'), [
            'name' => 'Nadia Karim',
            'email' => 'nadia.karim@exams.test',
            'password' => 'TempPass99',
            'group_id' => $group->id,
            'send_email' => true,
        ])->assertRedirect();

        $student = User::where('email', 'nadia.karim@exams.test')->firstOrFail();
        $this->assertDatabaseHas('group_memberships', [
            'group_id' => $group->id,
            'user_id' => $student->id,
        ]);
    }

    public function test_assigning_new_exam_to_group_emails_all_active_students_with_direct_exam_link(): void
    {
        Mail::fake();

        $teacher = User::factory()->instructor()->create(['name' => 'Dr. Elena']);
        $group = Group::factory()->create(['teacher_id' => $teacher->id, 'name' => 'Algorithms Cohort']);
        $exam = Exam::factory()->create([
            'creator_id' => $teacher->id,
            'title' => 'Midterm Adaptive IRT Exam',
            'status' => 'published',
        ]);
        Question::factory()->create([
            'exam_id' => $exam->id,
            'is_active' => true,
        ]);

        $studentOne = User::factory()->student()->create(['is_active' => true]);
        $studentTwo = User::factory()->student()->create(['is_active' => true]);
        $inactiveStudent = User::factory()->student()->create(['is_active' => false]);
        $outsideStudent = User::factory()->student()->create(['is_active' => true]);

        $group->members()->attach([
            $studentOne->id => ['joined_at' => now()],
            $studentTwo->id => ['joined_at' => now()],
            $inactiveStudent->id => ['joined_at' => now()],
        ]);

        $this->actingAs($teacher)->post(route('studio.groups.assignments.store', $group), [
            'exam_id' => $exam->id,
            'due_at' => now()->addDays(7)->toDateString(),
            'notes' => 'Complete before Friday.',
        ])->assertRedirect();

        $expectedUrl = route('exams.take', $exam);

        Mail::assertSent(GroupExamAssignedMail::class, 2);
        Mail::assertSent(GroupExamAssignedMail::class, function (GroupExamAssignedMail $mail) use ($studentOne, $exam, $group, $expectedUrl): bool {
            $rendered = $mail->render();

            return $mail->hasTo($studentOne->email)
                && $mail->examUrl === $expectedUrl
                && str_contains($rendered, e($expectedUrl))
                && str_contains($rendered, $exam->title)
                && str_contains($rendered, $group->name)
                && str_contains($rendered, 'Complete before Friday.');
        });
        Mail::assertSent(GroupExamAssignedMail::class, fn (GroupExamAssignedMail $mail): bool => $mail->hasTo($studentTwo->email));
        Mail::assertNotSent(GroupExamAssignedMail::class, fn (GroupExamAssignedMail $mail): bool => $mail->hasTo($inactiveStudent->email));
        Mail::assertNotSent(GroupExamAssignedMail::class, fn (GroupExamAssignedMail $mail): bool => $mail->hasTo($outsideStudent->email));

        // Updating notes/due_at on existing assignment does not re-send emails
        Mail::fake();
        $this->actingAs($teacher)->post(route('studio.groups.assignments.store', $group), [
            'exam_id' => $exam->id,
            'due_at' => now()->addDays(10)->toDateString(),
            'notes' => 'Extended deadline.',
        ])->assertRedirect();
        Mail::assertNothingSent();

        // Clicking the exam link starts an attempt immediately for an authenticated student
        $response = $this->actingAs($studentOne)->get($expectedUrl);
        $attemptId = $studentOne->attempts()->where('exam_id', $exam->id)->value('id');
        $this->assertNotNull($attemptId);
        $response->assertRedirect(route('attempts.show', $attemptId));

        // Unauthenticated visit redirects to login, preserving intended exam URL
        $this->post('/logout');
        $this->get($expectedUrl)->assertRedirect(route('login'));

        // Group details includes per-student exam test statuses under the assignment
        $this->actingAs($teacher)
            ->get(route('teacher.groups.show', $group))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/GroupDetail')
                ->has('group.assignments', 1)
                ->has('group.assignments.0.student_results', 3)
            );
    }

    public function test_group_factories_create_valid_records(): void
    {
        $group = Group::factory()->create();
        $membership = GroupMembership::factory()->create(['group_id' => $group->id]);

        $this->assertDatabaseHas('groups', ['id' => $group->id]);
        $this->assertDatabaseHas('group_memberships', ['id' => $membership->id]);
    }
}
