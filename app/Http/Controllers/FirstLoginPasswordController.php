<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class FirstLoginPasswordController extends Controller
{
    public function show(Request $request): Response|RedirectResponse
    {
        if ($request->has('signature')) {
            abort_unless($request->hasValidSignature(), 403);

            $user = User::query()->findOrFail($request->integer('user'));

            if (! $user->is_active) {
                return redirect()->route('login')
                    ->withErrors(['email' => 'This account has been suspended by an administrator.']);
            }

            if (! $user->must_change_password) {
                if (Auth::id() === $user->id) {
                    return redirect()->route('home');
                }

                return redirect()->route('login')
                    ->with('success', 'Your password is already configured. Please sign in.');
            }

            if (Auth::check() && Auth::id() !== $user->id) {
                Auth::logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }

            $request->session()->put('first_login_user_id', $user->id);
        } else {
            $userId = $request->session()->get('first_login_user_id');
            if (! $userId) {
                return redirect()->route('login');
            }

            $user = User::query()->find($userId);
            if (! $user || ! $user->is_active || ! $user->must_change_password) {
                $request->session()->forget('first_login_user_id');

                return redirect()->route('login');
            }
        }

        return Inertia::render('Auth/ForcePasswordChange', [
            'student' => [
                'name' => $user->name,
                'email' => $user->email,
            ],
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $userId = $request->session()->get('first_login_user_id');
        if (! $userId) {
            return redirect()->route('login')
                ->with('error', 'Your password setup session expired. Please sign in again.');
        }

        $user = User::query()->findOrFail($userId);

        if (! $user->is_active) {
            $request->session()->forget('first_login_user_id');

            return redirect()->route('login')
                ->withErrors(['email' => 'This account has been suspended by an administrator.']);
        }

        $validated = $request->validate([
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $user->update([
            'password' => $validated['password'],
            'must_change_password' => false,
            'email_verified_at' => $user->email_verified_at ?? now(),
        ]);

        $request->session()->forget('first_login_user_id');

        Auth::login($user);
        $request->session()->regenerate();

        return redirect()->route('home')
            ->with('success', 'Your new password has been saved and you are now signed in.');
    }
}
