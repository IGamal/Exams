<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\ExamVoucher;
use App\Models\Group;
use App\Services\AdaptiveEngineService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StudioApiController extends Controller
{
    public function exams(Request $request): JsonResponse
    {
        $user = $request->user();

        $exams = Exam::query()
            ->managedBy($user)
            ->with('topic:id,name,slug')
            ->withCount([
                'questions as active_questions_count' => fn ($q) => $q->where('is_active', true),
                'attempts as completed_attempts_count' => fn ($q) => $q->where('status', '!=', 'in_progress')->where('is_practice', false),
            ])
            ->orderByDesc('id')
            ->get()
            ->map(fn (Exam $exam): array => [
                'id' => $exam->id,
                'title' => $exam->title,
                'slug' => $exam->slug,
                'status' => $exam->status,
                'visibility' => $exam->visibility,
                'adaptive_mode' => $exam->adaptive_mode,
                'topic' => $exam->topic?->name,
                'active_questions_count' => (int) $exam->active_questions_count,
                'completed_attempts_count' => (int) $exam->completed_attempts_count,
                'requires_voucher' => (bool) $exam->requires_voucher,
                'access_price' => $exam->access_price,
                'access_currency' => $exam->access_currency,
                'take_url' => route('exams.take', $exam),
            ])
            ->values();

        return response()->json([
            'ok' => true,
            'count' => $exams->count(),
            'exams' => $exams,
        ]);
    }

    public function examResults(Request $request, Exam $exam, AdaptiveEngineService $engine): JsonResponse
    {
        $user = $request->user();
        abort_unless($exam->isManagedBy($user), 403);

        $attempts = ExamAttempt::query()
            ->where('exam_id', $exam->id)
            ->where('status', '!=', 'in_progress')
            ->where('is_practice', false)
            ->with(['user:id,name,email', 'certificate:id,attempt_id,certificate_code'])
            ->orderByDesc('completed_at')
            ->limit(200)
            ->get()
            ->map(fn (ExamAttempt $a): array => [
                'attempt_id' => $a->id,
                'student' => $a->user ? [
                    'id' => $a->user->id,
                    'name' => $a->user->name,
                    'email' => $a->user->email,
                ] : null,
                'status' => $a->status,
                'final_score' => $a->final_score,
                'theta' => $a->current_theta,
                'se' => $a->current_se,
                'proficiency_band' => $engine->proficiencyBand((float) $a->current_theta),
                'passed' => (bool) $a->passed,
                'questions_answered' => (int) $a->questions_answered,
                'correct_count' => (int) $a->correct_count,
                'integrity_risk_score' => (int) $a->integrity_risk_score,
                'certificate_code' => $a->certificate?->certificate_code,
                'completed_at' => $a->completed_at?->toIso8601String(),
            ])
            ->values();

        return response()->json([
            'ok' => true,
            'exam' => [
                'id' => $exam->id,
                'title' => $exam->title,
            ],
            'count' => $attempts->count(),
            'results' => $attempts,
        ]);
    }

    public function groups(Request $request): JsonResponse
    {
        $user = $request->user();

        $groups = Group::query()
            ->managedBy($user)
            ->withCount(['students', 'assignments'])
            ->orderByDesc('id')
            ->get()
            ->map(fn (Group $g): array => [
                'id' => $g->id,
                'name' => $g->name,
                'code' => $g->code,
                'is_active' => (bool) $g->is_active,
                'students_count' => (int) $g->students_count,
                'assignments_count' => (int) $g->assignments_count,
            ])
            ->values();

        return response()->json([
            'ok' => true,
            'count' => $groups->count(),
            'groups' => $groups,
        ]);
    }

    public function createVouchers(Request $request, Exam $exam): JsonResponse
    {
        $user = $request->user();
        abort_unless($exam->isManagedBy($user), 403);

        $validated = $request->validate([
            'quantity' => ['nullable', 'integer', 'min:1', 'max:50'],
            'max_uses' => ['nullable', 'integer', 'min:1', 'max:500'],
            'label' => ['nullable', 'string', 'max:120'],
            'price' => ['nullable', 'numeric', 'min:0', 'max:99999'],
            'currency' => ['nullable', 'string', 'max:10'],
            'expires_at' => ['nullable', 'date'],
        ]);

        $qty = (int) ($validated['quantity'] ?? 1);
        $maxUses = (int) ($validated['max_uses'] ?? 1);
        $price = isset($validated['price']) ? (float) $validated['price'] : $exam->access_price;
        $currency = $validated['currency'] ?? $exam->access_currency ?? 'USD';

        $created = DB::transaction(function () use ($exam, $user, $qty, $maxUses, $validated, $price, $currency): array {
            $list = [];
            for ($i = 0; $i < $qty; $i++) {
                $voucher = ExamVoucher::query()->create([
                    'exam_id' => $exam->id,
                    'created_by' => $user->id,
                    'code' => ExamVoucher::generateUniqueCode('EXM'),
                    'label' => $validated['label'] ?? null,
                    'max_uses' => $maxUses,
                    'uses_count' => 0,
                    'price' => $price,
                    'currency' => $currency,
                    'expires_at' => $validated['expires_at'] ?? null,
                    'is_active' => true,
                ]);
                $list[] = [
                    'id' => $voucher->id,
                    'code' => $voucher->code,
                    'max_uses' => $voucher->max_uses,
                    'price' => $voucher->price,
                    'currency' => $voucher->currency,
                ];
            }

            return $list;
        });

        return response()->json([
            'ok' => true,
            'count' => count($created),
            'vouchers' => $created,
        ], 201);
    }
}
