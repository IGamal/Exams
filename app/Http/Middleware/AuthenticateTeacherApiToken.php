<?php

namespace App\Http\Middleware;

use App\Models\TeacherApiToken;
use App\Services\PlanEntitlementService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateTeacherApiToken
{
    public function __construct(private readonly PlanEntitlementService $entitlements) {}

    public function handle(Request $request, Closure $next, ?string $requiredAbility = null): Response
    {
        $rawBearer = $request->bearerToken();
        if (! is_string($rawBearer) || trim($rawBearer) === '') {
            return response()->json([
                'error' => 'missing_api_token',
                'message' => 'A valid Bearer API token is required.',
            ], 401);
        }

        $hash = hash('sha256', trim($rawBearer));
        $token = TeacherApiToken::query()
            ->with('user')
            ->where('token_hash', $hash)
            ->first();

        if (! $token || ! $token->isValid() || ! $token->user || ! $token->user->is_active || ! $token->user->isInstructor()) {
            return response()->json([
                'error' => 'invalid_api_token',
                'message' => 'API token is invalid, expired, or inactive.',
            ], 401);
        }

        if (! $this->entitlements->canUseFeature($token->user, 'webhooks_api')) {
            return response()->json([
                'error' => 'pro_subscription_required',
                'message' => 'An active Pro subscription with API access is required.',
            ], 403);
        }

        if ($requiredAbility !== null && ! $token->allowsAbility($requiredAbility)) {
            return response()->json([
                'error' => 'insufficient_scope',
                'message' => "API token lacks required ability [{$requiredAbility}].",
            ], 403);
        }

        $token->forceFill(['last_used_at' => now()])->saveQuietly();
        $request->setUserResolver(fn () => $token->user);
        $request->attributes->set('teacher_api_token', $token);

        return $next($request);
    }
}
