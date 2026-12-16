<?php

namespace Tests\Feature;

use App\Mail\StudentAccountCreatedMail;
use App\Models\Exam;
use App\Models\ExamAssignment;
use App\Models\ExamAttempt;
use App\Models\Group;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class TeacherStudentCreationTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_instructors_and_admins_can_access_teacher_students_page(): void
    {
        $student = User::factory()->student()->create();
        $teacher = User::factory()->instructor()->create();

        $this->actingAs($student)->get(route('teacher.students.index'))->assertForbidden();

        $this->actingAs($teacher)
            ->get(route('teacher.students.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/Students')
                ->has('students')
                ->has('groups')
                ->has('sidebarCounts')
            );
    }

    public function test_teacher_creates_student_sends_email_and_student_changes_password_via_link_then_signs_in(): void
    {
        Mail::fake();

        $teacher = User::factory()->instructor()->create(['name' => 'Dr. Elena']);
        $group = Group::factory()->create(['teacher_id' => $teacher->id, 'name' => 'Algorithms Cohort']);

        $this->actingAs($teacher)
            ->post(route('studio.students.store'), [
                'name' => 'Omar Hassan',
                'email' => 'omar.hassan@exams.test',
                'password' => 'TempPass99',
                'headline' => 'CS Sophomore',
                'group_id' => $group->id,
                'send_email' => true,
            ])
            ->assertRedirect();

        $student = User::where('email', 'omar.hassan@exams.test')->firstOrFail();
        $this->assertSame('student', $student->role);
        $this->assertTrue($student->must_change_password);
        $this->assertSame($teacher->id, $student->created_by_teacher_id);
        $this->assertDatabaseHas('group_memberships', [
            'group_id' => $group->id,
            'user_id' => $student->id,
        ]);

        $capturedLink = null;

        Mail::assertSent(StudentAccountCreatedMail::class, function (StudentAccountCreatedMail $mail) use ($student, &$capturedLink): bool {
            $capturedLink = $mail->changePasswordUrl;
            $rendered = $mail->render();

            return $mail->hasTo($student->email)
                && $mail->temporaryPassword === 'TempPass99'
                && str_contains($rendered, 'omar.hassan@exams.test')
                && str_contains($rendered, 'TempPass99')
                && str_contains($rendered, e($capturedLink));
        });

        $this->assertNotNull($capturedLink);

        // Log out teacher to simulate student clicking email link
        $this->post('/logout');
        $this->assertGuest();

        // Tampered link is rejected
        $this->get($capturedLink.'tamper')->assertForbidden();

        // Valid signed link opens ForcePasswordChange page
        $this->get($capturedLink)
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Auth/ForcePasswordChange')
                ->where('student.email', 'omar.hassan@exams.test')
            );

        // Submitting new password clears flag, updates password, and signs student in
        $this->post(route('first-login.password.update'), [
            'password' => 'NewSecretPass2026',
            'password_confirmation' => 'NewSecretPass2026',
        ])->assertRedirect(route('home'));

        $this->assertAuthenticatedAs($student);
        $student->refresh();
        $this->assertFalse($student->must_change_password);
        $this->assertTrue(Hash::check('NewSecretPass2026', $student->password));
    }

    public function test_student_logging_in_with_temporary_password_at_login_is_forced_to_change_password_before_sign_in(): void
    {
        $student = User::factory()->student()->mustChangePassword()->create([
            'email' => 'firstlogin@exams.test',
            'password' => 'TempPass123',
        ]);

        // Logging in with temporary password redirects to password change page and does NOT sign in yet
        $this->post('/login', [
            'email' => 'firstlogin@exams.test',
            'password' => 'TempPass123',
        ])->assertRedirect(route('first-login.password.show'));

        $this->assertGuest();

        $this->get(route('first-login.password.show'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Auth/ForcePasswordChange')
                ->where('student.email', 'firstlogin@exams.test')
            );

        // Saving new password signs the student in immediately
        $this->post(route('first-login.password.update'), [
            'password' => 'PersonalPass987',
            'password_confirmation' => 'PersonalPass987',
        ])->assertRedirect(route('home'));

        $this->assertAuthenticatedAs($student);
        $this->assertFalse($student->fresh()->must_change_password);

        // Subsequent logins go directly to home without forced password prompt
        $this->post('/logout');
        $this->post('/login', [
            'email' => 'firstlogin@exams.test',
            'password' => 'PersonalPass987',
        ])->assertRedirect(route('home'));
    }

    public function test_teacher_can_resend_credentials_email_and_other_teacher_is_forbidden(): void
    {
        Mail::fake();

        $teacherA = User::factory()->instructor()->create();
        $teacherB = User::factory()->instructor()->create();
        $student = User::factory()->student()->create([
            'created_by_teacher_id' => $teacherA->id,
            'must_change_password' => false,
        ]);

        $this->actingAs($teacherB)
            ->post(route('studio.students.resend', $student))
            ->assertForbidden();

        $this->actingAs($teacherA)
            ->post(route('studio.students.resend', $student))
            ->assertRedirect();

        $this->assertTrue($student->fresh()->must_change_password);
        Mail::assertSent(StudentAccountCreatedMail::class, fn (StudentAccountCreatedMail $mail) => $mail->hasTo($student->email));
    }

    public function test_teacher_can_view_student_details_page_and_other_teachers_are_forbidden(): void
    {
        $teacherA = User::factory()->instructor()->create();
        $teacherB = User::factory()->instructor()->create();
        $student = User::factory()->student()->create([
            'created_by_teacher_id' => $teacherA->id,
            'name' => 'Samira Tariq',
            'headline' => 'Computer Science Junior',
        ]);

        $group = Group::factory()->create(['teacher_id' => $teacherA->id, 'name' => 'Algorithms Cohort']);
        $otherGroup = Group::factory()->create(['teacher_id' => $teacherA->id, 'name' => 'Backend Track']);
        $group->members()->attach($student->id, ['joined_at' => now()]);

        $exam = Exam::factory()->create(['creator_id' => $teacherA->id, 'title' => 'Algorithms IRT Exam']);
        ExamAssignment::factory()->create([
            'group_id' => $group->id,
            'exam_id' => $exam->id,
            'assigned_by' => $teacherA->id,
        ]);

        ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'final_score' => 86.5,
            'current_theta' => 1.25,
            'passed' => true,
        ]);

        $this->actingAs($student)->get(route('teacher.students.show', $student))->assertForbidden();
        $this->actingAs($teacherB)->get(route('teacher.students.show', $student))->assertForbidden();
        $this->actingAs($teacherA)->get(route('teacher.students.show', $teacherB))->assertNotFound();

        $this->actingAs($teacherA)
            ->get(route('teacher.students.show', $student))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/StudentDetail')
                ->where('student.id', $student->id)
                ->where('student.name', 'Samira Tariq')
                ->where('stats.completed_attempts', 1)
                ->where('stats.passed_attempts', 1)
                ->where('stats.groups_count', 1)
                ->has('groups', 1)
                ->has('availableGroups', 1)
                ->has('assignedExams', 1)
                ->has('attempts', 1)
                ->has('sidebarCounts')
            );
    }

    public function test_teacher_can_bulk_import_students_and_enroll_them_into_a_group(): void
    {
        Mail::fake();

        $teacher = User::factory()->instructor()->create();
        $otherTeacher = User::factory()->instructor()->create();
        $group = Group::factory()->create(['teacher_id' => $teacher->id]);
        $otherGroup = Group::factory()->create(['teacher_id' => $otherTeacher->id]);
        $existingStudent = User::factory()->student()->create(['email' => 'existing@exams.test']);

        $this->actingAs($teacher)
            ->post(route('studio.students.import'), [
                'group_id' => $otherGroup->id,
                'send_email' => false,
                'students' => [
                    ['name' => 'Blocked Import', 'email' => 'blocked@exams.test', 'headline' => ''],
                ],
            ])
            ->assertForbidden();

        $this->actingAs($teacher)
            ->post(route('studio.students.import'), [
                'group_id' => $group->id,
                'send_email' => true,
                'students' => [
                    ['name' => 'Layla Mansour', 'email' => 'layla@exams.test', 'headline' => 'CS Year 2'],
                    ['name' => 'Karim Nabil', 'email' => 'karim@exams.test', 'headline' => 'Backend'],
                    ['name' => 'Existing Student', 'email' => $existingStudent->email, 'headline' => ''],
                ],
            ])
            ->assertRedirect();

        $layla = User::where('email', 'layla@exams.test')->firstOrFail();
        $karim = User::where('email', 'karim@exams.test')->firstOrFail();

        $this->assertTrue($layla->must_change_password);
        $this->assertSame($teacher->id, $layla->created_by_teacher_id);

        foreach ([$layla, $karim, $existingStudent] as $member) {
            $this->assertDatabaseHas('group_memberships', [
                'group_id' => $group->id,
                'user_id' => $member->id,
            ]);
        }

        Mail::assertSent(StudentAccountCreatedMail::class, 2);
        Mail::assertNotSent(StudentAccountCreatedMail::class, function (StudentAccountCreatedMail $mail) use ($existingStudent): bool {
            return $mail->hasTo($existingStudent->email);
        });
    }
}
