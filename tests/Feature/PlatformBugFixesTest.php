<?php

namespace Tests\Feature;

use App\Mail\GroupExamReminderMail;
use App\Models\AttemptAnswer;
use App\Models\Exam;
use App\Models\ExamAssignment;
use App\Models\ExamAttempt;
use App\Models\ExamStudentAccommodation;
use App\Models\Group;
use App\Models\Question;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PlatformBugFixesTest extends TestCase
{
    use RefreshDatabase;

    public function test_question_format_correct_display_returns_rubric_summary_for_essays(): void
    {
        $essayWithSample = Question::factory()->essay(15.0, 60)->make();

        $displayWithSample = $essayWithSample->formatCorrectDisplay();

        $this->assertSame(
            'Rubric (15 pts): A strong response identifies the invariant, compares edge cases, and derives the complexity step by step.',
            $displayWithSample
        );

        $essayWithoutSample = Question::factory()->make([
            'question_type' => 'essay',
            'options' => [],
            'answer_config' => [
                'max_points' => 12,
                'pass_threshold_percent' => 60,
                'sample_answer' => null,
            ],
            'correct_option' => 'manual_rubric',
        ]);

        $this->assertSame('Manual Rubric Grading (12 pts)', $essayWithoutSample->formatCorrectDisplay());
    }

    public function test_store_exam_attaches_approved_shared_questions_and_validates_multi_select_correct_options(): void
    {
        $teacherA = User::factory()->instructor()->create();
        $teacherB = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();

        $sourceExam = Exam::factory()->for($teacherB, 'creator')->for($topic)->create();
        $approvedShared = Question::factory()->for($sourceExam)->for($topic)->create([
            'stem' => 'Approved shared question for storeExam reuse?',
            'is_shared' => true,
            'shared_status' => 'approved',
        ]);
        $unapprovedOther = Question::factory()->for($sourceExam)->for($topic)->create([
            'stem' => 'Private unshared question from teacher B?',
            'is_shared' => false,
            'shared_status' => 'none',
        ]);

        $response = $this->actingAs($teacherA)->post(route('studio.exams.store'), [
            'title' => 'Shared Bank Integration Exam',
            'topic_id' => $topic->id,
            'description' => 'Testing approved shared question cloning on creation.',
            'status' => 'draft',
            'visibility' => 'public',
            'adaptive_mode' => 'irt_3pl',
            'min_questions' => 1,
            'max_questions' => 5,
            'target_se' => 0.35,
            'initial_theta' => 0.0,
            'passing_theta' => 0.0,
            'time_limit_minutes' => 15,
            'bank_question_ids' => [$approvedShared->id, $unapprovedOther->id],
            'new_questions' => [
                [
                    'question_type' => 'multi_select',
                    'stem' => 'Select prime integers below.',
                    'option_a' => '2',
                    'option_b' => '4',
                    'option_c' => '3',
                    'option_d' => '9',
                    'correct_option' => 'a',
                    'correct_options' => ['a', 'c'],
                    'difficulty' => 0.2,
                    'discrimination' => 1.3,
                    'guessing' => 0.15,
                ],
            ],
        ]);

        $response->assertRedirect();

        $createdExam = Exam::query()->where('title', 'Shared Bank Integration Exam')->firstOrFail();
        $this->assertDatabaseHas('questions', [
            'exam_id' => $createdExam->id,
            'stem' => 'Approved shared question for storeExam reuse?',
        ]);
        $this->assertDatabaseMissing('questions', [
            'exam_id' => $createdExam->id,
            'stem' => 'Private unshared question from teacher B?',
        ]);
        $this->assertDatabaseHas('questions', [
            'exam_id' => $createdExam->id,
            'stem' => 'Select prime integers below.',
            'question_type' => 'multi_select',
            'correct_option' => 'a,c',
        ]);
    }

    public function test_deadline_reminders_command_queues_mailable_with_correct_argument_order(): void
    {
        Mail::fake();
        config(['mail.default' => 'smtp']);

        $teacher = User::factory()->instructor()->create(['name' => 'Dr. Ada Lovelace']);
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();
        $group = Group::factory()->for($teacher, 'teacher')->create(['is_active' => true]);
        $group->members()->attach($student->id, ['joined_at' => now()]);

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'status' => 'published',
            'auto_reminders_enabled' => true,
        ]);
        $dueAt = now()->addHours(12);
        ExamAssignment::factory()->create([
            'group_id' => $group->id,
            'exam_id' => $exam->id,
            'assigned_by' => $teacher->id,
            'due_at' => $dueAt,
            'notes' => 'Complete before midnight review.',
        ]);

        $this->artisan('exams:send-deadline-reminders')->assertExitCode(0);

        Mail::assertQueued(GroupExamReminderMail::class, function (GroupExamReminderMail $mail) use ($exam, $group, $student, $teacher): bool {
            return $mail->student->is($student)
                && $mail->exam->is($exam)
                && $mail->group->is($group)
                && $mail->teacherName === $teacher->name
                && $mail->notes === 'Complete before midnight review.';
        });
    }

    public function test_finalize_expired_command_respects_accommodation_and_expires_at_before_finalizing(): void
    {
        $teacher = User::factory()->instructor()->create();
        $studentExtended = User::factory()->student()->create();
        $studentExpired = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'time_limit_minutes' => 10,
            'closes_at' => now()->subMinutes(5),
        ]);
        $q = Question::factory()->for($exam)->for($topic)->create();

        ExamStudentAccommodation::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $studentExtended->id,
            'granted_by' => $teacher->id,
            'time_multiplier' => 2.0,
            'extra_minutes' => 5,
            'custom_closes_at' => now()->addHour(),
        ]);

        $extendedAttempt = ExamAttempt::factory()->inProgress()->create([
            'exam_id' => $exam->id,
            'user_id' => $studentExtended->id,
            'current_question_id' => $q->id,
            'started_at' => now()->subMinutes(15),
            'expires_at' => now()->addMinutes(10),
        ]);
        AttemptAnswer::factory()->create([
            'attempt_id' => $extendedAttempt->id,
            'question_id' => $q->id,
            'is_correct' => true,
        ]);

        $expiredAttempt = ExamAttempt::factory()->inProgress()->create([
            'exam_id' => $exam->id,
            'user_id' => $studentExpired->id,
            'current_question_id' => $q->id,
            'started_at' => now()->subMinutes(20),
            'expires_at' => now()->subMinutes(2),
        ]);

        $this->artisan('exams:finalize-expired')->assertExitCode(0);

        $this->assertSame('in_progress', $extendedAttempt->fresh()->status);
        $this->assertSame('completed', $expiredAttempt->fresh()->status);
    }

    public function test_json_backup_export_round_trips_rich_question_types_through_import(): void
    {
        $teacher = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();
        $sourceExam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'adaptive_mode' => 'irt_2pl',
        ]);

        Question::factory()->for($sourceExam)->for($topic)->numeric(9.81, 0.05, 'm/s2')->create(['stem' => 'Gravity constant?']);
        Question::factory()->for($sourceExam)->for($topic)->shortAnswer(['TCP'], true)->create(['stem' => 'Reliable transport protocol?']);
        Question::factory()->for($sourceExam)->for($topic)->ordering()->create(['stem' => 'Sequence steps cleanly?']);
        Question::factory()->for($sourceExam)->for($topic)->matching()->create(['stem' => 'Pair Big-O notations?']);
        Question::factory()->for($sourceExam)->for($topic)->essay(15.0, 60)->create(['stem' => 'Discuss CAT termination rules.']);

        $exportResponse = $this->actingAs($teacher)->get(route('studio.exams.export-json', $sourceExam));
        $exportResponse->assertOk();
        $backupJson = $exportResponse->getContent();

        $targetExam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'adaptive_mode' => 'irt_2pl',
        ]);

        $this->actingAs($teacher)
            ->post(route('studio.questions.import', $targetExam), [
                'format' => 'json',
                'raw_content' => $backupJson,
            ])
            ->assertRedirect();

        $importedNumeric = Question::query()->where('exam_id', $targetExam->id)->where('question_type', 'numeric')->firstOrFail();
        $importedShort = Question::query()->where('exam_id', $targetExam->id)->where('question_type', 'short_answer')->firstOrFail();
        $importedOrdering = Question::query()->where('exam_id', $targetExam->id)->where('question_type', 'ordering')->firstOrFail();
        $importedMatching = Question::query()->where('exam_id', $targetExam->id)->where('question_type', 'matching')->firstOrFail();
        $importedEssay = Question::query()->where('exam_id', $targetExam->id)->where('question_type', 'essay')->firstOrFail();

        $this->assertTrue($importedNumeric->isCorrectSelection('9.82'));
        $this->assertTrue($importedShort->isCorrectSelection('TCP'));
        $this->assertFalse($importedShort->isCorrectSelection('tcp'));
        $this->assertTrue($importedOrdering->isCorrectSelection('1,2,3,4'));
        $this->assertTrue($importedMatching->isCorrectSelection(['2:r2', '1:r1', '3:r3']));
        $this->assertStringContainsString('Rubric (15 pts)', $importedEssay->formatCorrectDisplay());
    }

    public function test_attempt_results_expose_requires_voucher_and_formatted_correct_display(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'status' => 'published',
            'requires_voucher' => true,
        ]);
        $shortQ = Question::factory()->for($exam)->for($topic)->shortAnswer(['PostgreSQL', 'Postgres'], false)->create();

        $attempt = ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'final_score' => 90.0,
        ]);
        AttemptAnswer::factory()->create([
            'attempt_id' => $attempt->id,
            'question_id' => $shortQ->id,
            'selected_option' => 'postgres',
            'is_correct' => true,
        ]);

        $this->actingAs($student)
            ->get(route('attempts.results', $attempt))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Exam/Results')
                ->where('exam.requires_voucher', true)
                ->where('review.0.correct_display', 'PostgreSQL / Postgres')
            );
    }

    public function test_alias_routes_redirect_to_canonical_student_and_teacher_pages(): void
    {
        $teacher = User::factory()->instructor()->create();

        $this->actingAs($teacher)
            ->get(route('student.pro'))
            ->assertRedirect(route('student.section', ['tab' => 'planner']));

        $this->actingAs($teacher)
            ->get(route('studio.exams.create'))
            ->assertRedirect(route('teacher.exams.create'));
    }
}
