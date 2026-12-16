<?php

namespace App\Http\Controllers;

use App\Models\SiteSetting;
use App\Models\SocialAccount;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;
use Symfony\Component\HttpFoundation\RedirectResponse as SymfonyRedirectResponse;

class SocialAuthController extends Controller
{
    /** @var array<int, string> */
    private const ALLOWED_PROVIDERS = ['google', 'facebook', 'x'];

    public function redirect(Request $request, string $provider): SymfonyRedirectResponse|RedirectResponse
    {
        abort_unless(in_array($provider, self::ALLOWED_PROVIDERS, true), 404);

        $clientId = config("services.{$provider}.client_id");
        $clientSecret = config("services.{$provider}.client_secret");

        if (empty($clientId) || empty($clientSecret)) {
            $envPrefix = strtoupper($provider);

            return redirect()->route('login')->with(
                'error',
                "{$envPrefix}_CLIENT_ID / {$envPrefix}_CLIENT_SECRET are not configured yet in .env."
            );
        }

        $settings = SiteSetting::current();
        $requestedRole = $request->query('role', 'student');
        $normalizedRole = match ($requestedRole) {
            'instructor', 'teacher' => $settings->allow_teacher_registration ? 'instructor' : 'student',
            default => 'student',
        };

        $request->session()->put('social_auth_role', $normalizedRole);

        return Socialite::driver($provider)->redirect();
    }

    public function callback(Request $request, string $provider): RedirectResponse
    {
        abort_unless(in_array($provider, self::ALLOWED_PROVIDERS, true), 404);

        try {
            $socialUser = Socialite::driver($provider)->user();
        } catch (\Throwable) {
            return redirect()->route('login')->with(
                'error',
                'Social authentication failed or was cancelled. Please try again.'
            );
        }

        $providerId = (string) $socialUser->getId();
        $providerEmail = $socialUser->getEmail();
        $avatar = $socialUser->getAvatar();
        $name = $socialUser->getName() ?: $socialUser->getNickname() ?: 'Adaptive Exams User';

        $socialAccount = SocialAccount::query()
            ->with('user')
            ->where('provider', $provider)
            ->where('provider_id', $providerId)
            ->first();

        if ($socialAccount && $socialAccount->user) {
            $user = $socialAccount->user;
            if (! $user->is_active) {
                return redirect()->route('login')->with(
                    'error',
                    'This account has been suspended by an administrator.'
                );
            }

            $socialAccount->update([
                'provider_email' => $providerEmail,
                'avatar' => $avatar,
            ]);
        } else {
            $user = $providerEmail
                ? User::query()->where('email', $providerEmail)->first()
                : null;

            if ($user) {
                if (! $user->is_active) {
                    return redirect()->route('login')->with(
                        'error',
                        'This account has been suspended by an administrator.'
                    );
                }
            } else {
                $settings = SiteSetting::current();
                if (! $settings->allow_registration) {
                    return redirect()->route('login')->with(
                        'error',
                        'New registrations are currently disabled by the administrator.'
                    );
                }

                $role = $request->session()->pull('social_auth_role', 'student');
                if (! in_array($role, ['student', 'instructor'], true)) {
                    $role = 'student';
                }

                $emailToStore = $providerEmail ?: "{$provider}_{$providerId}@social.adaptive-exams.local";
                $needsTeacherApproval = $role === 'instructor' && (bool) $settings->require_teacher_approval;

                $user = User::create([
                    'name' => Str::limit($name, 120, ''),
                    'email' => $emailToStore,
                    'email_verified_at' => now(),
                    'password' => Hash::make(Str::random(32)),
                    'role' => $needsTeacherApproval ? 'student' : $role,
                    'teacher_approval_status' => $needsTeacherApproval ? 'pending' : 'approved',
                    'teacher_approved_at' => $role === 'instructor' && ! $needsTeacherApproval ? now() : null,
                    'headline' => $needsTeacherApproval
                        ? 'Teacher Applicant (Pending Approval)'
                        : ($role === 'instructor' ? 'Teacher / Assessment Author' : 'Candidate'),
                    'is_active' => true,
                ]);

                if ($needsTeacherApproval) {
                    User::query()
                        ->where('role', 'admin')
                        ->where('is_active', true)
                        ->pluck('id')
                        ->each(function (int $adminId) use ($user): void {
                            UserNotification::notifyUser(
                                userId: $adminId,
                                type: 'teacher_approval_requested',
                                titleEn: "Teacher Approval Requested: {$user->name}",
                                titleAr: "طلب اعتماد معلم جديد: {$user->name}",
                                bodyEn: "{$user->email} registered as an instructor and awaits admin review.",
                                bodyAr: "سجّل {$user->email} كمعلم وينتظر مراجعة وموافقة المسؤول.",
                                actionUrl: '/admin/users',
                                metadata: ['applicant_id' => $user->id]
                            );
                        });
                }
            }

            SocialAccount::updateOrCreate(
                [
                    'provider' => $provider,
                    'provider_id' => $providerId,
                ],
                [
                    'user_id' => $user->id,
                    'provider_email' => $providerEmail,
                    'avatar' => $avatar,
                ]
            );
        }

        Auth::login($user, true);
        $request->session()->regenerate();

        $fallback = match (true) {
            $user->isAdmin() => route('admin.index'),
            $user->isInstructor() => route('teacher.index'),
            default => route('home'),
        };

        return redirect()->intended($fallback)->with('success', 'Welcome to Adaptive Exams!');
    }
}
