<?php

namespace Tests\Feature;

use App\Models\AttemptAnswer;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\SiteSetting;
use App\Models\StudentMistakeReview;
use App\Models\StudentStudyGoal;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionTier;
use App\Models\SubscriptionTierFeature;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ProStudentFeaturesTest extends TestCase
{
    use RefreshDatabase;

    public function test_free_student_is_blocked_from_pro_student_features_and_capped_on_practice_runs(): void
    {
        $freeTier = SubscriptionTier::factory()->free()->create([
            'slug' => 'free-starter',
            'is_default' => true,
        ]);
        $proTier = SubscriptionTier::factory()->pro()->create([
            'slug' => 'student-pro',
            'audience' => 'student',
        ]);

        foreach ([
            'ai_study_summary',
            'ai_socratic_tutor',
            'spaced_repetition_drills',
            'student_study_planner',
            'student_peer_benchmarks',
            'unlimited_practice_mistake_bank',
        ] as $key) {
            $feat = SubscriptionFeature::factory()->proOnly()->create([
                'key' => $key,
                'category' => 'student',
            ]);
            SubscriptionTierFeature::create([
                'subscription_tier_id' => $proTier->id,
                'subscription_feature_id' => $feat->id,
                'is_enabled' => true,
            ]);
        }

        $student = User::factory()->student()->create([
            'subscription_tier_id' => $freeTier->id,
        ]);
        $exam = Exam::factory()->create([
            'status' => 'published',
            'visibility' => Exam::VISIBILITY_PUBLIC,
            'practice_enabled' => true,
        ]);
        $question = Question::factory()->create([
            'exam_id' => $exam->id,
            'is_active' => true,
        ]);

        $completedOfficial = ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'is_practice' => false,
            'completed_at' => now()->subHour(),
        ]);
        AttemptAnswer::factory()->create([
            'attempt_id' => $completedOfficial->id,
            'question_id' => $question->id,
            'step_number' => 1,
            'is_correct' => false,
        ]);

        // Pro Student endpoints must return 403 for Free tier
        $this->actingAs($student)
            ->postJson("/attempts/{$completedOfficial->id}/ai-summary")
            ->assertForbidden();

        $this->actingAs($student)
            ->postJson("/student/mistakes/{$question->id}/ai-tutor")
            ->assertForbidden();

        $this->actingAs($student)
            ->post("/student/mistakes/{$question->id}/review-rating", ['rating' => 'good'])
            ->assertForbidden();

        $this->actingAs($student)
            ->post('/student/practice/custom', ['exam_id' => $exam->id])
            ->assertForbidden();

        $this->actingAs($student)
            ->post('/student/study-goals', [
                'title' => 'Blocked Goal',
                'target_theta' => 1.0,
                'weekly_hours' => 5,
                'daily_question_goal' => 10,
            ])
            ->assertForbidden();

        // Peer benchmarks should show as locked and practice quota capped at 3 on /student
        $this->actingAs($student)
            ->get(route('student.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Student/Index')
                ->where('peerBenchmarks.locked', true)
                ->where('practiceQuota.unlimited', false)
                ->where('practiceQuota.limit', 3)
            );

        // Seed 3 prior practice attempts within 30 days -> 4th practice start should be blocked
        ExamAttempt::factory()->count(3)->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'is_practice' => true,
            'status' => 'completed',
            'completed_at' => now()->subDays(2),
        ]);

        $this->actingAs($student)
            ->post(route('exams.start', $exam), ['practice' => true])
            ->assertSessionHas('error');

        $this->assertSame(
            3,
            ExamAttempt::query()->where('user_id', $student->id)->where('is_practice', true)->count()
        );
    }

    public function test_pro_student_can_use_ai_socratic_tutor_spaced_repetition_and_custom_targeted_practice(): void
    {
        $topicA = Topic::factory()->create(['name' => 'Algorithms']);
        $topicB = Topic::factory()->create(['name' => 'Databases']);

        $student = User::factory()->student()->create();
        $exam = Exam::factory()->create([
            'status' => 'published',
            'visibility' => Exam::VISIBILITY_PUBLIC,
            'practice_enabled' => true,
            'min_questions' => 1,
            'max_questions' => 5,
        ]);

        $missedEasyA = Question::factory()->create([
            'exam_id' => $exam->id,
            'topic_id' => $topicA->id,
            'difficulty' => -0.9,
            'is_active' => true,
            'stem' => 'What is the worst-case time complexity of binary search on $n$ items?',
        ]);
        $hardTopicB = Question::factory()->create([
            'exam_id' => $exam->id,
            'topic_id' => $topicB->id,
            'difficulty' => 1.35,
            'is_active' => true,
            'stem' => 'Which isolation anomaly occurs under Read Committed when re-reading rows?',
        ]);

        $official = ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'is_practice' => false,
            'completed_at' => now()->subDay(),
        ]);
        AttemptAnswer::factory()->create([
            'attempt_id' => $official->id,
            'question_id' => $missedEasyA->id,
            'step_number' => 1,
            'selected_option' => 'c',
            'is_correct' => false,
        ]);

        // Unreleased hidden exam item cannot leak via AI Tutor
        $hiddenExam = Exam::factory()->create([
            'status' => 'published',
            'hide_results_until_close' => true,
            'closes_at' => now()->addDays(2),
        ]);
        $hiddenQuestion = Question::factory()->create(['exam_id' => $hiddenExam->id]);
        $hiddenAttempt = ExamAttempt::factory()->create([
            'exam_id' => $hiddenExam->id,
            'user_id' => $student->id,
            'status' => 'completed',
            'completed_at' => now()->subMinutes(10),
        ]);
        AttemptAnswer::factory()->create([
            'attempt_id' => $hiddenAttempt->id,
            'question_id' => $hiddenQuestion->id,
            'step_number' => 1,
            'is_correct' => false,
        ]);

        $this->actingAs($student)
            ->postJson("/student/mistakes/{$hiddenQuestion->id}/ai-tutor", ['locale' => 'en'])
            ->assertForbidden();

        // Request Socratic Tutor on unlocked mistake
        $tutorJson = $this->actingAs($student)
            ->postJson("/student/mistakes/{$missedEasyA->id}/ai-tutor", [
                'locale' => 'en',
                'student_choice' => 'c',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->json('tutor');

        $this->assertNotEmpty($tutorJson['steps'] ?? []);
        $this->assertNotEmpty($tutorJson['formatted_summary'] ?? '');

        $review = StudentMistakeReview::query()
            ->where('user_id', $student->id)
            ->where('question_id', $missedEasyA->id)
            ->firstOrFail();
        $this->assertNotNull($review->ai_tutor_explanation);

        // SM-2 Spaced Repetition Progression: good #1 -> 1d, good #2 -> 6d
        $this->actingAs($student)
            ->post("/student/mistakes/{$missedEasyA->id}/review-rating", ['rating' => 'good'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $review->refresh();
        $this->assertSame(1, $review->repetitions);
        $this->assertSame(1, $review->interval_days);

        $this->actingAs($student)
            ->post("/student/mistakes/{$missedEasyA->id}/review-rating", ['rating' => 'good'])
            ->assertRedirect();

        $review->refresh();
        $this->assertSame(2, $review->repetitions);
        $this->assertSame(6, $review->interval_days);

        // Custom Targeted Practice Drill focused on Topic B + hard band
        $this->actingAs($student)
            ->post('/student/practice/custom', [
                'exam_id' => $exam->id,
                'topic_ids' => [$topicB->id],
                'difficulty_band' => 'hard',
                'question_count' => 2,
            ])
            ->assertRedirect();

        $customAttempt = ExamAttempt::query()
            ->where('user_id', $student->id)
            ->where('is_practice', true)
            ->latest('id')
            ->firstOrFail();

        $this->assertSame($hardTopicB->id, $customAttempt->current_question_id);
        $this->assertSame([$topicB->id], $customAttempt->practice_focus_config['topic_ids']);
    }

    public function test_pro_student_study_goals_ai_roadmap_and_peer_percentile_benchmarks(): void
    {
        $studentTop = User::factory()->student()->create();
        $studentMid = User::factory()->student()->create();
        $studentLow = User::factory()->student()->create();
        $topic = Topic::factory()->create(['name' => 'Linear Algebra']);
        $exam = Exam::factory()->create([
            'topic_id' => $topic->id,
            'status' => 'published',
        ]);

        ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $studentLow->id,
            'status' => 'completed',
            'is_practice' => false,
            'current_theta' => -0.80,
            'final_score' => 38.0,
        ]);
        ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $studentMid->id,
            'status' => 'completed',
            'is_practice' => false,
            'current_theta' => 0.10,
            'final_score' => 56.0,
        ]);
        ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $studentTop->id,
            'status' => 'completed',
            'is_practice' => false,
            'current_theta' => 1.30,
            'final_score' => 86.0,
        ]);

        // Create Study Goal & generate AI weekly roadmap
        $this->actingAs($studentTop)
            ->post('/student/study-goals', [
                'title' => 'Reach Master Band in Linear Algebra',
                'topic_id' => $topic->id,
                'target_theta' => 1.75,
                'weekly_hours' => 7,
                'daily_question_goal' => 15,
                'target_exam_date' => now()->addDays(25)->format('Y-m-d'),
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $goal = StudentStudyGoal::query()->where('user_id', $studentTop->id)->firstOrFail();

        $this->actingAs($studentTop)
            ->post("/student/study-goals/{$goal->id}/generate-roadmap", ['locale' => 'ar'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $goal->refresh();
        $this->assertIsArray($goal->ai_roadmap);
        $this->assertNotEmpty($goal->ai_roadmap['weekly_plan'] ?? []);

        // Update goal & verify Student Hub renders Peer Percentiles + Study Goals
        $this->actingAs($studentTop)
            ->patch("/student/study-goals/{$goal->id}", [
                'title' => 'Updated Linear Algebra Target',
                'target_theta' => 1.85,
                'weekly_hours' => 8,
                'daily_question_goal' => 20,
            ])
            ->assertRedirect();

        $this->actingAs($studentTop)
            ->get('/student/planner')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Student/Index')
                ->where('initialTab', 'planner')
                ->where('peerBenchmarks.locked', false)
                ->where('peerBenchmarks.overall_percentile', 99)
                ->where('studyGoals.0.title', 'Updated Linear Algebra Target')
            );

        // Delete study goal
        $this->actingAs($studentTop)
            ->delete("/student/study-goals/{$goal->id}")
            ->assertRedirect();

        $this->assertDatabaseMissing('student_study_goals', ['id' => $goal->id]);
    }

    public function test_tier_monthly_ai_quota_limit_enforces_cap_below_global_setting(): void
    {
        SiteSetting::current()->update([
            'ai_enabled' => true,
            'ai_daily_quota' => 100,
            'ai_monthly_quota' => 500,
        ]);

        $tier = SubscriptionTier::factory()->pro()->create(['slug' => 'limited-ai-tier']);
        $quotaFeature = SubscriptionFeature::factory()->freeIncluded()->limit()->create([
            'key' => 'ai_monthly_quota',
        ]);
        SubscriptionTierFeature::create([
            'subscription_tier_id' => $tier->id,
            'subscription_feature_id' => $quotaFeature->id,
            'is_enabled' => true,
            'limit_value' => 2,
        ]);

        $student = User::factory()->student()->create([
            'subscription_tier_id' => $tier->id,
        ]);
        $exam = Exam::factory()->create();
        $question = Question::factory()->create(['exam_id' => $exam->id]);
        $attempt = ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'status' => 'completed',
        ]);
        AttemptAnswer::factory()->create([
            'attempt_id' => $attempt->id,
            'question_id' => $question->id,
            'step_number' => 1,
            'is_correct' => false,
        ]);

        $this->actingAs($student)->postJson("/student/mistakes/{$question->id}/ai-tutor")->assertOk();
        $this->actingAs($student)->postJson("/student/mistakes/{$question->id}/ai-tutor")->assertOk();
        $this->actingAs($student)
            ->postJson("/student/mistakes/{$question->id}/ai-tutor")
            ->assertStatus(429)
            ->assertJsonPath('reason', 'monthly_quota_exceeded');
    }
}
