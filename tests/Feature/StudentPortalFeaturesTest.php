<?php

namespace Tests\Feature;

use App\Models\AttemptAnswer;
use App\Models\Certificate;
use App\Models\Exam;
use App\Models\ExamAssignment;
use App\Models\ExamAttempt;
use App\Models\Group;
use App\Models\GroupMembership;
use App\Models\Question;
use App\Models\StudentMistakeReview;
use App\Models\Topic;
use App\Models\User;
use App\Services\AdaptiveEngineService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class StudentPortalFeaturesTest extends TestCase
{
    use RefreshDatabase;

    public function test_exam_visibility_controls_public_catalog_and_access_permissions(): void
    {
        $teacher = User::factory()->instructor()->create();
        $groupStudent = User::factory()->student()->create();
        $outsiderStudent = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $publicExam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'title' => 'Public Catalog Exam',
            'visibility' => Exam::VISIBILITY_PUBLIC,
            'status' => 'published',
        ]);
        Question::factory()->count(2)->for($publicExam)->for($topic)->create();

        $groupsOnlyExam = Exam::factory()->for($teacher, 'creator')->for($topic)->groupsOnly()->create([
            'title' => 'Private Cohort Midterm',
            'status' => 'published',
        ]);
        Question::factory()->count(2)->for($groupsOnlyExam)->for($topic)->create();

        $unlistedExam = Exam::factory()->for($teacher, 'creator')->for($topic)->unlisted()->create([
            'title' => 'Unlisted Screening Link',
            'status' => 'published',
        ]);
        Question::factory()->count(2)->for($unlistedExam)->for($topic)->create();

        $group = Group::factory()->for($teacher, 'teacher')->create(['is_active' => true]);
        GroupMembership::factory()->create(['group_id' => $group->id, 'user_id' => $groupStudent->id]);
        ExamAssignment::factory()->create([
            'group_id' => $group->id,
            'exam_id' => $groupsOnlyExam->id,
            'assigned_by' => $teacher->id,
        ]);

        // Public catalog only lists publicExam
        $this->actingAs($outsiderStudent)
            ->get(route('home'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard')
                ->has('exams', 1)
                ->where('exams.0.id', $publicExam->id)
                ->has('assignedExams', 0)
            );

        // Outsider cannot take groups_only exam, but CAN take unlisted exam via direct link
        $this->actingAs($outsiderStudent)
            ->post(route('exams.start', $groupsOnlyExam))
            ->assertForbidden();

        $this->actingAs($outsiderStudent)
            ->post(route('exams.start', $unlistedExam))
            ->assertRedirect();

        // Enrolled group member sees groups_only exam in assignedExams and can start it
        $this->actingAs($groupStudent)
            ->get(route('home'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('exams', 1)
                ->has('assignedExams', 1)
                ->where('assignedExams.0.exam.id', $groupsOnlyExam->id)
            );

        $this->actingAs($groupStudent)
            ->post(route('exams.start', $groupsOnlyExam))
            ->assertRedirect();
    }

    public function test_teacher_can_configure_visibility_practice_mode_and_question_hint(): void
    {
        $teacher = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();

        $this->actingAs($teacher)->post(route('studio.exams.store'), [
            'title' => 'Practice Enabled Private Quiz',
            'topic_id' => $topic->id,
            'description' => 'Testing visibility and practice settings.',
            'status' => 'published',
            'visibility' => 'unlisted',
            'adaptive_mode' => 'irt_3pl',
            'min_questions' => 3,
            'max_questions' => 6,
            'target_se' => 0.45,
            'initial_theta' => 0.0,
            'passing_theta' => 0.2,
            'time_limit_minutes' => 15,
            'show_feedback_immediately' => false,
            'practice_enabled' => true,
        ])->assertRedirect();

        $exam = Exam::where('title', 'Practice Enabled Private Quiz')->firstOrFail();
        $this->assertSame('unlisted', $exam->visibility);
        $this->assertTrue($exam->practice_enabled);

        $this->actingAs($teacher)->post(route('studio.questions.store', $exam), [
            'topic_id' => $topic->id,
            'question_type' => 'mcq',
            'stem' => 'Which data structure uses LIFO?',
            'option_a' => 'Stack',
            'option_b' => 'Queue',
            'option_c' => 'Tree',
            'option_d' => 'Graph',
            'correct_option' => 'a',
            'explanation' => 'A stack pushes and pops from the top.',
            'hint' => 'Think of a vertical stack of plates.',
            'difficulty' => -0.5,
            'discrimination' => 1.4,
            'guessing' => 0.25,
            'is_active' => true,
        ])->assertRedirect();

        $this->assertDatabaseHas('questions', [
            'exam_id' => $exam->id,
            'hint' => 'Think of a vertical stack of plates.',
        ]);
    }

    public function test_practice_mode_skips_pin_proctoring_max_attempts_and_certificate_and_exposes_hint_only_in_practice(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)
            ->withPin('9999')
            ->proctored(2, true)
            ->practiceEnabled()
            ->create([
                'status' => 'published',
                'min_questions' => 2,
                'max_questions' => 2,
                'max_attempts' => 1,
                'passing_theta' => -1.0,
                'show_feedback_immediately' => false,
            ]);

        Question::factory()->count(3)->for($exam)->for($topic)->withHint('Check the invariant carefully.')->create([
            'correct_option' => 'a',
            'difficulty' => 0.0,
        ]);

        // Exhaust official max_attempts = 1
        ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'is_practice' => false,
            'status' => 'completed',
        ]);

        // Official attempt is now blocked by max_attempts = 1
        $this->actingAs($student)
            ->post(route('exams.start', $exam))
            ->assertRedirect();
        $this->assertSame(1, ExamAttempt::where('user_id', $student->id)->where('is_practice', false)->count());

        // Practice attempt bypasses max_attempts, PIN, and proctoring, and exposes hint
        $this->actingAs($student)
            ->post(route('exams.start', $exam), ['practice' => true])
            ->assertRedirect();

        $practiceAttempt = ExamAttempt::where('user_id', $student->id)
            ->where('is_practice', true)
            ->firstOrFail();

        $this->actingAs($student)
            ->get(route('attempts.show', $practiceAttempt))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Exam/Runner')
                ->where('attempt.is_practice', true)
                ->where('exam.proctoring_enabled', false)
                ->where('exam.show_feedback_immediately', true)
                ->where('question.hint', 'Check the invariant carefully.')
            );

        // Complete the 2 practice questions correctly
        for ($i = 0; $i < 2; $i++) {
            $practiceAttempt->refresh();
            $this->actingAs($student)->post(route('attempts.answer', $practiceAttempt), [
                'question_id' => $practiceAttempt->current_question_id,
                'selected_option' => 'a',
                'response_time_seconds' => 10,
            ])->assertRedirect();
        }

        $practiceAttempt->refresh();
        $this->assertSame('completed', $practiceAttempt->status);
        $this->assertTrue($practiceAttempt->passed);

        // Practice mode NEVER issues a certificate
        $this->assertDatabaseMissing('certificates', ['attempt_id' => $practiceAttempt->id]);
    }

    public function test_official_runner_hides_hint_and_locked_exam_blocks_practice(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->practiceEnabled()->create([
            'status' => 'published',
        ]);
        Question::factory()->for($exam)->for($topic)->withHint('Secret clue')->create();

        $this->actingAs($student)->post(route('exams.start', $exam))->assertRedirect();
        $officialAttempt = ExamAttempt::where('user_id', $student->id)->where('is_practice', false)->firstOrFail();

        $this->actingAs($student)
            ->get(route('attempts.show', $officialAttempt))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('attempt.is_practice', false)
                ->where('question.hint', null)
            );

        // Exam with hide_results_until_close active cannot start practice
        $lockedExam = Exam::factory()->for($teacher, 'creator')->for($topic)
            ->hideResultsUntilClose()
            ->practiceEnabled()
            ->create(['status' => 'published']);
        Question::factory()->for($lockedExam)->for($topic)->create();

        $this->actingAs($student)
            ->post(route('exams.start', $lockedExam), ['practice' => true])
            ->assertRedirect()
            ->assertSessionHas('error');

        $this->assertDatabaseMissing('exam_attempts', [
            'exam_id' => $lockedExam->id,
            'user_id' => $student->id,
            'is_practice' => true,
        ]);
    }

    public function test_public_verify_page_resolves_valid_revoked_locked_and_missing_certificates(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create(['name' => 'Zayd Ali']);
        $topic = Topic::factory()->create();

        $openExam = Exam::factory()->for($teacher, 'creator')->for($topic)->create();
        $validCert = Certificate::factory()->create([
            'exam_id' => $openExam->id,
            'user_id' => $student->id,
            'recipient_name' => 'Zayd Ali',
        ]);

        $revokedCert = Certificate::factory()->revoked()->create([
            'exam_id' => $openExam->id,
            'user_id' => $student->id,
        ]);

        $lockedExam = Exam::factory()->for($teacher, 'creator')->for($topic)->hideResultsUntilClose()->create();
        $lockedCert = Certificate::factory()->create([
            'exam_id' => $lockedExam->id,
            'user_id' => $student->id,
        ]);

        $this->get(route('certificates.verify', ['code' => $validCert->certificate_code]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Certificates/Verify')
                ->where('lookupStatus', 'valid')
                ->where('certificate.recipient_name', 'Zayd Ali')
            );

        $this->get(route('certificates.verify', ['code' => $revokedCert->certificate_code]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('lookupStatus', 'revoked'));

        $this->get(route('certificates.verify', ['code' => $lockedCert->certificate_code]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('lookupStatus', 'locked'));

        $this->get(route('certificates.verify', ['code' => 'CERT-NONEXISTENT']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('lookupStatus', 'not_found'));
    }

    public function test_student_hub_displays_progress_attempts_certificates_and_mistake_bank_securely(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $otherStudent = User::factory()->student()->create();
        $topic = Topic::factory()->create(['name' => 'Linear Algebra']);

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->practiceEnabled()->create([
            'status' => 'published',
            'passing_theta' => -0.5,
        ]);
        $missedQ = Question::factory()->for($exam)->for($topic)->create([
            'stem' => 'What is the determinant of the identity matrix?',
            'correct_option' => 'a',
        ]);
        $correctQ = Question::factory()->for($exam)->for($topic)->create([
            'correct_option' => 'b',
        ]);

        $attempt = ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'is_practice' => false,
            'current_theta' => 0.9,
            'final_score' => 65.0,
            'passed' => true,
            'questions_answered' => 2,
            'correct_count' => 1,
        ]);

        AttemptAnswer::factory()->create([
            'attempt_id' => $attempt->id,
            'question_id' => $missedQ->id,
            'step_number' => 1,
            'selected_option' => 'c',
            'is_correct' => false,
        ]);
        AttemptAnswer::factory()->create([
            'attempt_id' => $attempt->id,
            'question_id' => $correctQ->id,
            'step_number' => 2,
            'selected_option' => 'b',
            'is_correct' => true,
        ]);

        app(AdaptiveEngineService::class)->finalizeAttempt($attempt, 'precision_reached');

        // Locked exam mistakes MUST NOT leak into student mistake bank before closes_at
        $lockedExam = Exam::factory()->for($teacher, 'creator')->for($topic)->hideResultsUntilClose()->create();
        $lockedQ = Question::factory()->for($lockedExam)->for($topic)->create(['stem' => 'Locked Secret Question']);
        $lockedAttempt = ExamAttempt::factory()->create([
            'exam_id' => $lockedExam->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'is_practice' => false,
        ]);
        AttemptAnswer::factory()->create([
            'attempt_id' => $lockedAttempt->id,
            'question_id' => $lockedQ->id,
            'is_correct' => false,
        ]);

        $this->actingAs($student)
            ->get(route('student.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Student/Index')
                ->where('stats.official_completed', 2)
                ->where('stats.certificates_count', 1)
                ->where('stats.total_mistakes_count', 1)
                ->has('thetaHistory', 1)
                ->has('attempts', 2)
                ->has('certificates', 1)
                ->has('mistakes', 1)
                ->where('mistakes.0.question_id', $missedQ->id)
            );

        // Toggle mastered & save study note for unlocked mistake
        $this->actingAs($student)
            ->post(route('student.mistakes.toggle', $missedQ))
            ->assertRedirect();

        $review = StudentMistakeReview::where('user_id', $student->id)
            ->where('question_id', $missedQ->id)
            ->firstOrFail();
        $this->assertNotNull($review->mastered_at);

        $this->actingAs($student)
            ->patch(route('student.mistakes.notes', $missedQ), ['notes' => 'det(I) = 1 always'])
            ->assertRedirect();

        $this->assertSame('det(I) = 1 always', $review->fresh()->notes);

        // Locked mistake & other student's mistake cannot be mutated (403)
        $this->actingAs($student)
            ->post(route('student.mistakes.toggle', $lockedQ))
            ->assertForbidden();

        $this->actingAs($otherStudent)
            ->post(route('student.mistakes.toggle', $missedQ))
            ->assertForbidden();
    }
}
