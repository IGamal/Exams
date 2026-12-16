<?php

namespace App\Services;

use App\Models\TeacherWebhook;
use Illuminate\Support\Facades\Http;

class WebhookDispatcherService
{
    /**
     * Dispatch a signed HMAC-SHA256 webhook event to all active endpoints owned by the teacher.
     *
     * @param  array<string, mixed>  $data
     */
    public function dispatch(int $teacherUserId, string $event, array $data): int
    {
        $webhooks = TeacherWebhook::query()
            ->where('user_id', $teacherUserId)
            ->where('is_active', true)
            ->get();

        $sentCount = 0;

        foreach ($webhooks as $webhook) {
            $subscribed = $webhook->events ?? [];
            if (is_array($subscribed) && $subscribed !== [] && ! in_array($event, $subscribed, true)) {
                continue;
            }

            $this->sendToWebhook($webhook, $event, $data);
            $sentCount++;
        }

        return $sentCount;
    }

    /**
     * Send a test ping event to a single webhook and return delivery telemetry.
     *
     * @return array{ok: bool, status_code: ?int, error: ?string}
     */
    public function ping(TeacherWebhook $webhook): array
    {
        return $this->sendToWebhook($webhook, 'webhook.test', [
            'message' => 'Adaptive Exams webhook connectivity verification.',
            'webhook_id' => $webhook->id,
            'webhook_name' => $webhook->name,
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: bool, status_code: ?int, error: ?string}
     */
    private function sendToWebhook(TeacherWebhook $webhook, string $event, array $data): array
    {
        $body = [
            'event' => $event,
            'timestamp' => now()->toIso8601String(),
            'data' => $data,
        ];

        $json = json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}';
        $signature = hash_hmac('sha256', $json, (string) $webhook->secret);

        try {
            $response = Http::timeout(5)
                ->withHeaders([
                    'Content-Type' => 'application/json',
                    'User-Agent' => 'AdaptiveExams-Webhooks/1.0',
                    'X-AdaptiveExams-Event' => $event,
                    'X-Webhook-Signature' => $signature,
                ])
                ->withBody($json, 'application/json')
                ->post($webhook->url);

            $status = $response->status();
            $ok = $response->successful();

            $webhook->update([
                'last_triggered_at' => now(),
                'last_status_code' => $status,
                'last_error' => $ok ? null : "HTTP {$status}",
            ]);

            return [
                'ok' => $ok,
                'status_code' => $status,
                'error' => $ok ? null : "HTTP {$status}",
            ];
        } catch (\Throwable $e) {
            $webhook->update([
                'last_triggered_at' => now(),
                'last_status_code' => null,
                'last_error' => mb_substr($e->getMessage(), 0, 250),
            ]);

            return [
                'ok' => false,
                'status_code' => null,
                'error' => $e->getMessage(),
            ];
        }
    }
}
