<?php

namespace App\Http\Controllers;

use App\Models\LoginHistory;
use App\Models\SiteSetting;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\TotpService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class AuthController extends Controller
{
    public function showLogin(): Response
    {
        return Inertia::render('Auth/Auth', [
            'initialMode' => 'login',
            'oauthConfigured' => $this->oauthConfigured(),
        ]);
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::attempt($credentials, $request->boolean('remember'))) {
            $knownUserId = User::query()->where('email', $credentials['email'])->value('id');
            LoginHistory::query()->create([
                'user_id' => $knownUserId,
                'email' => $credentials['email'],
                'ip_address' => $request->ip(),
                'user_agent' => mb_substr((string) $request->userAgent(), 0, 500),
                'status' => 'failed',
                'logged_in_at' => now(),
            ]);

            return back()->withErrors([
                'email' => 'The provided credentials do not match our records.',
            ])->onlyInput('email');
        }

        $user = $request->user();
        if ($user && ! $user->is_active) {
            LoginHistory::query()->create([
                'user_id' => $user->id,
                'email' => $user->email,
                'ip_address' => $request->ip(),
                'user_agent' => mb_substr((string) $request->userAgent(), 0, 500),
                'status' => 'suspended',
                'logged_in_at' => now(),
            ]);

            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return back()->withErrors([
                'email' => 'This account has been suspended by an administrator.',
            ])->onlyInput('email');
        }

        if ($user && $user->hasTwoFactorEnabled()) {
            $remember = $request->boolean('remember');
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            $request->session()->put('two_factor_login_id', $user->id);
            $request->session()->put('two_factor_login_remember', $remember);

            LoginHistory::query()->create([
                'user_id' => $user->id,
                'email' => $user->email,
                'ip_address' => $request->ip(),
                'user_agent' => mb_substr((string) $request->userAgent(), 0, 500),
                'status' => 'two_factor_pending',
                'logged_in_at' => now(),
            ]);

            return redirect()->route('two-factor.login');
        }

        if ($user && $user->must_change_password) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            $request->session()->put('first_login_user_id', $user->id);

            return redirect()->route('first-login.password.show');
        }

        $request->session()->regenerate();

        if ($user) {
            LoginHistory::query()->create([
                'user_id' => $user->id,
                'email' => $user->email,
                'ip_address' => $request->ip(),
                'user_agent' => mb_substr((string) $request->userAgent(), 0, 500),
                'status' => 'success',
                'logged_in_at' => now(),
            ]);
        }

        $fallback = match (true) {
            $user?->isAdmin() => route('admin.index'),
            $user?->isInstructor() => route('teacher.index'),
            default => route('home'),
        };

        return redirect()->intended($fallback);
    }

    public function showTwoFactorChallenge(Request $request): Response|RedirectResponse
    {
        $userId = $request->session()->get('two_factor_login_id');
        if (! $userId) {
            return redirect()->route('login');
        }

        return Inertia::render('Auth/TwoFactorChallenge');
    }

    public function verifyTwoFactorChallenge(Request $request, TotpService $totp): RedirectResponse
    {
        $userId = $request->session()->get('two_factor_login_id');
        if (! $userId) {
            return redirect()->route('login');
        }

        $validated = $request->validate([
            'code' => ['nullable', 'string', 'max:24'],
            'recovery_code' => ['nullable', 'string', 'max:32'],
        ]);

        $user = User::query()->find($userId);
        if (! $user || ! $user->hasTwoFactorEnabled()) {
            $request->session()->forget(['two_factor_login_id', 'two_factor_login_remember']);

            return redirect()->route('login');
        }

        $codeInput = trim((string) ($validated['code'] ?? ''));
        $recoveryInput = strtoupper(trim((string) ($validated['recovery_code'] ?? '')));
        $verified = false;

        if ($codeInput !== '' && $totp->verifyCode((string) $user->two_factor_secret, $codeInput)) {
            $verified = true;
        } elseif ($recoveryInput !== '') {
            $recoveryCodes = is_array($user->two_factor_recovery_codes) ? $user->two_factor_recovery_codes : [];
            $remaining = [];
            foreach ($recoveryCodes as $stored) {
                if (! $verified && hash_equals(strtoupper((string) $stored), $recoveryInput)) {
                    $verified = true;

                    continue;
                }
                $remaining[] = $stored;
            }
            if ($verified) {
                $user->forceFill(['two_factor_recovery_codes' => $remaining])->save();
            }
        }

        if (! $verified) {
            LoginHistory::query()->create([
                'user_id' => $user->id,
                'email' => $user->email,
                'ip_address' => $request->ip(),
                'user_agent' => mb_substr((string) $request->userAgent(), 0, 500),
                'status' => 'two_factor_failed',
                'logged_in_at' => now(),
            ]);

            return back()->withErrors([
                'code' => 'Invalid authentication code or recovery code.',
            ]);
        }

        $remember = (bool) $request->session()->get('two_factor_login_remember', false);
        $request->session()->forget(['two_factor_login_id', 'two_factor_login_remember']);

        if ($user->must_change_password) {
            $request->session()->put('first_login_user_id', $user->id);

            return redirect()->route('first-login.password.show');
        }

        Auth::login($user, $remember);
        $request->session()->regenerate();

        LoginHistory::query()->create([
            'user_id' => $user->id,
            'email' => $user->email,
            'ip_address' => $request->ip(),
            'user_agent' => mb_substr((string) $request->userAgent(), 0, 500),
            'status' => 'success',
            'logged_in_at' => now(),
        ]);

        $fallback = match (true) {
            $user->isAdmin() => route('admin.index'),
            $user->isInstructor() => route('teacher.index'),
            default => route('home'),
        };

        return redirect()->intended($fallback);
    }

    public function showRegister(): Response
    {
        return Inertia::render('Auth/Auth', [
            'initialMode' => 'register',
            'oauthConfigured' => $this->oauthConfigured(),
        ]);
    }

    public function register(Request $request): RedirectResponse
    {
        $settings = SiteSetting::current();

        if (! $settings->allow_registration) {
            return back()->with('error', 'New registrations are currently disabled by the administrator.');
        }

        $allowedRoles = $settings->allow_teacher_registration
            ? ['student', 'instructor', 'teacher']
            : ['student'];

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'role' => ['required', Rule::in($allowedRoles)],
            'headline' => ['nullable', 'string', 'max:140'],
        ]);

        $normalizedRole = $validated['role'] === 'teacher' ? 'instructor' : $validated['role'];
        $needsTeacherApproval = $normalizedRole === 'instructor' && (bool) $settings->require_teacher_approval;

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => $validated['password'],
            'role' => $needsTeacherApproval ? 'student' : $normalizedRole,
            'teacher_approval_status' => $needsTeacherApproval ? 'pending' : 'approved',
            'teacher_approved_at' => $normalizedRole === 'instructor' && ! $needsTeacherApproval ? now() : null,
            'headline' => ($validated['headline'] ?? null)
                ?: ($needsTeacherApproval
                    ? 'Teacher Applicant (Pending Approval)'
                    : ($normalizedRole === 'instructor' ? 'Teacher / Assessment Author' : 'Candidate')),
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

        Auth::login($user);
        $request->session()->regenerate();

        $user->sendEmailVerificationNotification();

        $message = $needsTeacherApproval
            ? 'Account created! Verify your email while an administrator reviews your instructor request.'
            : 'Account created! Please verify your email address using the link we sent to your inbox.';

        return redirect()->route('verification.notice')
            ->with('success', $message);
    }

    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('home');
    }

    /**
     * @return array<string, bool>
     */
    private function oauthConfigured(): array
    {
        return [
            'google' => ! empty(config('services.google.client_id')) && ! empty(config('services.google.client_secret')),
            'facebook' => ! empty(config('services.facebook.client_id')) && ! empty(config('services.facebook.client_secret')),
            'x' => ! empty(config('services.x.client_id')) && ! empty(config('services.x.client_secret')),
        ];
    }
}
