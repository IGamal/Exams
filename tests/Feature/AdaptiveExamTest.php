<?php

namespace Tests\Feature;

use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\Topic;
use App\Models\User;
use App\Services\AdaptiveEngineService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdaptiveExamTest extends TestCase
{
    use RefreshDatabase;

    private function createExamWithCalibratedBank(int $minQuestions = 3, int $maxQuestions = 6, float $targetSe = 0.55): array
    {
        $instructor = User::factory()->create(['role' => 'instructor']);
        $topic = Topic::create([
            'name' => 'Algorithms',
            'slug' => 'algorithms',
            'color' => '#4f46e5',
        ]);

        $exam = Exam::create([
            'topic_id' => $topic->id,
            'creator_id' => $instructor->id,
            'title' => 'Test Adaptive Exam',
            'slug' => 'test-adaptive-exam',
            'description' => 'Adaptive IRT test suite exam.',
            'status' => 'published',
            'adaptive_mode' => 'irt_3pl',
            'min_questions' => $minQuestions,
            'max_questions' => $maxQuestions,
            'target_se' => $targetSe,
            'initial_theta' => 0.0,
            'passing_theta' => 0.25,
            'time_limit_minutes' => 15,
            'show_feedback_immediately' => true,
        ]);

        $difficulties = [-2.0, -1.2, -0.5, 0.0, 0.6, 1.2, 1.8, 2.3];
        $questions = [];
        foreach ($difficulties as $idx => $b) {
            $questions[] = Question::create([
                'exam_id' => $exam->id,
                'topic_id' => $topic->id,
                'stem' => "Calibrated item #{$idx} at difficulty {$b}",
                'options' => [
                    ['id' => 'a', 'text' => 'Option A'],
                    ['id' => 'b', 'text' => 'Option B'],
                    ['id' => 'c', 'text' => 'Option C'],
                    ['id' => 'd', 'text' => 'Option D'],
                ],
                'correct_option' => 'a',
                'explanation' => 'Option A is correct.',
                'difficulty' => $b,
                'discrimination' => 1.6,
                'guessing' => 0.25,
                'is_active' => true,
            ]);
        }

        return [$instructor, $exam, $questions];
    }

    public function test_irt_engine_increases_theta_on_correct_and_decreases_on_incorrect(): void
    {
        [, $exam, $questions] = $this->createExamWithCalibratedBank();
        $student = User::factory()->create(['role' => 'student']);
        $engine = app(AdaptiveEngineService::class);

        $attempt = ExamAttempt::create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'status' => 'in_progress',
            'current_theta' => 0.0,
            'current_se' => 1.0,
            'started_at' => now(),
            'expires_at' => now()->addMinutes(15),
        ]);

        $firstQ = $engine->selectNextQuestion($attempt);
        $this->assertNotNull($firstQ);

        // Correct answer should raise theta
        $res1 = $engine->submitAnswer($attempt, $firstQ, 'a', 12);
        $this->assertGreaterThan(0.0, $res1['attempt']->current_theta);
        $this->assertLessThan(1.0, $res1['attempt']->current_se);

        // Incorrect answer on next harder item should lower theta
        $secondQ = $res1['next_question'];
        $this->assertNotNull($secondQ);
        $this->assertNotEquals($firstQ->id, $secondQ->id);

        $thetaBeforeMiss = $res1['attempt']->current_theta;
        $res2 = $engine->submitAnswer($res1['attempt'], $secondQ, 'b', 18);
        $this->assertLessThan($thetaBeforeMiss, $res2['attempt']->current_theta);
    }

    public function test_student_can_start_complete_and_view_results_of_adaptive_exam(): void
    {
        [, $exam] = $this->createExamWithCalibratedBank(minQuestions: 3, maxQuestions: 4, targetSe: 0.25);
        $student = User::factory()->create(['role' => 'student']);

        $this->actingAs($student)
            ->post(route('exams.start', $exam))
            ->assertRedirect();

        $attempt = ExamAttempt::where('user_id', $student->id)->firstOrFail();
        $this->assertEquals('in_progress', $attempt->status);
        $this->assertNotNull($attempt->current_question_id);

        $seenQuestionIds = [];

        for ($step = 0; $step < 4; $step++) {
            $attempt->refresh();
            $qid = $attempt->current_question_id;
            $this->assertNotContains($qid, $seenQuestionIds);
            $seenQuestionIds[] = $qid;

            $response = $this->actingAs($student)->post(route('attempts.answer', $attempt), [
                'question_id' => $qid,
                'selected_option' => 'a',
                'response_time_seconds' => 15,
            ]);

            $response->assertRedirect();
        }

        $attempt->refresh();
        $this->assertEquals('completed', $attempt->status);
        $this->assertEquals(4, $attempt->questions_answered);
        $this->assertEquals(4, $attempt->correct_count);
        $this->assertTrue($attempt->passed);
        $this->assertGreaterThan(50.0, $attempt->final_score);

        $this->actingAs($student)
            ->get(route('attempts.results', $attempt))
            ->assertOk();
    }

    public function test_authorization_prevents_students_from_studio_and_cross_user_attempt_access(): void
    {
        [, $exam] = $this->createExamWithCalibratedBank();
        $studentA = User::factory()->create(['role' => 'student']);
        $studentB = User::factory()->create(['role' => 'student']);

        $this->actingAs($studentA)->get(route('studio.index'))->assertForbidden();

        $this->actingAs($studentA)->post(route('exams.start', $exam));
        $attempt = ExamAttempt::where('user_id', $studentA->id)->firstOrFail();

        $this->actingAs($studentB)->get(route('attempts.show', $attempt))->assertForbidden();
        $this->actingAs($studentB)->post(route('attempts.answer', $attempt), [
            'question_id' => $attempt->current_question_id,
            'selected_option' => 'a',
        ])->assertForbidden();
    }

    public function test_instructor_can_create_exam_and_calibrated_question(): void
    {
        [$instructor] = $this->createExamWithCalibratedBank();

        $response = $this->actingAs($instructor)->post(route('studio.exams.store'), [
            'title' => 'Databases Adaptive Screening',
            'description' => 'Tests SQL and indexing mastery.',
            'status' => 'published',
            'adaptive_mode' => 'irt_3pl',
            'min_questions' => 5,
            'max_questions' => 10,
            'target_se' => 0.50,
            'initial_theta' => 0.0,
            'passing_theta' => 0.2,
            'time_limit_minutes' => 15,
            'show_feedback_immediately' => true,
        ]);

        $response->assertRedirect();
        $createdExam = Exam::where('title', 'Databases Adaptive Screening')->firstOrFail();

        $this->actingAs($instructor)->post(route('studio.questions.store', $createdExam), [
            'stem' => 'Which MySQL index structure does InnoDB use for B-Tree indexes?',
            'option_a' => 'B+Tree',
            'option_b' => 'Hash Trie',
            'option_c' => 'Skip Graph',
            'option_d' => 'LSM Ring',
            'correct_option' => 'a',
            'explanation' => 'InnoDB uses B+Trees for both clustered and secondary indexes.',
            'difficulty' => -0.5,
            'discrimination' => 1.5,
            'guessing' => 0.25,
            'is_active' => true,
        ])->assertRedirect();

        $this->assertDatabaseHas('questions', [
            'exam_id' => $createdExam->id,
            'correct_option' => 'a',
        ]);
    }

    public function test_student_can_answer_true_false_and_multi_select_questions_adaptively(): void
    {
        $instructor = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->create([
            'creator_id' => $instructor->id,
            'topic_id' => $topic->id,
            'status' => 'published',
            'min_questions' => 2,
            'max_questions' => 2,
            'target_se' => 0.25,
        ]);

        $tfQuestion = Question::factory()->trueFalse('a')->create([
            'exam_id' => $exam->id,
            'topic_id' => $topic->id,
            'difficulty' => 0.0,
            'discrimination' => 1.8,
        ]);

        $multiQuestion = Question::factory()->multiSelect('a,c')->withCodeSnippet('return $a + $b;')->create([
            'exam_id' => $exam->id,
            'topic_id' => $topic->id,
            'difficulty' => 0.4,
            'discrimination' => 1.5,
        ]);

        $this->actingAs($student)->post(route('exams.start', $exam))->assertRedirect();
        $attempt = ExamAttempt::where('user_id', $student->id)->where('exam_id', $exam->id)->firstOrFail();

        $firstQuestionId = $attempt->current_question_id;
        $payload = $firstQuestionId === $tfQuestion->id
            ? ['question_id' => $firstQuestionId, 'selected_option' => 'a']
            : ['question_id' => $firstQuestionId, 'selected_options' => ['c', 'a']];

        $this->actingAs($student)->post(route('attempts.answer', $attempt), $payload)->assertRedirect();

        $attempt->refresh();
        $this->assertSame(1, $attempt->correct_count);

        $secondQuestionId = $attempt->current_question_id;
        $secondPayload = $secondQuestionId === $multiQuestion->id
            ? ['question_id' => $secondQuestionId, 'selected_options' => ['a', 'c']]
            : ['question_id' => $secondQuestionId, 'selected_option' => 'a'];

        $this->actingAs($student)
            ->post(route('attempts.answer', $attempt), $secondPayload)
            ->assertRedirect(route('attempts.results', $attempt));

        $attempt->refresh();
        $this->assertSame('completed', $attempt->status);
        $this->assertSame(2, $attempt->correct_count);

        $this->actingAs($student)
            ->get(route('attempts.results', $attempt))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Exam/Results')
                ->has('review', 2)
            );
    }
}
