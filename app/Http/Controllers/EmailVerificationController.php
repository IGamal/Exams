<?php

namespace App\Http\Controllers;

use Illuminate\Foundation\Auth\EmailVerificationRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class EmailVerificationController extends Controller
{
    public function notice(Request $request): Response|RedirectResponse
    {
        $user = $request->user();
        if ($user && $user->hasVerifiedEmail()) {
            return redirect()->route('home');
        }

        return Inertia::render('Auth/VerifyEmail', [
            'email' => $user?->email ?? '',
        ]);
    }

    public function verify(EmailVerificationRequest $request): RedirectResponse
    {
        $user = $request->user();
        if ($user && ! $user->hasVerifiedEmail()) {
            $request->fulfill();
        }

        $target = match (true) {
            $user?->isAdmin() => route('admin.index'),
            $user?->isInstructor() => route('teacher.index'),
            default => route('home'),
        };

        return redirect($target)->with('success', 'Your email address has been verified.');
    }

    public function resend(Request $request): RedirectResponse
    {
        $user = $request->user();
        if ($user && $user->hasVerifiedEmail()) {
            return redirect()->route('home');
        }

        $user?->sendEmailVerificationNotification();

        return back()->with('success', 'A fresh verification link has been sent to your email address.');
    }
}
