<?php

namespace Tests\Feature;

use App\Models\AttemptAnswer;
use App\Models\Certificate;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\ExamStudentAccommodation;
use App\Models\Question;
use App\Models\Topic;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\AdaptiveEngineService;
use App\Services\DocumentTextExtractor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;
use ZipArchive;

class TeacherPortalUpgradesTest extends TestCase
{
    use RefreshDatabase;

    public function test_selection_strategies_content_blueprinting_and_tif_gap_profile(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topicA = Topic::factory()->create(['name' => 'Algorithms']);
        $topicB = Topic::factory()->create(['name' => 'Databases']);

        $this->actingAs($teacher)->post(route('studio.exams.store'), [
            'title' => 'Blueprinted Randomesque Assessment',
            'topic_id' => $topicA->id,
            'description' => 'Verifies Top-K randomesque selection, content blueprint quotas, and TIF profile.',
            'status' => 'published',
            'visibility' => Exam::VISIBILITY_PUBLIC,
            'adaptive_mode' => 'irt_3pl',
            'selection_strategy' => Exam::SELECTION_RANDOMESQUE,
            'randomesque_k' => 4,
            'content_blueprint' => [
                ['topic_id' => $topicA->id, 'weight_percent' => 60, 'min_items' => 2, 'max_items' => 3],
                ['topic_id' => $topicB->id, 'weight_percent' => 40, 'min_items' => 2, 'max_items' => 2],
            ],
            'min_questions' => 4,
            'max_questions' => 5,
            'target_se' => 0.35,
            'initial_theta' => 0.0,
            'passing_theta' => 0.25,
            'time_limit_minutes' => 20,
            'show_feedback_immediately' => true,
        ])->assertRedirect();

        $exam = Exam::where('title', 'Blueprinted Randomesque Assessment')->firstOrFail();
        $this->assertSame(Exam::SELECTION_RANDOMESQUE, $exam->selection_strategy);
        $this->assertSame(4, $exam->randomesque_k);
        $this->assertCount(2, $exam->content_blueprint);

        // Seed only 3 items in Topic A (intermediate) and 3 in Topic B (advanced) to trigger Foundational/Expert TIF gaps
        Question::factory()->count(3)->for($exam)->for($topicA)->create(['difficulty' => -0.2, 'discrimination' => 1.5]);
        Question::factory()->count(3)->for($exam)->for($topicB)->create(['difficulty' => 0.6, 'discrimination' => 1.5]);

        $engine = app(AdaptiveEngineService::class);
        $tif = $engine->computeTestInformationProfile($exam);
        $this->assertCount(25, $tif['curve']);
        $this->assertSame(6, $tif['active_count']);
        $gapCodes = collect($tif['gaps'])->pluck('code')->all();
        $this->assertContains('low_foundational', $gapCodes);
        $this->assertContains('low_expert', $gapCodes);

        // ExamDetail page exposes tifProfile & psychometric settings
        $this->actingAs($teacher)
            ->get(route('studio.exams.show', $exam))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/ExamDetail')
                ->where('exam.selection_strategy', Exam::SELECTION_RANDOMESQUE)
                ->where('exam.randomesque_k', 4)
                ->has('tifProfile.curve', 25)
            );

        // Switch to Pure Random Subset (10 of 15) and verify blueprint max_items is respected across a full run
        $randomExam = Exam::factory()->for($teacher, 'creator')->for($topicA)->randomSubset()->withBlueprint([
            ['topic_id' => $topicA->id, 'weight_percent' => 60, 'min_items' => 6, 'max_items' => 6],
            ['topic_id' => $topicB->id, 'weight_percent' => 40, 'min_items' => 4, 'max_items' => 4],
        ])->create([
            'min_questions' => 10,
            'max_questions' => 10,
            'target_se' => 0.15,
        ]);
        Question::factory()->count(9)->for($randomExam)->for($topicA)->create();
        Question::factory()->count(6)->for($randomExam)->for($topicB)->create();

        $attempt = ExamAttempt::create([
            'exam_id' => $randomExam->id,
            'user_id' => $student->id,
            'status' => 'in_progress',
            'current_theta' => 0.0,
            'current_se' => 1.0,
            'started_at' => now(),
            'expires_at' => now()->addMinutes(20),
        ]);

        $topicCounts = [$topicA->id => 0, $topicB->id => 0];
        for ($i = 0; $i < 10; $i++) {
            $next = $engine->selectNextQuestion($attempt);
            $this->assertNotNull($next);
            $topicCounts[$next->topic_id]++;
            $res = $engine->submitAnswer($attempt, $next, $next->correct_option, 10);
            $attempt = $res['attempt'];
        }

        $this->assertSame(6, $topicCounts[$topicA->id]);
        $this->assertSame(4, $topicCounts[$topicB->id]);
    }

    public function test_essay_question_workflow_holds_certificate_and_recalculates_upon_grading(): void
    {
        $teacher = User::factory()->instructor()->create();
        $otherTeacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'status' => 'published',
            'min_questions' => 1,
            'max_questions' => 1,
            'passing_theta' => 0.2,
            'initial_theta' => 0.0,
        ]);

        // Author essay question via StudioController
        $this->actingAs($teacher)->post(route('studio.questions.store', $exam), [
            'topic_id' => $topic->id,
            'question_type' => 'essay',
            'stem' => 'Explain why Dijkstra fails on graphs with negative edge weights.',
            'essay_rubric' => 'Explain greedy relaxation invariant and give a negative edge counterexample.',
            'essay_max_points' => 10,
            'essay_pass_threshold' => 60,
            'essay_sample_answer' => 'Greedy selection assumes settled distances cannot decrease later via negative edges.',
            'difficulty' => 0.8,
            'discrimination' => 1.5,
            'guessing' => 0.0,
            'is_active' => true,
        ])->assertRedirect();

        $essayQuestion = $exam->questions()->firstOrFail();
        $this->assertSame('essay', $essayQuestion->question_type);
        $this->assertSame(10.0, $essayQuestion->essayMaxPoints());

        // Student starts and submits essay answer
        $this->actingAs($student)->post(route('exams.start', $exam))->assertRedirect();
        $attempt = ExamAttempt::where('user_id', $student->id)->where('exam_id', $exam->id)->firstOrFail();

        $this->actingAs($student)->post(route('attempts.answer', $attempt), [
            'question_id' => $essayQuestion->id,
            'selected_option' => 'Dijkstra settles the minimum-distance vertex greedily, assuming distances never decrease. A negative edge reachable later breaks this greedy relaxation invariant.',
            'response_time_seconds' => 45,
        ])->assertRedirect(route('attempts.results', $attempt));

        $attempt->refresh();
        $answer = $attempt->answers()->firstOrFail();
        $this->assertSame('pending', $answer->grading_status);
        $this->assertFalse($answer->is_correct);
        $this->assertTrue($attempt->hasPendingGrading());
        $this->assertSame(0, Certificate::where('attempt_id', $attempt->id)->count());

        // Unrelated teacher cannot suggest or grade
        $this->actingAs($otherTeacher)
            ->postJson(route('studio.grading.ai-suggest', $answer))
            ->assertForbidden();
        $this->actingAs($otherTeacher)
            ->patch(route('studio.grading.grade', $answer), ['awarded_points' => 8])
            ->assertForbidden();

        // Owner sees essay in Grading Queue tab
        $this->actingAs($teacher)
            ->get(route('teacher.section', 'grading'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/Index')
                ->where('initialTab', 'grading')
                ->has('gradingQueue', 1)
                ->where('gradingQueue.0.id', $answer->id)
            );

        // Owner requests AI grade suggestion (uses local rubric fallback when GEMINI_API_KEY is unset)
        config(['services.gemini.key' => '']);
        $aiRes = $this->actingAs($teacher)
            ->postJson(route('studio.grading.ai-suggest', $answer), ['language' => 'en'])
            ->assertOk()
            ->assertJsonStructure(['ok', 'suggested_points', 'max_points', 'passed', 'feedback', 'provider']);
        $this->assertTrue($aiRes->json('ok'));

        // Owner submits final grade (9/10 -> >= 60% -> IRT correct -> theta increases -> passes & issues certificate)
        $this->actingAs($teacher)
            ->patch(route('studio.grading.grade', $answer), [
                'awarded_points' => 9.0,
                'grader_feedback' => 'Excellent explanation of the greedy invariant.',
            ])
            ->assertRedirect();

        $answer->refresh();
        $attempt->refresh();
        $this->assertSame('graded', $answer->grading_status);
        $this->assertTrue($answer->is_correct);
        $this->assertSame(9.0, $answer->awarded_points);
        $this->assertSame($teacher->id, $answer->graded_by);
        $this->assertGreaterThan(0.2, $attempt->current_theta);
        $this->assertTrue($attempt->passed);
        $this->assertSame(1, Certificate::where('attempt_id', $attempt->id)->count());
        $this->assertTrue(
            UserNotification::where('user_id', $student->id)->where('type', 'essay_graded')->exists()
        );
    }

    public function test_individual_student_accommodations_override_time_attempts_and_deadline(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'status' => 'published',
            'time_limit_minutes' => 20,
            'max_attempts' => 1,
            'closes_at' => now()->subHour(), // Globally closed
            'min_questions' => 1,
            'max_questions' => 1,
        ]);
        Question::factory()->count(2)->for($exam)->for($topic)->create();

        // Without accommodation, student is blocked by global close date
        $this->actingAs($student)
            ->post(route('exams.start', $exam))
            ->assertRedirect()
            ->assertSessionHas('error');
        $this->assertSame(0, ExamAttempt::where('user_id', $student->id)->count());

        // Teacher grants personal accommodation: 1.5x time + 10 flat min (= 40 min), +1 extra attempt, extended closing date
        $customDeadline = now()->addDays(2)->format('Y-m-d H:i:s');
        $this->actingAs($teacher)
            ->post(route('studio.exams.accommodations.store', $exam), [
                'user_id' => $student->id,
                'time_multiplier' => 1.5,
                'extra_minutes' => 10,
                'extra_attempts' => 1,
                'custom_closes_at' => $customDeadline,
                'notes' => 'Approved medical makeup and extra time.',
            ])
            ->assertRedirect();

        $accommodation = ExamStudentAccommodation::where('exam_id', $exam->id)
            ->where('user_id', $student->id)
            ->firstOrFail();
        $this->assertSame(40, $accommodation->effectiveTimeLimitMinutes(20));

        // Student sees accommodation badge & effective 40m limit on Dashboard
        $this->actingAs($student)
            ->get(route('home'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('exams.0.time_limit_minutes', 40)
                ->where('exams.0.max_attempts', 2)
                ->where('exams.0.schedule_status', 'open')
            );

        // Student starts 1st attempt despite global closes_at, receives ~40 min timer
        $this->actingAs($student)->post(route('exams.start', $exam))->assertRedirect();
        $attempt1 = ExamAttempt::where('user_id', $student->id)->latest('id')->firstOrFail();
        $minutesGranted = (int) round($attempt1->started_at->diffInMinutes($attempt1->expires_at));
        $this->assertSame(40, $minutesGranted);

        // Finish 1st attempt -> student is allowed a 2nd attempt because extra_attempts = 1
        app(AdaptiveEngineService::class)->finalizeAttempt($attempt1, 'manual_submit');

        $this->actingAs($student)->post(route('exams.start', $exam))->assertRedirect();
        $this->assertSame(2, ExamAttempt::where('user_id', $student->id)->count());

        // Teacher removes accommodation cleanly
        $this->actingAs($teacher)
            ->delete(route('studio.exams.accommodations.destroy', [$exam, $accommodation]))
            ->assertRedirect();
        $this->assertDatabaseMissing('exam_student_accommodations', ['id' => $accommodation->id]);
    }

    public function test_diagnostics_distractor_analysis_point_biserial_and_bulk_auto_calibration(): void
    {
        $teacher = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();
        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'adaptive_mode' => 'irt_3pl',
        ]);

        // High difficulty b = 2.2 (expected ~26% with c=0.25), yet 7/8 answer correctly (empirical 87.5%)
        $question = Question::factory()->for($exam)->for($topic)->create([
            'question_type' => 'mcq',
            'correct_option' => 'a',
            'difficulty' => 2.20,
            'discrimination' => 1.50,
            'guessing' => 0.25,
        ]);

        for ($i = 0; $i < 8; $i++) {
            $student = User::factory()->student()->create();
            $attempt = ExamAttempt::factory()->for($exam)->for($student)->create([
                'current_theta' => -0.5 + ($i * 0.3),
            ]);
            AttemptAnswer::factory()->for($attempt, 'attempt')->for($question)->create([
                'step_number' => 1,
                'selected_option' => $i === 0 ? 'b' : 'a',
                'is_correct' => $i !== 0,
                'grading_status' => 'auto',
            ]);
        }

        // Verify Diagnostics tab exposes distractors (option c & d non_functioning), point_biserial, and miscalibrated flag
        $this->actingAs($teacher)
            ->get(route('teacher.section', 'diagnostics'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/Index')
                ->where('initialTab', 'diagnostics')
                ->where('questionBank.0.id', $question->id)
                ->where('questionBank.0.distractors.0.id', 'a')
                ->where('questionBank.0.distractors.0.count', 7)
                ->where('questionBank.0.distractors.3.non_functioning', true)
                ->where('questionBank.0.point_biserial', fn ($v) => is_numeric($v))
            );

        // Bulk Auto-Calibrate updates miscalibrated item difficulty in one click
        $this->actingAs($teacher)
            ->post(route('studio.diagnostics.bulk-calibrate'))
            ->assertRedirect()
            ->assertSessionHas('success');

        $question->refresh();
        $this->assertLessThan(0.0, $question->difficulty);
    }

    public function test_document_text_extractor_handles_docx_and_pdf_and_ai_generator_accepts_them(): void
    {
        $extractor = app(DocumentTextExtractor::class);

        // 1. Create a genuine temporary DOCX zip archive
        $docxPath = tempnam(sys_get_temp_dir(), 'docx_test_').'.docx';
        $zip = new ZipArchive;
        $this->assertTrue($zip->open($docxPath, ZipArchive::CREATE | ZipArchive::OVERWRITE));
        $zip->addFromString(
            'word/document.xml',
            '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Binary search runs in logarithmic time O(log n) on sorted arrays.</w:t></w:r></w:p></w:body></w:document>'
        );
        $zip->close();

        $docxText = $extractor->extractFromPath($docxPath, 'docx');
        $this->assertStringContainsString('Binary search runs in logarithmic time', $docxText);

        // 2. Create a genuine minimal PDF with FlateDecode compressed text stream
        $pdfPath = tempnam(sys_get_temp_dir(), 'pdf_test_').'.pdf';
        $streamBody = "BT\n/F1 12 Tf\n(Consistent hashing minimizes key remapping across cache nodes.) Tj\nET";
        $compressed = gzcompress($streamBody);
        $pdfBytes = "%PDF-1.4\n1 0 obj\n<< /Filter /FlateDecode /Length ".strlen($compressed)." >>\nstream\n{$compressed}\nendstream\nendobj\n%%EOF";
        file_put_contents($pdfPath, $pdfBytes);

        $pdfText = $extractor->extractFromPath($pdfPath, 'pdf');
        $this->assertStringContainsString('Consistent hashing minimizes key remapping', $pdfText);

        // 3. Test AI Question Generator endpoint accepting the DOCX upload and generating an essay draft
        $teacher = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();
        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create();
        config(['services.gemini.key' => '']);

        $uploadedDocx = new UploadedFile(
            $docxPath,
            'lesson-notes.docx',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            null,
            true
        );

        $response = $this->actingAs($teacher)->post(route('studio.questions.ai-generate', $exam), [
            'topic' => 'Binary Search',
            'source_file' => $uploadedDocx,
            'question_types' => ['mcq', 'essay'],
            'count' => 2,
            'language' => 'en',
        ]);

        $response->assertOk()->assertJsonPath('ok', true);
        $types = collect($response->json('drafts'))->pluck('question_type')->all();
        $this->assertContains('essay', $types);

        @unlink($docxPath);
        @unlink($pdfPath);
    }

    public function test_printable_exam_json_backup_export_and_ai_attempt_study_summary(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $outsider = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->randomesque(3)->create([
            'title' => 'Exportable Psychometric Exam',
        ]);
        $questions = Question::factory()->count(3)->for($exam)->for($topic)->create();

        // Printable paper exam page
        $this->actingAs($teacher)
            ->get(route('studio.exams.printable', $exam))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/ExamPrintable')
                ->where('exam.id', $exam->id)
                ->has('questions', 3)
            );

        // JSON backup download
        $jsonResp = $this->actingAs($teacher)
            ->get(route('studio.exams.export-json', $exam))
            ->assertOk();

        $this->assertStringContainsString('attachment;', (string) $jsonResp->headers->get('Content-Disposition'));
        $decoded = json_decode((string) $jsonResp->getContent(), true);
        $this->assertSame('1.0', $decoded['schema_version']);
        $this->assertSame('Exportable Psychometric Exam', $decoded['exam']['title']);
        $this->assertCount(3, $decoded['questions']);

        // Completed attempt AI Study Summary
        $attempt = ExamAttempt::factory()->for($exam)->for($student)->create([
            'status' => 'completed',
            'current_theta' => 0.75,
            'final_score' => 62.5,
            'passed' => true,
        ]);
        AttemptAnswer::factory()->for($attempt, 'attempt')->for($questions->first())->create([
            'step_number' => 1,
            'is_correct' => true,
        ]);

        config(['services.gemini.key' => '']);

        // Outsider cannot generate study summary for another student's attempt
        $this->actingAs($outsider)
            ->postJson(route('attempts.ai-summary', $attempt), ['locale' => 'ar'])
            ->assertForbidden();

        // Student generates localized Arabic AI study summary and persists it on the attempt
        $summaryResp = $this->actingAs($student)
            ->postJson(route('attempts.ai-summary', $attempt), ['locale' => 'ar'])
            ->assertOk()
            ->assertJsonStructure([
                'ok',
                'ai_summary' => ['headline', 'summary', 'strengths', 'focus_areas', 'recommendations', 'provider'],
                'generated_at',
            ]);

        $this->assertTrue($summaryResp->json('ok'));
        $attempt->refresh();
        $this->assertIsArray($attempt->ai_summary);
        $this->assertNotNull($attempt->ai_summary_generated_at);
    }
}
