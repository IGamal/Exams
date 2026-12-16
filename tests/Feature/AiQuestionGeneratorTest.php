<?php

namespace Tests\Feature;

use App\Models\Exam;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AiQuestionGeneratorTest extends TestCase
{
    use RefreshDatabase;

    public function test_teacher_can_generate_draft_questions_from_lesson_file_and_approve_them(): void
    {
        config(['services.gemini.key' => '']);

        $teacher = User::factory()->instructor()->create();
        $outsider = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'title' => 'Algorithms & Sorting Lab',
        ]);

        $lessonFile = UploadedFile::fake()->createWithContent(
            'sorting-notes.txt',
            "Merge sort divides the array into halves and merges them in O(n log n) time.\nBinary search operates on sorted collections in O(log n) worst-case steps and requires 2 pointers."
        );

        // Unauthorized instructor cannot generate
        $this->actingAs($outsider)
            ->postJson(route('studio.questions.ai-generate', $exam), [
                'topic' => 'Sorting Algorithms',
                'count' => 3,
            ])
            ->assertForbidden();

        // Local synthesizer generates structured drafts with IRT parameters
        $response = $this->actingAs($teacher)
            ->postJson(route('studio.questions.ai-generate', $exam), [
                'topic' => 'Sorting Algorithms',
                'source_file' => $lessonFile,
                'question_type' => 'mixed',
                'count' => 4,
                'difficulty_profile' => 'adaptive_mix',
                'language' => 'en',
            ]);

        $response->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('provider', 'local_synthesizer')
            ->assertJsonCount(4, 'drafts');

        $drafts = $response->json('drafts');
        $this->assertArrayHasKey('difficulty', $drafts[0]);
        $this->assertArrayHasKey('discrimination', $drafts[0]);

        // Teacher approves reviewed drafts with 1 click
        $this->actingAs($teacher)
            ->post(route('studio.questions.ai-approve', $exam), [
                'questions' => [
                    [
                        ...$drafts[0],
                        'is_shared' => true,
                    ],
                    [
                        ...$drafts[1],
                        'is_shared' => false,
                    ],
                ],
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseCount('questions', 2);
        $this->assertDatabaseHas('questions', [
            'exam_id' => $exam->id,
            'stem' => $drafts[0]['stem'],
            'is_shared' => 1,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $teacher->id,
            'action' => 'exam.ai_questions_approved',
            'target_id' => $exam->id,
        ]);
    }

    public function test_ai_generator_uses_gemini_api_when_configured(): void
    {
        config([
            'services.gemini.key' => 'test-gemini-key',
            'services.gemini.model' => 'gemini-2.5-flash',
        ]);

        Http::preventStrayRequests();
        Http::fake([
            'https://generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                [
                                    'text' => json_encode([
                                        [
                                            'question_type' => 'mcq',
                                            'stem' => 'What is the worst-case complexity of QuickSort?',
                                            'option_a' => 'O(n^2)',
                                            'option_b' => 'O(n)',
                                            'option_c' => 'O(log n)',
                                            'option_d' => 'O(1)',
                                            'correct_option' => 'a',
                                            'explanation' => 'Unbalanced pivots degrade QuickSort to quadratic time.',
                                            'difficulty' => 0.65,
                                            'discrimination' => 1.5,
                                            'guessing' => 0.25,
                                        ],
                                    ]),
                                ],
                            ],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $teacher = User::factory()->instructor()->create();
        $exam = Exam::factory()->for($teacher, 'creator')->create();

        $this->actingAs($teacher)
            ->postJson(route('studio.questions.ai-generate', $exam), [
                'topic' => 'QuickSort Complexity',
                'question_type' => 'mcq',
                'count' => 1,
            ])
            ->assertOk()
            ->assertJsonPath('provider', 'gemini')
            ->assertJsonPath('drafts.0.stem', 'What is the worst-case complexity of QuickSort?')
            ->assertJsonPath('drafts.0.difficulty', 0.65);
    }

    public function test_instructor_can_generate_ai_questions_from_exam_fields_with_chosen_types_and_count_when_creating_exam(): void
    {
        config(['services.gemini.key' => '']);

        $teacher = User::factory()->instructor()->create();
        $topic = Topic::factory()->create(['name' => 'Thermodynamics']);

        $response = $this->actingAs($teacher)
            ->postJson(route('studio.exams.ai-generate'), [
                'title' => 'Heat Engines & Entropy Midterm',
                'topic_id' => $topic->id,
                'description' => 'Covers Carnot efficiency 42% and ideal gas entropy laws in thermal systems.',
                'adaptive_mode' => 'irt_2pl',
                'question_types' => ['mcq', 'numeric', 'ordering', 'matching'],
                'count' => 4,
                'difficulty_profile' => 'adaptive_mix',
                'language' => 'en',
            ]);

        $response->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('provider', 'local_synthesizer')
            ->assertJsonCount(4, 'drafts');

        $drafts = $response->json('drafts');
        $this->assertSame(['mcq', 'numeric', 'ordering', 'matching'], array_column($drafts, 'question_type'));
        foreach ($drafts as $draft) {
            $this->assertSame(0, (int) round($draft['guessing'] * 100));
        }

        $storeResponse = $this->actingAs($teacher)->post(route('studio.exams.store'), [
            'title' => 'Heat Engines & Entropy Midterm',
            'topic_id' => $topic->id,
            'description' => 'Covers Carnot efficiency 42% and ideal gas entropy laws in thermal systems.',
            'status' => 'published',
            'adaptive_mode' => 'irt_2pl',
            'min_questions' => 3,
            'max_questions' => 4,
            'target_se' => 0.5,
            'initial_theta' => 0.0,
            'passing_theta' => 0.25,
            'time_limit_minutes' => 20,
            'new_questions' => $drafts,
        ]);

        $storeResponse->assertRedirect();

        $createdExam = Exam::query()->where('title', 'Heat Engines & Entropy Midterm')->firstOrFail();
        $this->assertCount(4, $createdExam->questions);
        $this->assertSame(['mcq', 'numeric', 'ordering', 'matching'], $createdExam->questions()->orderBy('id')->pluck('question_type')->all());
    }

    public function test_pre_exam_ai_generator_requires_context_and_forbids_students(): void
    {
        $student = User::factory()->student()->create();
        $teacher = User::factory()->instructor()->create();

        $this->actingAs($student)
            ->postJson(route('studio.exams.ai-generate'), [
                'title' => 'Unauthorized Exam',
                'count' => 3,
            ])
            ->assertForbidden();

        $this->actingAs($teacher)
            ->postJson(route('studio.exams.ai-generate'), [
                'count' => 3,
                'question_types' => ['mcq'],
            ])
            ->assertUnprocessable();
    }
}
