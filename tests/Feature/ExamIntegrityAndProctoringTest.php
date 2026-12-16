<?php

namespace Tests\Feature;

use App\Models\AttemptViolation;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ExamIntegrityAndProctoringTest extends TestCase
{
    use RefreshDatabase;

    public function test_pin_protected_exam_requires_valid_pin_and_hides_pin_from_model_json(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->withPin('9042')->create([
            'status' => 'published',
        ]);
        Question::factory()->for($exam)->for($topic)->create();

        $this->assertArrayNotHasKey('access_pin', $exam->toArray());

        $this->actingAs($student)
            ->get(route('exams.take', $exam))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Exam/AccessPin')
                ->where('exam.id', $exam->id)
            );

        $this->actingAs($student)
            ->from(route('exams.take', $exam))
            ->post(route('exams.start', $exam), [
                'access_pin' => '0000',
            ])
            ->assertRedirect()
            ->assertSessionHasErrors('access_pin');

        $this->assertDatabaseCount('exam_attempts', 0);

        $response = $this->actingAs($student)
            ->post(route('exams.start', $exam), [
                'access_pin' => '9042',
            ]);

        $attempt = ExamAttempt::where('exam_id', $exam->id)->where('user_id', $student->id)->firstOrFail();
        $response->assertRedirect(route('attempts.show', $attempt));
        $this->assertArrayNotHasKey('active_session_token', $attempt->toArray());
    }

    public function test_deterministic_option_shuffling_is_stable_within_an_attempt(): void
    {
        $teacher = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();
        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'shuffle_options' => true,
        ]);

        $question = Question::factory()->for($exam)->for($topic)->create([
            'question_type' => 'mcq',
            'options' => [
                ['id' => 'a', 'text' => 'Alpha'],
                ['id' => 'b', 'text' => 'Beta'],
                ['id' => 'c', 'text' => 'Gamma'],
                ['id' => 'd', 'text' => 'Delta'],
            ],
            'correct_option' => 'a',
        ]);

        $firstPayload = $question->toRunnerPayload(101, true);
        $repeatPayload = $question->toRunnerPayload(101, true);

        $this->assertSame($firstPayload['options'], $repeatPayload['options']);
        $this->assertCount(4, $firstPayload['options']);
        $this->assertEqualsCanonicalizing(
            ['a', 'b', 'c', 'd'],
            collect($firstPayload['options'])->pluck('id')->all()
        );
    }

    public function test_active_session_lock_blocks_second_session_until_teacher_unlocks(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'status' => 'published',
        ]);
        $question = Question::factory()->for($exam)->for($topic)->create();

        $attempt = ExamAttempt::factory()->inProgress()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'current_question_id' => $question->id,
            'active_session_token' => 'existing-device-lock-token',
        ]);

        // Different browser session without matching session token gets blocked
        $this->actingAs($student)
            ->get(route('attempts.show', $attempt))
            ->assertRedirect(route('home'))
            ->assertSessionHas('error');

        $this->actingAs($student)
            ->postJson(route('attempts.heartbeat', $attempt))
            ->assertStatus(409)
            ->assertJsonPath('status', 'session_locked');

        // Teacher unlocks session from Live Sessions
        $this->actingAs($teacher)
            ->post(route('studio.attempts.unlock', $attempt))
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertNull($attempt->fresh()->active_session_token);

        // Student can now resume and claim new session lock
        $this->actingAs($student)
            ->get(route('attempts.show', $attempt))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Exam/Runner'));

        $this->assertNotNull($attempt->fresh()->active_session_token);
    }

    public function test_proctoring_violations_increment_and_auto_terminate_at_max_limit(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->proctored(2, true)->create([
            'status' => 'published',
        ]);
        $question = Question::factory()->for($exam)->for($topic)->create();

        $attempt = ExamAttempt::factory()->inProgress()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'current_question_id' => $question->id,
            'violations_count' => 0,
        ]);

        $this->actingAs($student)
            ->postJson(route('attempts.violation', $attempt), [
                'type' => 'tab_switch',
                'details' => 'Switched browser tab',
            ])
            ->assertOk()
            ->assertJson([
                'violations_count' => 1,
                'max_violations' => 2,
                'terminated' => false,
            ]);

        $this->assertSame('in_progress', $attempt->fresh()->status);

        $this->actingAs($student)
            ->postJson(route('attempts.violation', $attempt), [
                'type' => 'copy_paste',
                'details' => 'Attempted Ctrl+C',
            ])
            ->assertOk()
            ->assertJson([
                'violations_count' => 2,
                'max_violations' => 2,
                'terminated' => true,
            ]);

        $attempt->refresh();
        $this->assertSame('completed', $attempt->status);
        $this->assertSame('proctoring_violation', $attempt->termination_reason);
        $this->assertSame(2, $attempt->violations_count);
        $this->assertDatabaseCount('attempt_violations', 2);

        $factoryViolation = AttemptViolation::factory()->for($attempt, 'attempt')->create();
        $this->assertSame($attempt->id, $factoryViolation->attempt_id);
    }

    public function test_heartbeat_updates_timestamp_and_returns_remaining_seconds(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'status' => 'published',
        ]);
        $question = Question::factory()->for($exam)->for($topic)->create();

        $attempt = ExamAttempt::factory()->inProgress()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'current_question_id' => $question->id,
            'last_heartbeat_at' => null,
            'expires_at' => now()->addMinutes(12),
        ]);

        $this->actingAs($student)
            ->postJson(route('attempts.heartbeat', $attempt))
            ->assertOk()
            ->assertJsonPath('status', 'in_progress')
            ->assertJsonPath('violations_count', 0);

        $this->assertNotNull($attempt->fresh()->last_heartbeat_at);
    }

    public function test_results_hidden_until_close_masks_student_score_while_allowing_creator_and_post_close_view(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->hideResultsUntilClose()->create([
            'status' => 'published',
            'closes_at' => now()->addDays(3),
        ]);

        $attempt = ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'final_score' => 88.5,
            'current_theta' => 1.250,
            'passed' => true,
        ]);

        // Student sees deferred lock screen with masked scores
        $this->actingAs($student)
            ->get(route('attempts.results', $attempt))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Exam/Results')
                ->where('resultsHidden', true)
                ->where('attempt.final_score', null)
                ->where('attempt.current_theta', null)
                ->where('attempt.passed', null)
                ->has('review', 0)
                ->has('trajectory', 0)
                ->has('topicBreakdown', 0)
            );

        // Exam creator always sees full results
        $this->actingAs($teacher)
            ->get(route('attempts.results', $attempt))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Exam/Results')
                ->where('resultsHidden', false)
                ->where('attempt.final_score', 88.5)
            );

        // Once closing window passes, student sees unlocked score
        $exam->update(['closes_at' => now()->subMinute()]);

        $this->actingAs($student)
            ->get(route('attempts.results', $attempt))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Exam/Results')
                ->where('resultsHidden', false)
                ->where('attempt.final_score', 88.5)
            );
    }
}
