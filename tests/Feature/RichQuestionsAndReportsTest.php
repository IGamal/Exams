<?php

namespace Tests\Feature;

use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\QuestionReport;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class RichQuestionsAndReportsTest extends TestCase
{
    use RefreshDatabase;

    public function test_teacher_can_create_all_rich_question_types_with_audio_attachment(): void
    {
        Storage::fake('public');

        $teacher = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();
        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create();

        $audioFile = UploadedFile::fake()->create('listening.mp3', 120, 'audio/mpeg');

        // Numeric with audio clip
        $this->actingAs($teacher)
            ->post(route('studio.questions.store', $exam), [
                'topic_id' => $topic->id,
                'question_type' => 'numeric',
                'stem' => 'Compute $\int_0^1 2x\,dx$ plus $2.5$:',
                'audio' => $audioFile,
                'expected_number' => 3.5,
                'numeric_tolerance' => 0.05,
                'numeric_unit' => 'units',
                'difficulty' => 0.0,
                'discrimination' => 1.4,
                'guessing' => 0.0,
                'is_active' => true,
            ])
            ->assertRedirect();

        // Short Answer
        $this->actingAs($teacher)
            ->post(route('studio.questions.store', $exam), [
                'topic_id' => $topic->id,
                'question_type' => 'short_answer',
                'stem' => 'Name the protocol used for encrypted HTTP.',
                'accepted_answers' => "HTTPS\nHTTP over TLS",
                'case_sensitive' => false,
                'difficulty' => 0.2,
                'discrimination' => 1.3,
                'guessing' => 0.0,
                'is_active' => true,
            ])
            ->assertRedirect();

        // Ordering
        $this->actingAs($teacher)
            ->post(route('studio.questions.store', $exam), [
                'topic_id' => $topic->id,
                'question_type' => 'ordering',
                'stem' => 'Order the HTTP request lifecycle.',
                'ordering_items' => ['DNS Lookup', 'TCP Handshake', 'TLS Negotiation', 'HTTP GET'],
                'difficulty' => 0.4,
                'discrimination' => 1.5,
                'guessing' => 0.05,
                'is_active' => true,
            ])
            ->assertRedirect();

        // Matching
        $this->actingAs($teacher)
            ->post(route('studio.questions.store', $exam), [
                'topic_id' => $topic->id,
                'question_type' => 'matching',
                'stem' => 'Match HTTP status code to meaning.',
                'matching_pairs' => [
                    ['left' => '200', 'right' => 'OK'],
                    ['left' => '404', 'right' => 'Not Found'],
                ],
                'difficulty' => 0.5,
                'discrimination' => 1.4,
                'guessing' => 0.1,
                'is_active' => true,
            ])
            ->assertRedirect();

        $numericQ = Question::where('exam_id', $exam->id)->where('question_type', 'numeric')->firstOrFail();
        $this->assertNotNull($numericQ->audio_path);
        Storage::disk('public')->assertExists($numericQ->audio_path);
        $this->assertTrue($numericQ->isCorrectSelection('3.52'));
        $this->assertTrue($numericQ->isCorrectSelection('٣٫٥'));
        $this->assertFalse($numericQ->isCorrectSelection('4.0'));

        $shortQ = Question::where('exam_id', $exam->id)->where('question_type', 'short_answer')->firstOrFail();
        $this->assertTrue($shortQ->isCorrectSelection('https'));
        $this->assertTrue($shortQ->isCorrectSelection('http over tls'));
        $this->assertFalse($shortQ->isCorrectSelection('ftp'));

        $orderQ = Question::where('exam_id', $exam->id)->where('question_type', 'ordering')->firstOrFail();
        $this->assertSame('1,2,3,4', $orderQ->correct_option);
        $this->assertTrue($orderQ->isCorrectSelection('1,2,3,4'));
        $this->assertFalse($orderQ->isCorrectSelection('4,3,2,1'));
        // Runner shuffles ordering options away from identical canonical sequence
        $runnerPayload = $orderQ->toRunnerPayload(77, false);
        $this->assertCount(4, $runnerPayload['options']);
        $this->assertNotSame(['1', '2', '3', '4'], collect($runnerPayload['options'])->pluck('id')->all());

        $matchQ = Question::where('exam_id', $exam->id)->where('question_type', 'matching')->firstOrFail();
        $this->assertSame('1:r1,2:r2', $matchQ->correct_option);
        $this->assertTrue($matchQ->isCorrectSelection(['2:r2', '1:r1']));
        $this->assertFalse($matchQ->isCorrectSelection(['1:r2', '2:r1']));
    }

    public function test_candidate_can_submit_numeric_and_matching_answers_through_adaptive_runner(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'status' => 'published',
            'min_questions' => 1,
            'max_questions' => 2,
        ]);

        $numericQ = Question::factory()->for($exam)->for($topic)->numeric(12.5, 0.25, 'm/s')->create([
            'difficulty' => 0.0,
        ]);

        $attempt = ExamAttempt::factory()->inProgress()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'current_question_id' => $numericQ->id,
        ]);

        $this->actingAs($student)
            ->post(route('attempts.answer', $attempt), [
                'question_id' => $numericQ->id,
                'selected_option' => '١٢٫٦',
                'response_time_seconds' => 18,
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('attempt_answers', [
            'attempt_id' => $attempt->id,
            'question_id' => $numericQ->id,
            'selected_option' => '12.6',
            'is_correct' => 1,
        ]);

        // Verify matching submission via HTTP array payload & adaptive engine
        $matchingQ = Question::factory()->for($exam)->for($topic)->matching()->create();
        $nextAttempt = ExamAttempt::factory()->inProgress()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'current_question_id' => $matchingQ->id,
        ]);

        $this->actingAs($student)
            ->post(route('attempts.answer', $nextAttempt), [
                'question_id' => $matchingQ->id,
                'selected_options' => ['1:r1', '2:r2', '3:r3'],
                'response_time_seconds' => 25,
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('attempt_answers', [
            'attempt_id' => $nextAttempt->id,
            'question_id' => $matchingQ->id,
            'selected_option' => '1:r1,2:r2,3:r3',
            'is_correct' => 1,
        ]);
    }

    public function test_student_can_report_question_issue_and_only_exam_owner_can_moderate_it(): void
    {
        $teacher = User::factory()->instructor()->create();
        $otherTeacher = User::factory()->instructor()->create();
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
        ]);

        $this->actingAs($student)
            ->postJson(route('attempts.report-question', $attempt), [
                'question_id' => $question->id,
                'reason' => 'wrong_answer',
                'notes' => 'Option B also appears valid for negative n.',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true);

        $report = QuestionReport::query()->firstOrFail();
        $this->assertSame('open', $report->status);
        $this->assertSame($question->id, $report->question_id);

        // Unrelated teacher cannot resolve another teacher's report
        $this->actingAs($otherTeacher)
            ->patch(route('studio.reports.resolve', $report), [
                'status' => 'resolved',
                'resolution_note' => 'Unauthorized attempt',
            ])
            ->assertForbidden();

        // Owner sees the report in /teacher/reports and resolves it
        $this->actingAs($teacher)
            ->get(route('teacher.section', ['tab' => 'reports']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/Index')
                ->where('initialTab', 'reports')
                ->has('questionReports', 1)
            );

        $this->actingAs($teacher)
            ->patch(route('studio.reports.resolve', $report), [
                'status' => 'resolved',
                'resolution_note' => 'Clarified positive integer constraint in question stem.',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $report->refresh();
        $this->assertSame('resolved', $report->status);
        $this->assertSame($teacher->id, $report->resolved_by);
        $this->assertNotNull($report->resolved_at);

        // Factory resolved state + dismissing an open report via endpoint
        $resolvedSample = QuestionReport::factory()->resolved()->create([
            'question_id' => $question->id,
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'resolved_by' => $teacher->id,
        ]);
        $this->assertSame('resolved', $resolvedSample->status);

        $openToDismiss = QuestionReport::factory()->create([
            'question_id' => $question->id,
            'exam_id' => $exam->id,
            'user_id' => $student->id,
        ]);

        $this->actingAs($teacher)
            ->patch(route('studio.reports.resolve', $openToDismiss), [
                'status' => 'dismissed',
                'resolution_note' => 'Verified with curriculum team; no change needed.',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame('dismissed', $openToDismiss->fresh()->status);
    }
}
