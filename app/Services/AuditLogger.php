<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

class AuditLogger
{
    /**
     * Record a sensitive platform or studio audit event without interrupting primary flow.
     *
     * @param  array<string, mixed>  $metadata
     */
    public static function record(
        ?User $actor,
        string $action,
        ?Model $target = null,
        ?string $targetLabel = null,
        array $metadata = [],
        ?Request $request = null
    ): AuditLog {
        $resolvedRequest = $request ?? (app()->bound('request') ? request() : null);

        return AuditLog::create([
            'actor_id' => $actor?->id,
            'action' => $action,
            'target_type' => $target ? class_basename($target) : null,
            'target_id' => $target?->getKey(),
            'target_label' => $targetLabel,
            'metadata' => $metadata !== [] ? $metadata : null,
            'ip_address' => $resolvedRequest instanceof Request ? $resolvedRequest->ip() : null,
            'created_at' => now(),
        ]);
    }
}
