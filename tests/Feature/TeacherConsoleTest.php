<?php

namespace Tests\Feature;

use App\Mail\GroupExamReminderMail;
use App\Models\AttemptAnswer;
use App\Models\Exam;
use App\Models\ExamAssignment;
use App\Models\ExamAttempt;
use App\Models\Group;
use App\Models\GroupMembership;
use App\Models\Question;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class TeacherConsoleTest extends TestCase
{
    use RefreshDatabase;

    public function test_teacher_console_loads_full_cross_exam_props_and_isolates_other_teachers(): void
    {
        $teacherA = User::factory()->instructor()->create();
        $teacherB = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $examA = Exam::factory()->create(['creator_id' => $teacherA->id, 'topic_id' => $topic->id]);
        $examB = Exam::factory()->create(['creator_id' => $teacherB->id, 'topic_id' => $topic->id]);

        $flaggedQ = Question::factory()->create([
            'exam_id' => $examA->id,
            'topic_id' => $topic->id,
            'discrimination' => 0.55,
            'exposure_count' => 18,
            'difficulty' => 0.0,
        ]);

        Question::factory()->create([
            'exam_id' => $examB->id,
            'topic_id' => $topic->id,
        ]);

        $attemptA = ExamAttempt::factory()->create([
            'exam_id' => $examA->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'current_theta' => 1.10,
            'final_score' => 78.5,
            'passed' => true,
        ]);

        AttemptAnswer::factory()->create([
            'attempt_id' => $attemptA->id,
            'question_id' => $flaggedQ->id,
            'is_correct' => true,
        ]);

        $groupA = Group::factory()->create(['teacher_id' => $teacherA->id]);
        Group::factory()->create(['teacher_id' => $teacherB->id]);

        $notStartedStudent = User::factory()->student()->create();
        $groupA->members()->attach([
            $student->id => ['joined_at' => now()],
            $notStartedStudent->id => ['joined_at' => now()],
        ]);
        ExamAssignment::factory()->create([
            'group_id' => $groupA->id,
            'exam_id' => $examA->id,
            'assigned_by' => $teacherA->id,
        ]);

        $this->actingAs($student)->get(route('teacher.index'))->assertForbidden();

        $this->actingAs($teacherA)
            ->get(route('teacher.section', ['tab' => 'exams']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/Index')
                ->where('initialTab', 'exams')
                ->has('exams', 1)
                ->has('questionBank', 1)
                ->where('questionBank.0.id', $flaggedQ->id)
                ->where('questionBank.0.diagnostic_flags', ['low_discrimination', 'high_exposure'])
                ->has('studentAttempts', 1)
                ->has('thetaDistribution', 5)
                ->has('groups', 1)
            );

        $this->actingAs($teacherA)
            ->get(route('studio.exams.show', $examA))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/ExamDetail')
                ->where('examStats.completed_attempts', 1)
                ->where('examStats.groups_count', 1)
                ->has('groupResults', 1)
                ->where('groupResults.0.id', $groupA->id)
                ->where('groupResults.0.completed_students', 1)
                ->where('groupResults.0.total_students', 2)
                ->has('groupResults.0.student_results', 2)
                ->where('sidebarCounts.exams', 1)
                ->where('sidebarCounts.questions', 1)
                ->where('sidebarCounts.attempts', 1)
                ->where('sidebarCounts.groups', 1)
            );
    }

    public function test_teacher_can_duplicate_exam_and_import_bulk_questions(): void
    {
        $teacher = User::factory()->instructor()->create();
        $otherTeacher = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->create([
            'creator_id' => $teacher->id,
            'topic_id' => $topic->id,
            'title' => 'Algorithms Screening',
            'adaptive_mode' => 'irt_2pl',
            'status' => 'published',
        ]);

        Question::factory()->count(2)->create([
            'exam_id' => $exam->id,
            'topic_id' => $topic->id,
            'exposure_count' => 12,
        ]);

        // Bulk import questions into exam
        $this->actingAs($teacher)->post(route('studio.questions.import', $exam), [
            'items' => [
                [
                    'stem' => 'Imported question one',
                    'option_a' => 'A1',
                    'option_b' => 'B1',
                    'option_c' => 'C1',
                    'option_d' => 'D1',
                    'correct_option' => 'b',
                    'difficulty' => -0.5,
                    'discrimination' => 1.4,
                    'guessing' => 0.25, // forced to 0.0 for 2PL
                    'explanation' => 'Because B1.',
                ],
                [
                    'stem' => 'Imported question two',
                    'option_a' => 'A2',
                    'option_b' => 'B2',
                    'option_c' => 'C2',
                    'option_d' => 'D2',
                    'correct_option' => 'c',
                    'difficulty' => 1.1,
                    'discrimination' => 1.6,
                ],
            ],
        ])->assertRedirect();

        $this->assertSame(4, $exam->questions()->count());
        $imported = Question::where('stem', 'Imported question one')->firstOrFail();
        $this->assertSame(0.0, $imported->guessing);

        // Unauthorized teacher cannot import or duplicate
        $this->actingAs($otherTeacher)->post(route('studio.questions.import', $exam), [
            'items' => [[
                'stem' => 'Blocked',
                'option_a' => '1',
                'option_b' => '2',
                'option_c' => '3',
                'option_d' => '4',
                'correct_option' => 'a',
                'difficulty' => 0,
                'discrimination' => 1.2,
            ]],
        ])->assertForbidden();
        $this->actingAs($otherTeacher)->post(route('studio.exams.duplicate', $exam))->assertForbidden();

        // Duplicate exam
        $this->actingAs($teacher)->post(route('studio.exams.duplicate', $exam))->assertRedirect();

        $copy = Exam::where('title', 'Algorithms Screening (Copy)')->firstOrFail();
        $this->assertSame('draft', $copy->status);
        $this->assertSame(4, $copy->questions()->count());
        $this->assertSame(0, (int) $copy->questions()->sum('exposure_count'));
    }

    public function test_teacher_can_open_create_exam_page_choose_from_question_bank_and_add_new_questions(): void
    {
        $student = User::factory()->student()->create();
        $teacher = User::factory()->instructor()->create();
        $otherTeacher = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();

        $ownSourceExam = Exam::factory()->create(['creator_id' => $teacher->id, 'topic_id' => $topic->id]);
        $otherSourceExam = Exam::factory()->create(['creator_id' => $otherTeacher->id, 'topic_id' => $topic->id]);

        $bankQuestion = Question::factory()->create([
            'exam_id' => $ownSourceExam->id,
            'topic_id' => $topic->id,
            'stem' => 'Teacher bank item',
            'guessing' => 0.25,
            'exposure_count' => 14,
        ]);

        $foreignBankQuestion = Question::factory()->create([
            'exam_id' => $otherSourceExam->id,
            'topic_id' => $topic->id,
            'stem' => 'Foreign bank item',
        ]);

        $this->actingAs($student)->get(route('teacher.exams.create'))->assertForbidden();

        $this->actingAs($teacher)
            ->get(route('teacher.exams.create'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/ExamCreate')
                ->has('topics')
                ->has('questionBank', 1)
                ->where('questionBank.0.id', $bankQuestion->id)
                ->has('bankExams', 1)
                ->has('sidebarCounts')
            );

        $response = $this->actingAs($teacher)->post(route('studio.exams.store'), [
            'title' => 'New Unified Exam',
            'topic_id' => $topic->id,
            'description' => 'Created with both bank questions and new items.',
            'status' => 'published',
            'adaptive_mode' => 'irt_2pl',
            'min_questions' => 3,
            'max_questions' => 8,
            'target_se' => 0.50,
            'initial_theta' => 0.0,
            'passing_theta' => 0.25,
            'time_limit_minutes' => 20,
            'show_feedback_immediately' => true,
            'bank_question_ids' => [$bankQuestion->id, $foreignBankQuestion->id],
            'new_questions' => [
                [
                    'topic_id' => $topic->id,
                    'stem' => 'Freshly authored question',
                    'option_a' => 'Opt A',
                    'option_b' => 'Opt B',
                    'option_c' => 'Opt C',
                    'option_d' => 'Opt D',
                    'correct_option' => 'c',
                    'explanation' => 'Explanation here.',
                    'difficulty' => 0.6,
                    'discrimination' => 1.5,
                    'guessing' => 0.25,
                    'is_active' => true,
                ],
            ],
        ]);

        $createdExam = Exam::where('title', 'New Unified Exam')->firstOrFail();
        $response->assertRedirect(route('studio.exams.show', $createdExam));

        $this->assertSame(2, $createdExam->questions()->count());
        $this->assertDatabaseHas('questions', [
            'exam_id' => $createdExam->id,
            'stem' => 'Teacher bank item',
            'guessing' => 0.0,
            'exposure_count' => 0,
        ]);
        $this->assertDatabaseHas('questions', [
            'exam_id' => $createdExam->id,
            'stem' => 'Freshly authored question',
            'correct_option' => 'c',
            'guessing' => 0.0,
        ]);
        $this->assertDatabaseMissing('questions', [
            'exam_id' => $createdExam->id,
            'stem' => 'Foreign bank item',
        ]);
    }

    public function test_teacher_can_export_student_attempts_csv_with_ownership_checks(): void
    {
        $teacher = User::factory()->instructor()->create();
        $otherTeacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create(['name' => '=FormulaUser', 'email' => 'student@example.com']);

        $exam = Exam::factory()->create(['creator_id' => $teacher->id, 'title' => 'Security Exam']);
        $otherExam = Exam::factory()->create(['creator_id' => $otherTeacher->id, 'title' => 'Other Exam']);

        ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'final_score' => 84.0,
            'passed' => true,
        ]);

        $this->actingAs($otherTeacher)
            ->get(route('studio.attempts.export', ['exam_id' => $exam->id]))
            ->assertForbidden();

        $response = $this->actingAs($teacher)
            ->get(route('studio.attempts.export', ['exam_id' => $exam->id]))
            ->assertOk();

        $content = $response->streamedContent();
        $this->assertStringContainsString('Security Exam', $content);
        $this->assertStringContainsString("'=FormulaUser", $content);
        $this->assertStringNotContainsString('Other Exam', $content);
    }

    public function test_teacher_can_manage_groups_assign_exams_and_students_can_join_by_code(): void
    {
        $teacher = User::factory()->instructor()->create();
        $otherTeacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $exam = Exam::factory()->create([
            'creator_id' => $teacher->id,
            'status' => 'published',
        ]);

        // Create group
        $this->actingAs($teacher)->post(route('studio.groups.store'), [
            'name' => 'Algorithms Fall Cohort',
            'code' => 'ALG-900',
            'description' => 'Fall readiness cohort',
            'color' => '#4f46e5',
            'is_active' => true,
        ])->assertRedirect();

        $group = Group::where('code', 'ALG-900')->firstOrFail();

        // Update group
        $this->actingAs($teacher)->put(route('studio.groups.update', $group), [
            'name' => 'Algorithms Fall Cohort Updated',
            'code' => 'ALG-900',
            'description' => 'Updated description',
            'color' => '#059669',
            'is_active' => true,
        ])->assertRedirect();
        $this->assertSame('Algorithms Fall Cohort Updated', $group->fresh()->name);

        // Add student by email
        $this->actingAs($teacher)->post(route('studio.groups.members.store', $group), [
            'email' => $student->email,
        ])->assertRedirect();
        $this->assertDatabaseHas('group_memberships', [
            'group_id' => $group->id,
            'user_id' => $student->id,
        ]);

        // Assign exam to group
        $this->actingAs($teacher)->post(route('studio.groups.assignments.store', $group), [
            'exam_id' => $exam->id,
            'due_at' => now()->addDays(5)->toDateString(),
            'notes' => 'Complete before Monday',
        ])->assertRedirect();
        $assignment = ExamAssignment::where('group_id', $group->id)->where('exam_id', $exam->id)->firstOrFail();

        // Student sees enrolled group & assigned exam on dashboard
        $this->actingAs($student)
            ->get(route('home'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard')
                ->has('enrolledGroups', 1)
                ->has('assignedExams', 1)
                ->where('assignedExams.0.exam_id', $exam->id)
            );

        // Another student can join by code
        $secondStudent = User::factory()->student()->create();
        $this->actingAs($secondStudent)
            ->post(route('groups.join'), ['code' => 'alg-900'])
            ->assertRedirect();
        $this->assertDatabaseHas('group_memberships', [
            'group_id' => $group->id,
            'user_id' => $secondStudent->id,
        ]);

        // Other teacher cannot mutate group or assign exams to it
        $this->actingAs($otherTeacher)->post(route('studio.groups.assignments.store', $group), [
            'exam_id' => $exam->id,
        ])->assertForbidden();
        $this->actingAs($otherTeacher)->delete(route('studio.groups.destroy', $group))->assertForbidden();

        // Remove student, assignment, and group
        $this->actingAs($teacher)->delete(route('studio.groups.members.destroy', [$group, $student]))->assertRedirect();
        $this->actingAs($teacher)->delete(route('studio.groups.assignments.destroy', [$group, $assignment]))->assertRedirect();
        $this->actingAs($teacher)->delete(route('studio.groups.destroy', $group))->assertRedirect();
        $this->assertSoftDeleted('groups', ['id' => $group->id]);
    }

    public function test_group_and_assignment_factories_create_valid_records(): void
    {
        $group = Group::factory()->create();
        $membership = GroupMembership::factory()->create(['group_id' => $group->id]);
        $assignment = ExamAssignment::factory()->create(['group_id' => $group->id]);

        $this->assertDatabaseHas('groups', ['id' => $group->id]);
        $this->assertDatabaseHas('group_memberships', ['id' => $membership->id]);
        $this->assertDatabaseHas('exam_assignments', ['id' => $assignment->id]);
    }

    public function test_teacher_can_remind_pending_students_in_group_assignment(): void
    {
        Mail::fake();

        $teacher = User::factory()->instructor()->create();
        $otherTeacher = User::factory()->instructor()->create();
        $completedStudent = User::factory()->student()->create();
        $pendingStudent = User::factory()->student()->create();

        $exam = Exam::factory()->create(['creator_id' => $teacher->id]);
        $group = Group::factory()->create(['teacher_id' => $teacher->id]);
        $group->members()->attach([
            $completedStudent->id => ['joined_at' => now()],
            $pendingStudent->id => ['joined_at' => now()],
        ]);

        $assignment = ExamAssignment::factory()->create([
            'group_id' => $group->id,
            'exam_id' => $exam->id,
            'assigned_by' => $teacher->id,
        ]);

        ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $completedStudent->id,
            'status' => 'completed',
        ]);

        $this->actingAs($otherTeacher)
            ->post(route('studio.groups.assignments.remind', [$group, $assignment]))
            ->assertForbidden();

        $this->actingAs($teacher)
            ->post(route('studio.groups.assignments.remind', [$group, $assignment]))
            ->assertRedirect();

        Mail::assertSent(GroupExamReminderMail::class, 1);
        Mail::assertSent(GroupExamReminderMail::class, function (GroupExamReminderMail $mail) use ($pendingStudent): bool {
            return $mail->hasTo($pendingStudent->email);
        });
        Mail::assertNotSent(GroupExamReminderMail::class, function (GroupExamReminderMail $mail) use ($completedStudent): bool {
            return $mail->hasTo($completedStudent->email);
        });
    }

    public function test_exam_schedule_window_and_max_attempts_are_enforced_on_start(): void
    {
        $student = User::factory()->student()->create();
        $teacher = User::factory()->instructor()->create();

        $upcomingExam = Exam::factory()->create([
            'creator_id' => $teacher->id,
            'status' => 'published',
            'starts_at' => now()->addDays(2),
        ]);
        Question::factory()->create(['exam_id' => $upcomingExam->id]);

        $closedExam = Exam::factory()->create([
            'creator_id' => $teacher->id,
            'status' => 'published',
            'closes_at' => now()->subDay(),
        ]);
        Question::factory()->create(['exam_id' => $closedExam->id]);

        $limitedExam = Exam::factory()->create([
            'creator_id' => $teacher->id,
            'status' => 'published',
            'max_attempts' => 1,
        ]);
        Question::factory()->create(['exam_id' => $limitedExam->id]);
        ExamAttempt::factory()->create([
            'exam_id' => $limitedExam->id,
            'user_id' => $student->id,
            'status' => 'completed',
        ]);

        $this->actingAs($student)
            ->post(route('exams.start', $upcomingExam))
            ->assertRedirect()
            ->assertSessionHas('error');

        $this->actingAs($student)
            ->post(route('exams.start', $closedExam))
            ->assertRedirect()
            ->assertSessionHas('error');

        $this->actingAs($student)
            ->post(route('exams.start', $limitedExam))
            ->assertRedirect()
            ->assertSessionHas('error');

        $this->assertSame(0, ExamAttempt::where('exam_id', $upcomingExam->id)->count());
        $this->assertSame(0, ExamAttempt::where('exam_id', $closedExam->id)->count());
        $this->assertSame(1, ExamAttempt::where('exam_id', $limitedExam->id)->count());
    }

    public function test_teacher_can_preview_exam_statelessly_calibrate_item_and_manage_live_sessions(): void
    {
        $teacher = User::factory()->instructor()->create();
        $otherTeacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->create([
            'creator_id' => $teacher->id,
            'topic_id' => $topic->id,
            'status' => 'published',
            'min_questions' => 2,
            'max_questions' => 5,
            'time_limit_minutes' => 15,
        ]);

        $q1 = Question::factory()->create([
            'exam_id' => $exam->id,
            'topic_id' => $topic->id,
            'difficulty' => 0.0,
            'discrimination' => 1.5,
            'exposure_count' => 0,
            'correct_option' => 'a',
        ]);
        $q2 = Question::factory()->create([
            'exam_id' => $exam->id,
            'topic_id' => $topic->id,
            'difficulty' => 1.0,
            'discrimination' => 1.5,
            'exposure_count' => 0,
            'correct_option' => 'b',
        ]);

        // 1. Dry-run preview (GET & POST without persisting any attempts)
        $this->actingAs($otherTeacher)->get(route('studio.exams.preview', $exam))->assertForbidden();

        $this->actingAs($teacher)
            ->get(route('studio.exams.preview', $exam))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/ExamPreview')
                ->where('simulation.questions_answered', 0)
                ->where('simulation.next_question.id', $q1->id)
            );

        $this->actingAs($teacher)
            ->post(route('studio.exams.preview', $exam), [
                'history' => [
                    ['question_id' => $q1->id, 'selected_option' => 'a'],
                ],
            ])
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/ExamPreview')
                ->where('simulation.questions_answered', 1)
                ->where('simulation.correct_count', 1)
                ->where('simulation.next_question.id', $q2->id)
            );

        $this->assertSame(0, ExamAttempt::where('exam_id', $exam->id)->count());

        // 2. Calibrate question difficulty
        $this->actingAs($otherTeacher)
            ->patch(route('studio.questions.calibrate', [$exam, $q1]), ['difficulty' => 0.85])
            ->assertForbidden();

        $this->actingAs($teacher)
            ->patch(route('studio.questions.calibrate', [$exam, $q1]), ['difficulty' => 0.85])
            ->assertRedirect();

        $this->assertSame(0.85, (float) $q1->fresh()->difficulty);

        // 3. Live sessions extend & terminate
        $initialExpiry = now()->addMinutes(15);
        $liveAttempt = ExamAttempt::factory()->inProgress()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'started_at' => now(),
            'expires_at' => $initialExpiry,
        ]);

        $this->actingAs($teacher)
            ->get(route('teacher.section', ['tab' => 'live']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/Index')
                ->where('initialTab', 'live')
                ->has('liveSessions', 1)
                ->where('liveSessions.0.id', $liveAttempt->id)
            );

        $this->actingAs($otherTeacher)
            ->post(route('studio.attempts.extend', $liveAttempt), ['minutes' => 15])
            ->assertForbidden();

        $this->actingAs($teacher)
            ->post(route('studio.attempts.extend', $liveAttempt), ['minutes' => 15])
            ->assertRedirect();

        $this->assertTrue(
            $liveAttempt->fresh()->expires_at->greaterThanOrEqualTo($initialExpiry->copy()->addMinutes(14))
        );

        $this->actingAs($teacher)
            ->post(route('studio.attempts.terminate', $liveAttempt))
            ->assertRedirect();

        $liveAttempt->refresh();
        $this->assertSame('completed', $liveAttempt->status);
        $this->assertSame('instructor_terminated', $liveAttempt->termination_reason);
        $this->assertNotNull($liveAttempt->completed_at);
    }

    public function test_teacher_can_attach_bank_questions_create_rich_questions_save_feedback_and_view_heatmaps(): void
    {
        Storage::fake('public');

        $teacher = User::factory()->instructor()->create();
        $otherTeacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create(['name' => 'Algorithms', 'color' => '#4f46e5']);

        $sourceExam = Exam::factory()->create(['creator_id' => $teacher->id, 'topic_id' => $topic->id]);
        $targetExam = Exam::factory()->create(['creator_id' => $teacher->id, 'topic_id' => $topic->id, 'adaptive_mode' => 'irt_2pl']);
        $otherExam = Exam::factory()->create(['creator_id' => $otherTeacher->id, 'topic_id' => $topic->id]);

        $bankQ = Question::factory()->withCodeSnippet()->create([
            'exam_id' => $sourceExam->id,
            'topic_id' => $topic->id,
            'guessing' => 0.25,
            'exposure_count' => 12,
        ]);
        $foreignQ = Question::factory()->create(['exam_id' => $otherExam->id]);

        // 1. Direct attach from Question Bank into existing exam
        $this->actingAs($otherTeacher)
            ->post(route('studio.questions.attach-bank', $targetExam), ['bank_question_ids' => [$foreignQ->id]])
            ->assertForbidden();

        $this->actingAs($teacher)
            ->post(route('studio.questions.attach-bank', $targetExam), [
                'bank_question_ids' => [$bankQ->id, $foreignQ->id],
            ])
            ->assertRedirect();

        $this->assertSame(1, $targetExam->questions()->count());
        $cloned = $targetExam->questions()->firstOrFail();
        $this->assertSame(0.0, (float) $cloned->guessing);
        $this->assertSame(0, $cloned->exposure_count);
        $this->assertNotNull($cloned->code_snippet);

        // 2. Store rich multi-select question with image upload + code snippet
        $fakeImage = UploadedFile::fake()->image('tree-diagram.png', 400, 300);

        $this->actingAs($teacher)
            ->post(route('studio.questions.store', $targetExam), [
                'topic_id' => $topic->id,
                'question_type' => 'multi_select',
                'stem' => 'Select the two balanced binary search trees:',
                'code_snippet' => 'class Node { public int $height; }',
                'image' => $fakeImage,
                'option_a' => 'AVL Tree',
                'option_b' => 'Unbalanced BST',
                'option_c' => 'Red-Black Tree',
                'option_d' => 'Singly Linked List',
                'correct_options' => ['c', 'a'],
                'difficulty' => 0.2,
                'discrimination' => 1.5,
                'guessing' => 0.0,
                'is_active' => true,
            ])
            ->assertRedirect();

        $richQuestion = $targetExam->questions()->where('question_type', 'multi_select')->firstOrFail();
        $this->assertSame('a,c', $richQuestion->correct_option);
        $this->assertNotNull($richQuestion->image_path);
        Storage::disk('public')->assertExists($richQuestion->image_path);

        // 3. Topic mastery heatmap, group comparison & instructor feedback
        $group = Group::factory()->create(['teacher_id' => $teacher->id]);
        $group->members()->attach($student->id, ['joined_at' => now()]);
        ExamAssignment::factory()->create([
            'group_id' => $group->id,
            'exam_id' => $targetExam->id,
            'assigned_by' => $teacher->id,
        ]);

        $attempt = ExamAttempt::factory()->create([
            'exam_id' => $targetExam->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'final_score' => 84.0,
            'current_theta' => 1.2,
            'passed' => true,
        ]);
        AttemptAnswer::factory()->create([
            'attempt_id' => $attempt->id,
            'question_id' => $richQuestion->id,
            'is_correct' => true,
        ]);

        $this->actingAs($otherTeacher)
            ->patch(route('studio.attempts.feedback', $attempt), ['instructor_feedback' => 'Nope'])
            ->assertForbidden();

        $this->actingAs($teacher)
            ->patch(route('studio.attempts.feedback', $attempt), [
                'instructor_feedback' => 'Great work identifying balanced BST invariants.',
            ])
            ->assertRedirect();

        $this->assertSame(
            'Great work identifying balanced BST invariants.',
            $attempt->fresh()->instructor_feedback
        );

        $this->actingAs($student)
            ->get(route('attempts.results', $attempt))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Exam/Results')
                ->where('attempt.instructor_feedback', 'Great work identifying balanced BST invariants.')
                ->where('canProvideFeedback', false)
            );

        $this->actingAs($teacher)
            ->get(route('teacher.section', ['tab' => 'results']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/Index')
                ->has('groupComparison', 1)
                ->where('groupComparison.0.id', $group->id)
            );

        $this->actingAs($teacher)
            ->get(route('teacher.students.show', $student))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/StudentDetail')
                ->has('topicMastery', 1)
                ->where('topicMastery.0.topic', 'Algorithms')
            );

        $this->actingAs($teacher)
            ->get(route('teacher.groups.show', $group))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/GroupDetail')
                ->has('topicMastery', 1)
            );
    }
}
