<?php

namespace Tests\Feature;

use App\Models\Certificate;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Group;
use App\Models\Question;
use App\Models\Topic;
use App\Models\User;
use App\Services\AdaptiveEngineService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CollaborationAndCertificatesTest extends TestCase
{
    use RefreshDatabase;

    public function test_co_teachers_can_collaborate_on_exams_and_groups_and_share_questions(): void
    {
        $owner = User::factory()->instructor()->create();
        $coTeacher = User::factory()->instructor()->create();
        $outsiderTeacher = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($owner, 'creator')->for($topic)->create([
            'title' => 'Collaborative Biology CAT',
            'status' => 'published',
        ]);
        $question = Question::factory()->for($exam)->for($topic)->create([
            'stem' => 'Shared Biology Question?',
        ]);

        $group = Group::factory()->for($owner, 'teacher')->create();

        // Outsider blocked before adding as collaborator
        $this->actingAs($outsiderTeacher)
            ->get(route('studio.exams.show', $exam))
            ->assertForbidden();

        // Primary owner adds co-teacher to exam & group
        $this->actingAs($owner)
            ->post(route('studio.exams.collaborators.store', $exam), [
                'user_id' => $coTeacher->id,
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->actingAs($owner)
            ->post(route('studio.groups.collaborators.store', $group), [
                'user_id' => $coTeacher->id,
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        // Co-teacher sees collaborated exam & group, can toggle shared question & view show pages
        $this->actingAs($coTeacher)
            ->get(route('teacher.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Studio/Index')
                ->has('exams', 1)
                ->has('groups', 1)
            );

        $this->actingAs($coTeacher)
            ->get(route('studio.exams.show', $exam))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('exam.is_primary_owner', false)
                ->has('collaborators', 1)
            );

        $this->actingAs($coTeacher)
            ->get(route('teacher.groups.show', $group))
            ->assertOk();

        // Co-teacher CANNOT delete primary owner's exam or group
        $this->actingAs($coTeacher)
            ->delete(route('studio.exams.destroy', $exam))
            ->assertForbidden();

        $this->actingAs($coTeacher)
            ->delete(route('studio.groups.destroy', $group))
            ->assertForbidden();

        // Sharing question submits it for admin verification; once approved, outsider teacher can import it
        $this->actingAs($coTeacher)
            ->patch(route('studio.questions.toggle-shared', $question))
            ->assertRedirect();

        $this->assertTrue($question->fresh()->is_shared);
        $this->assertSame('pending', $question->fresh()->shared_status);

        $admin = User::factory()->admin()->create();
        $this->actingAs($admin)
            ->patch(route('admin.shared-bank.approve', $question))
            ->assertRedirect();

        $this->assertSame('approved', $question->fresh()->shared_status);

        $outsiderExam = Exam::factory()->for($outsiderTeacher, 'creator')->for($topic)->create();

        $this->actingAs($outsiderTeacher)
            ->post(route('studio.questions.attach-bank', $outsiderExam), [
                'bank_question_ids' => [$question->id],
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('questions', [
            'exam_id' => $outsiderExam->id,
            'stem' => 'Shared Biology Question?',
        ]);
    }

    public function test_passing_exam_issues_verifiable_public_certificate_and_respects_revocation_and_lock(): void
    {
        $teacher = User::factory()->instructor()->create();
        $student = User::factory()->student()->create(['name' => 'Laila Hassan']);
        $topic = Topic::factory()->create();

        $exam = Exam::factory()->for($teacher, 'creator')->for($topic)->create([
            'title' => 'Cloud Architecture Certification',
            'passing_theta' => -0.5,
            'status' => 'published',
        ]);

        $attempt = ExamAttempt::factory()->inProgress()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
            'current_theta' => 1.100,
        ]);

        app(AdaptiveEngineService::class)->finalizeAttempt($attempt, 'precision_reached');

        $certificate = Certificate::where('attempt_id', $attempt->id)->firstOrFail();
        $this->assertSame('Laila Hassan', $certificate->recipient_name);
        $this->assertSame('Cloud Architecture Certification', $certificate->exam_title);
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $student->id,
            'type' => 'certificate_issued',
        ]);

        // Public verification URL works even when unauthenticated (QR scan)
        $this->get(route('certificates.show', $certificate->certificate_code))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Certificates/Show')
                ->where('resultsHidden', false)
                ->where('certificate.certificate_code', $certificate->certificate_code)
                ->where('certificate.is_valid', true)
            );

        // Revoked certificate reports is_valid = false
        $revoked = Certificate::factory()->revoked()->create([
            'exam_id' => $exam->id,
            'user_id' => $student->id,
        ]);
        $this->get(route('certificates.show', $revoked->certificate_code))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('certificate.is_valid', false)
            );

        // Locked exam hides certificate details until closing window passes
        $lockedExam = Exam::factory()->for($teacher, 'creator')->for($topic)->hideResultsUntilClose()->create();
        $lockedCert = Certificate::factory()->create([
            'exam_id' => $lockedExam->id,
            'user_id' => $student->id,
        ]);

        $this->actingAs($student)
            ->get(route('certificates.show', $lockedCert->certificate_code))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('resultsHidden', true)
            );
    }
}
