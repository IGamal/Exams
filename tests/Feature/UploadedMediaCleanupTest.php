<?php

namespace Tests\Feature;

use App\Models\AttemptProctorSnapshot;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\TeacherBranding;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class UploadedMediaCleanupTest extends TestCase
{
    use RefreshDatabase;

    public function test_question_media_is_deleted_on_replace_remove_and_question_delete(): void
    {
        Storage::fake('public');

        $teacher = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();
        $exam = Exam::factory()->create(['creator_id' => $teacher->id, 'topic_id' => $topic->id]);

        $initialImage = UploadedFile::fake()->image('diagram-v1.png', 300, 200);
        $initialAudio = UploadedFile::fake()->create('prompt-v1.mp3', 24, 'audio/mpeg');

        $this->actingAs($teacher)
            ->post(route('studio.questions.store', $exam), [
                'topic_id' => $topic->id,
                'question_type' => 'mcq',
                'stem' => 'Inspect the uploaded diagram and audio prompt.',
                'image' => $initialImage,
                'audio' => $initialAudio,
                'option_a' => 'Alpha',
                'option_b' => 'Beta',
                'option_c' => 'Gamma',
                'option_d' => 'Delta',
                'correct_option' => 'a',
                'difficulty' => 0.0,
                'discrimination' => 1.0,
                'guessing' => 0.25,
                'is_active' => true,
            ])
            ->assertRedirect();

        $question = $exam->questions()->firstOrFail();
        $v1ImagePath = $question->image_path;
        $v1AudioPath = $question->audio_path;
        $this->assertNotNull($v1ImagePath);
        $this->assertNotNull($v1AudioPath);
        Storage::disk('public')->assertExists($v1ImagePath);
        Storage::disk('public')->assertExists($v1AudioPath);

        // Replace both files with new uploads -> old files are removed from storage
        $replacementImage = UploadedFile::fake()->image('diagram-v2.png', 320, 240);
        $replacementAudio = UploadedFile::fake()->create('prompt-v2.mp3', 24, 'audio/mpeg');

        $this->actingAs($teacher)
            ->put(route('studio.questions.update', [$exam, $question]), [
                'topic_id' => $topic->id,
                'question_type' => 'mcq',
                'stem' => 'Updated stem with replaced media.',
                'image' => $replacementImage,
                'audio' => $replacementAudio,
                'option_a' => 'Alpha',
                'option_b' => 'Beta',
                'option_c' => 'Gamma',
                'option_d' => 'Delta',
                'correct_option' => 'b',
                'difficulty' => 0.1,
                'discrimination' => 1.2,
                'guessing' => 0.25,
                'is_active' => true,
            ])
            ->assertRedirect();

        $question->refresh();
        $v2ImagePath = $question->image_path;
        $v2AudioPath = $question->audio_path;
        $this->assertNotSame($v1ImagePath, $v2ImagePath);
        $this->assertNotSame($v1AudioPath, $v2AudioPath);
        Storage::disk('public')->assertMissing($v1ImagePath);
        Storage::disk('public')->assertMissing($v1AudioPath);
        Storage::disk('public')->assertExists($v2ImagePath);
        Storage::disk('public')->assertExists($v2AudioPath);

        // Explicitly remove audio via remove_audio flag while keeping image, then delete question
        $this->actingAs($teacher)
            ->put(route('studio.questions.update', [$exam, $question]), [
                'topic_id' => $topic->id,
                'question_type' => 'mcq',
                'stem' => 'Removed audio stem.',
                'remove_audio' => true,
                'option_a' => 'Alpha',
                'option_b' => 'Beta',
                'option_c' => 'Gamma',
                'option_d' => 'Delta',
                'correct_option' => 'b',
                'difficulty' => 0.1,
                'discrimination' => 1.2,
                'guessing' => 0.25,
                'is_active' => true,
            ])
            ->assertRedirect();

        $question->refresh();
        $this->assertNull($question->audio_path);
        Storage::disk('public')->assertMissing($v2AudioPath);
        Storage::disk('public')->assertExists($v2ImagePath);

        // Attach a fresh audio file before deleting the question so both paths are checked on delete
        $v3Audio = UploadedFile::fake()->create('prompt-v3.mp3', 24, 'audio/mpeg');
        $this->actingAs($teacher)
            ->put(route('studio.questions.update', [$exam, $question]), [
                'topic_id' => $topic->id,
                'question_type' => 'mcq',
                'stem' => 'Final stem before delete.',
                'audio' => $v3Audio,
                'option_a' => 'Alpha',
                'option_b' => 'Beta',
                'option_c' => 'Gamma',
                'option_d' => 'Delta',
                'correct_option' => 'b',
                'difficulty' => 0.1,
                'discrimination' => 1.2,
                'guessing' => 0.25,
                'is_active' => true,
            ])
            ->assertRedirect();

        $question->refresh();
        $v3AudioPath = $question->audio_path;
        $this->assertNotNull($v3AudioPath);
        Storage::disk('public')->assertExists($v3AudioPath);

        // Deleting question removes files from storage and clears media paths on the soft-deleted row
        $this->actingAs($teacher)
            ->delete(route('studio.questions.destroy', [$exam, $question]))
            ->assertRedirect();

        $this->assertSoftDeleted('questions', ['id' => $question->id]);
        $trashedQuestion = Question::withTrashed()->findOrFail($question->id);
        $this->assertNull($trashedQuestion->image_path);
        $this->assertNull($trashedQuestion->audio_path);
        Storage::disk('public')->assertMissing($v2ImagePath);
        Storage::disk('public')->assertMissing($v3AudioPath);
    }

    public function test_shared_question_media_persists_until_last_referencing_question_is_deleted(): void
    {
        Storage::fake('public');

        $teacher = User::factory()->instructor()->create();
        $admin = User::factory()->admin()->create(['admin_subrole' => 'super_admin']);
        $topic = Topic::factory()->create();
        $exam = Exam::factory()->create(['creator_id' => $teacher->id, 'topic_id' => $topic->id]);

        $sharedPath = UploadedFile::fake()->image('shared-circuit.png', 200, 200)->store('question-images', 'public');
        $originalQuestion = Question::factory()->create([
            'exam_id' => $exam->id,
            'topic_id' => $topic->id,
            'image_path' => $sharedPath,
        ]);

        // Duplicate exam creates another Question referencing the exact same file path
        $this->actingAs($teacher)
            ->post(route('studio.exams.duplicate', $exam))
            ->assertRedirect();

        $duplicatedExam = Exam::query()->where('id', '!=', $exam->id)->firstOrFail();
        $duplicatedQuestion = $duplicatedExam->questions()->firstOrFail();
        $this->assertSame($sharedPath, $duplicatedQuestion->image_path);
        Storage::disk('public')->assertExists($sharedPath);

        // Deleting copy #1 clears copy #1's DB path while preserving file for copy #2
        $this->actingAs($teacher)
            ->delete(route('studio.questions.destroy', [$exam, $originalQuestion]))
            ->assertRedirect();

        $this->assertNull(Question::withTrashed()->findOrFail($originalQuestion->id)->image_path);
        Storage::disk('public')->assertExists($sharedPath);

        // Permanently deleting copy #2's exam via Trash deletes the last reference and removes file
        $this->actingAs($admin)->delete(route('admin.exams.destroy', $duplicatedExam))->assertRedirect();
        $this->actingAs($admin)
            ->delete(route('admin.trash.force', ['type' => 'exams', 'id' => $duplicatedExam->id]))
            ->assertRedirect();

        $this->assertDatabaseMissing('questions', ['id' => $duplicatedQuestion->id]);
        Storage::disk('public')->assertMissing($sharedPath);
    }

    public function test_exam_force_delete_cleans_question_and_proctor_snapshot_media(): void
    {
        Storage::fake('public');

        $admin = User::factory()->admin()->create(['admin_subrole' => 'super_admin']);
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();
        $exam = Exam::factory()->create(['creator_id' => $teacher->id, 'topic_id' => $topic->id]);

        $qImage = UploadedFile::fake()->image('q.png')->store('question-images', 'public');
        $qAudio = UploadedFile::fake()->create('q.mp3', 16, 'audio/mpeg')->store('question-audio', 'public');
        $question = Question::factory()->create([
            'exam_id' => $exam->id,
            'topic_id' => $topic->id,
            'image_path' => $qImage,
            'audio_path' => $qAudio,
        ]);

        $attempt = ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
        ]);

        $snapshotPath = UploadedFile::fake()->image('webcam.jpg')->store('proctor-snapshots', 'public');
        AttemptProctorSnapshot::factory()->create([
            'attempt_id' => $attempt->id,
            'image_path' => $snapshotPath,
        ]);

        // Soft-deleting the Exam leaves it restorable with intact question & snapshot assets
        $this->actingAs($admin)->delete(route('admin.exams.destroy', $exam))->assertRedirect();
        $this->assertSoftDeleted('exams', ['id' => $exam->id]);
        Storage::disk('public')->assertExists($qImage);
        Storage::disk('public')->assertExists($qAudio);
        Storage::disk('public')->assertExists($snapshotPath);

        // Permanently purging the Exam removes all child question media & proctor snapshot files
        $this->actingAs($admin)
            ->delete(route('admin.trash.force', ['type' => 'exams', 'id' => $exam->id]))
            ->assertRedirect();

        $this->assertDatabaseMissing('exams', ['id' => $exam->id]);
        $this->assertDatabaseMissing('questions', ['id' => $question->id]);
        $this->assertDatabaseMissing('exam_attempts', ['id' => $attempt->id]);
        Storage::disk('public')->assertMissing($qImage);
        Storage::disk('public')->assertMissing($qAudio);
        Storage::disk('public')->assertMissing($snapshotPath);
    }

    public function test_user_avatar_branding_proctor_and_created_exam_media_cleanup_on_delete_and_force_delete(): void
    {
        Storage::fake('public');

        $admin = User::factory()->admin()->create(['admin_subrole' => 'super_admin']);
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create();
        $topic = Topic::factory()->create();

        // Upload initial avatar then replace it via profile update -> old avatar deleted
        $avatarV1 = UploadedFile::fake()->image('avatar-v1.png', 150, 150);
        $this->actingAs($teacher)
            ->post(route('account.profile.update'), [
                'name' => $teacher->name,
                'email' => $teacher->email,
                'avatar' => $avatarV1,
            ])
            ->assertRedirect();

        $avatarV1Path = $teacher->fresh()->avatar_path;
        $this->assertNotNull($avatarV1Path);
        Storage::disk('public')->assertExists($avatarV1Path);

        $avatarV2 = UploadedFile::fake()->image('avatar-v2.png', 150, 150);
        $this->actingAs($teacher)
            ->post(route('account.profile.update'), [
                'name' => $teacher->name,
                'email' => $teacher->email,
                'avatar' => $avatarV2,
            ])
            ->assertRedirect();

        $avatarV2Path = $teacher->fresh()->avatar_path;
        $this->assertNotSame($avatarV1Path, $avatarV2Path);
        Storage::disk('public')->assertMissing($avatarV1Path);
        Storage::disk('public')->assertExists($avatarV2Path);

        // Attach TeacherBranding assets, a created Exam with question image, and a user AttemptProctorSnapshot
        $logoPath = UploadedFile::fake()->image('academy-logo.png')->store('teacher-branding', 'public');
        $signaturePath = UploadedFile::fake()->image('dean-sign.png')->store('teacher-branding', 'public');
        TeacherBranding::factory()->create([
            'user_id' => $teacher->id,
            'logo_path' => $logoPath,
            'certificate_signature_path' => $signaturePath,
        ]);

        $exam = Exam::factory()->create(['creator_id' => $teacher->id, 'topic_id' => $topic->id]);
        $examQuestionImage = UploadedFile::fake()->image('teacher-q.png')->store('question-images', 'public');
        Question::factory()->create([
            'exam_id' => $exam->id,
            'topic_id' => $topic->id,
            'image_path' => $examQuestionImage,
        ]);

        $attempt = ExamAttempt::factory()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
        ]);
        $attemptSnapshot = UploadedFile::fake()->image('student-cam.jpg')->store('proctor-snapshots', 'public');
        AttemptProctorSnapshot::factory()->create([
            'attempt_id' => $attempt->id,
            'image_path' => $attemptSnapshot,
        ]);

        // Soft-deleting the teacher deletes avatar from storage & clears avatar_path in DB
        $this->actingAs($admin)->delete(route('admin.users.destroy', $teacher))->assertRedirect();

        $trashedTeacher = User::withTrashed()->findOrFail($teacher->id);
        $this->assertSoftDeleted('users', ['id' => $teacher->id]);
        $this->assertNull($trashedTeacher->avatar_path);
        Storage::disk('public')->assertMissing($avatarV2Path);

        // Force-deleting the teacher cleans up TeacherBranding, created Exams' questions, and proctor snapshots
        $this->actingAs($admin)
            ->delete(route('admin.trash.force', ['type' => 'users', 'id' => $teacher->id]))
            ->assertRedirect();

        $this->assertDatabaseMissing('users', ['id' => $teacher->id]);
        Storage::disk('public')->assertMissing($logoPath);
        Storage::disk('public')->assertMissing($signaturePath);
        Storage::disk('public')->assertMissing($examQuestionImage);
        Storage::disk('public')->assertMissing($attemptSnapshot);
    }
}
