<?php

namespace Tests\Feature;

use App\Models\AttemptAnswer;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\SiteSetting;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminAndTeacherPanelsTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_admins_can_access_admin_panel(): void
    {
        $student = User::factory()->student()->create();
        $teacher = User::factory()->instructor()->create();
        $admin = User::factory()->admin()->create();

        $this->actingAs($student)->get(route('admin.index'))->assertForbidden();
        $this->actingAs($teacher)->get(route('admin.index'))->assertForbidden();

        $this->actingAs($admin)
            ->get(route('admin.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Index')
                ->has('kpis')
                ->has('users')
                ->has('topics')
                ->has('exams')
                ->has('settings')
            );
    }

    public function test_admin_can_crud_users_and_is_blocked_from_deleting_self(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->post(route('admin.users.store'), [
            'name' => 'New Teacher',
            'email' => 'newteacher@exams.test',
            'password' => 'password123',
            'role' => 'teacher',
            'headline' => 'Physics Author',
            'is_active' => true,
        ])->assertRedirect();

        $created = User::where('email', 'newteacher@exams.test')->firstOrFail();
        $this->assertSame('instructor', $created->role);
        $this->assertTrue($created->is_active);

        $this->actingAs($admin)->put(route('admin.users.update', $created), [
            'name' => 'Updated Teacher',
            'email' => 'newteacher@exams.test',
            'role' => 'student',
            'headline' => 'Suspended',
            'is_active' => false,
        ])->assertRedirect();

        $created->refresh();
        $this->assertSame('Updated Teacher', $created->name);
        $this->assertSame('student', $created->role);
        $this->assertFalse($created->is_active);

        // Suspended user cannot log in
        $this->post('/logout');
        $this->post('/login', [
            'email' => 'newteacher@exams.test',
            'password' => 'password123',
        ])->assertSessionHasErrors('email');

        // Admin cannot delete themselves
        $this->actingAs($admin)
            ->delete(route('admin.users.destroy', $admin))
            ->assertSessionHas('error');
        $this->assertDatabaseHas('users', ['id' => $admin->id]);

        // Admin can soft-delete other user
        $this->actingAs($admin)
            ->delete(route('admin.users.destroy', $created))
            ->assertRedirect();
        $this->assertSoftDeleted('users', ['id' => $created->id]);
    }

    public function test_admin_can_crud_topics_and_update_site_settings(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->post(route('admin.topics.store'), [
            'name' => 'Linear Algebra',
            'color' => '#2563eb',
            'description' => 'Matrices and eigenvalues.',
        ])->assertRedirect();

        $topic = Topic::where('name', 'Linear Algebra')->firstOrFail();

        $this->actingAs($admin)->put(route('admin.topics.update', $topic), [
            'name' => 'Applied Linear Algebra',
            'slug' => 'applied-linear-algebra',
            'color' => '#059669',
            'description' => 'Updated description.',
        ])->assertRedirect();

        $this->assertDatabaseHas('topics', [
            'id' => $topic->id,
            'name' => 'Applied Linear Algebra',
            'slug' => 'applied-linear-algebra',
        ]);

        $this->actingAs($admin)->delete(route('admin.topics.destroy', $topic))->assertRedirect();
        $this->assertDatabaseMissing('topics', ['id' => $topic->id]);

        $this->actingAs($admin)->put(route('admin.settings.update'), [
            'site_name_en' => 'Adaptive Pro',
            'site_name_ar' => 'الاختبارات الاحترافية',
            'tagline_en' => 'Smart CAT platform',
            'tagline_ar' => 'منصة اختبارات ذكية',
            'announcement_en' => 'New exam available',
            'announcement_ar' => 'اختبار جديد متاح',
            'default_locale' => 'ar',
            'default_theme' => 'dark',
            'allow_registration' => false,
            'allow_teacher_registration' => false,
            'maintenance_mode' => true,
            'support_email' => 'help@exams.test',
        ])->assertRedirect();

        $settings = SiteSetting::current();
        $this->assertSame('Adaptive Pro', $settings->site_name_en);
        $this->assertSame('ar', $settings->default_locale);
        $this->assertSame('dark', $settings->default_theme);
        $this->assertFalse($settings->allow_registration);

        // Self-registration blocked when disabled
        $this->post('/logout');
        $this->post('/register', [
            'name' => 'Blocked User',
            'email' => 'blocked@exams.test',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'role' => 'student',
        ])->assertSessionHas('error');
        $this->assertDatabaseMissing('users', ['email' => 'blocked@exams.test']);
    }

    public function test_teacher_can_crud_own_exams_and_cannot_modify_other_teachers_exams(): void
    {
        $teacherA = User::factory()->instructor()->create();
        $teacherB = User::factory()->instructor()->create();
        $topic = Topic::factory()->create();

        // Teacher A accesses Teacher Panel
        $this->actingAs($teacherA)
            ->get(route('teacher.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Studio/Index'));

        // Create exam
        $this->actingAs($teacherA)->post(route('studio.exams.store'), [
            'title' => 'Teacher A Physics Exam',
            'topic_id' => $topic->id,
            'description' => 'Adaptive mechanics exam.',
            'status' => 'draft',
            'adaptive_mode' => 'irt_3pl',
            'min_questions' => 4,
            'max_questions' => 10,
            'target_se' => 0.45,
            'initial_theta' => 0.0,
            'passing_theta' => 0.25,
            'time_limit_minutes' => 25,
            'show_feedback_immediately' => true,
        ])->assertRedirect();

        $exam = Exam::where('title', 'Teacher A Physics Exam')->firstOrFail();

        // Update exam
        $this->actingAs($teacherA)->put(route('studio.exams.update', $exam), [
            'title' => 'Teacher A Updated Physics',
            'topic_id' => $topic->id,
            'description' => 'Updated mechanics exam.',
            'status' => 'published',
            'adaptive_mode' => 'irt_2pl',
            'min_questions' => 5,
            'max_questions' => 12,
            'target_se' => 0.40,
            'initial_theta' => 0.0,
            'passing_theta' => 0.5,
            'time_limit_minutes' => 30,
            'show_feedback_immediately' => false,
        ])->assertRedirect();

        $exam->refresh();
        $this->assertSame('Teacher A Updated Physics', $exam->title);
        $this->assertSame('published', $exam->status);
        $this->assertSame('irt_2pl', $exam->adaptive_mode);

        // Quick status update
        $this->actingAs($teacherA)->patch(route('studio.exams.status', $exam), [
            'status' => 'archived',
        ])->assertRedirect();
        $this->assertSame('archived', $exam->fresh()->status);

        // Teacher B cannot view, update, or delete Teacher A's exam
        $this->actingAs($teacherB)->get(route('studio.exams.show', $exam))->assertForbidden();
        $this->actingAs($teacherB)->patch(route('studio.exams.status', $exam), ['status' => 'published'])->assertForbidden();
        $this->actingAs($teacherB)->delete(route('studio.exams.destroy', $exam))->assertForbidden();

        // Teacher A soft-deletes own exam
        $this->actingAs($teacherA)->delete(route('studio.exams.destroy', $exam))->assertRedirect(route('teacher.index'));
        $this->assertSoftDeleted('exams', ['id' => $exam->id]);
    }

    public function test_all_model_factories_create_valid_records(): void
    {
        $setting = SiteSetting::factory()->create();
        $topic = Topic::factory()->create();
        $exam = Exam::factory()->create(['topic_id' => $topic->id]);
        $question = Question::factory()->create(['exam_id' => $exam->id, 'topic_id' => $topic->id]);
        $attempt = ExamAttempt::factory()->create(['exam_id' => $exam->id]);
        $answer = AttemptAnswer::factory()->create(['attempt_id' => $attempt->id, 'question_id' => $question->id]);

        $this->assertDatabaseHas('site_settings', ['id' => $setting->id]);
        $this->assertDatabaseHas('topics', ['id' => $topic->id]);
        $this->assertDatabaseHas('exams', ['id' => $exam->id]);
        $this->assertDatabaseHas('questions', ['id' => $question->id]);
        $this->assertDatabaseHas('exam_attempts', ['id' => $attempt->id]);
        $this->assertDatabaseHas('attempt_answers', ['id' => $answer->id]);
    }
}
