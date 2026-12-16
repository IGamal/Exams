<?php

namespace Tests\Feature;

use App\Models\Exam;
use App\Models\Question;
use App\Models\User;
use App\Notifications\ResetPasswordNotification;
use App\Notifications\VerifyEmailNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\URL;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AuthRecoveryAndVerificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_request_password_reset_link_and_reset_password(): void
    {
        Notification::fake();

        $user = User::factory()->student()->create([
            'email' => 'recover@exams.test',
            'password' => Hash::make('old-password-123'),
        ]);

        $this->get(route('password.request'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Auth/ForgotPassword'));

        $this->post(route('password.email'), [
            'email' => $user->email,
        ])->assertRedirect();

        $capturedToken = null;
        Notification::assertSentTo(
            $user,
            ResetPasswordNotification::class,
            function (ResetPasswordNotification $notification) use (&$capturedToken): bool {
                $capturedToken = $notification->token;

                return $notification->token !== '';
            }
        );

        $this->assertNotNull($capturedToken);

        $this->get(route('password.reset', ['token' => $capturedToken, 'email' => $user->email]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Auth/ResetPassword')
                ->where('token', $capturedToken)
                ->where('email', $user->email)
            );

        $this->post(route('password.update'), [
            'token' => $capturedToken,
            'email' => $user->email,
            'password' => 'new-strong-password',
            'password_confirmation' => 'new-strong-password',
        ])
            ->assertRedirect(route('login'))
            ->assertSessionHas('success');

        $this->assertTrue(Hash::check('new-strong-password', $user->fresh()->password));
    }

    public function test_invalid_reset_token_returns_validation_error(): void
    {
        $user = User::factory()->student()->create([
            'email' => 'badtoken@exams.test',
        ]);

        $this->from(route('password.reset', ['token' => 'invalid-token', 'email' => $user->email]))
            ->post(route('password.update'), [
                'token' => 'invalid-token',
                'email' => $user->email,
                'password' => 'new-strong-password',
                'password_confirmation' => 'new-strong-password',
            ])
            ->assertRedirect()
            ->assertSessionHasErrors('email');

        $this->assertFalse(Password::tokenExists($user, 'invalid-token'));
    }

    public function test_reset_link_returns_validation_error_for_unknown_or_throttled_email(): void
    {
        Notification::fake();

        $this->from(route('password.request'))
            ->post(route('password.email'), [
                'email' => 'missing-user@exams.test',
            ])
            ->assertRedirect(route('password.request'))
            ->assertSessionHasErrors('email');

        $user = User::factory()->student()->create([
            'email' => 'throttled@exams.test',
        ]);

        $this->post(route('password.email'), ['email' => $user->email])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->from(route('password.request'))
            ->post(route('password.email'), ['email' => $user->email])
            ->assertRedirect(route('password.request'))
            ->assertSessionHasErrors('email');

        Notification::assertSentToTimes($user, ResetPasswordNotification::class, 1);
    }

    public function test_registered_user_receives_verification_notification_and_can_verify_email(): void
    {
        Notification::fake();

        $this->post(route('register.store'), [
            'name' => 'New Candidate',
            'email' => 'candidate.verify@exams.test',
            'role' => 'student',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])->assertRedirect(route('verification.notice'));

        $user = User::where('email', 'candidate.verify@exams.test')->firstOrFail();
        $this->assertFalse($user->hasVerifiedEmail());

        Notification::assertSentTo($user, VerifyEmailNotification::class);

        $this->actingAs($user)
            ->get(route('verification.notice'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Auth/VerifyEmail')
                ->where('email', $user->email)
            );

        $signedUrl = URL::temporarySignedRoute(
            'verification.verify',
            now()->addMinutes(30),
            [
                'id' => $user->getKey(),
                'hash' => sha1($user->getEmailForVerification()),
            ]
        );

        $this->actingAs($user)
            ->get($signedUrl)
            ->assertRedirect(route('home'))
            ->assertSessionHas('success');

        $this->assertTrue($user->fresh()->hasVerifiedEmail());
    }

    public function test_unverified_user_cannot_start_exam_and_can_resend_verification(): void
    {
        Notification::fake();

        $unverified = User::factory()->student()->unverified()->create();
        $instructor = User::factory()->instructor()->create();
        $exam = Exam::factory()->for($instructor, 'creator')->create([
            'status' => 'published',
        ]);
        Question::factory()->for($exam)->for($exam->topic)->create();

        $this->actingAs($unverified)
            ->post(route('exams.start', $exam))
            ->assertRedirect(route('verification.notice'))
            ->assertSessionHas('error');

        $this->assertDatabaseCount('exam_attempts', 0);

        $this->actingAs($unverified)
            ->post(route('verification.send'))
            ->assertRedirect();

        Notification::assertSentTo($unverified, VerifyEmailNotification::class);
    }

    public function test_changing_account_email_clears_verification_and_sends_new_link(): void
    {
        Notification::fake();

        $student = User::factory()->student()->create([
            'email' => 'verified.old@exams.test',
        ]);
        $this->assertTrue($student->hasVerifiedEmail());

        $this->actingAs($student)
            ->post(route('account.profile.update'), [
                'name' => $student->name,
                'email' => 'changed.new@exams.test',
            ])
            ->assertRedirect();

        $student->refresh();
        $this->assertSame('changed.new@exams.test', $student->email);
        $this->assertNull($student->email_verified_at);

        Notification::assertSentTo($student, VerifyEmailNotification::class);
    }
}
