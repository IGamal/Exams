<?php

namespace App\Http\Controllers;

use App\Models\UserNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function markRead(Request $request, UserNotification $notification): JsonResponse|RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null && $notification->user_id === $user->id, 403);

        if ($notification->read_at === null) {
            $notification->update(['read_at' => now()]);
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'ok' => true,
                'unread_count' => UserNotification::query()->where('user_id', $user->id)->whereNull('read_at')->count(),
            ]);
        }

        return back();
    }

    public function markAllRead(Request $request): JsonResponse|RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);

        UserNotification::query()
            ->where('user_id', $user->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'ok' => true,
                'unread_count' => 0,
            ]);
        }

        return back();
    }
}
