<?php

namespace App\Http\Controllers;

use App\Exceptions\AiGovernanceException;
use App\Models\AttemptAnswer;
use App\Models\Exam;
use App\Models\ExamVoucher;
use App\Models\Question;
use App\Models\TeacherApiToken;
use App\Models\TeacherBranding;
use App\Models\TeacherWebhook;
use App\Models\User;
use App\Services\AdaptiveEngineService;
use App\Services\AiQuestionGeneratorService;
use App\Services\AuditLogger;
use App\Services\PlanEntitlementService;
use App\Services\WebhookDispatcherService;
use App\Support\CsvExporter;
use App\Support\MediaStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StudioProController extends Controller
{
    public function __construct(private readonly PlanEntitlementService $entitlements) {}

    public function updateBranding(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);
        $this->authorizeProFeature($user, 'custom_branding');

        $validated = $request->validate([
            'academy_name' => ['nullable', 'string', 'max:150'],
            'academy_tagline' => ['nullable', 'string', 'max:220'],
            'brand_color' => ['nullable', 'string', 'max:20', 'regex:/^#[0-9A-Fa-f]{3,8}$/'],
            'certificate_signer_name' => ['nullable', 'string', 'max:140'],
            'certificate_signer_title' => ['nullable', 'string', 'max:140'],
            'report_footer_note' => ['nullable', 'string', 'max:255'],
            'show_platform_branding' => ['boolean'],
            'logo' => ['nullable', 'image', 'max:2048'],
            'certificate_signature' => ['nullable', 'image', 'max:2048'],
            'remove_logo' => ['nullable', 'boolean'],
            'remove_certificate_signature' => ['nullable', 'boolean'],
        ]);

        $branding = TeacherBranding::query()->firstOrNew(['user_id' => $user->id]);

        $logoPath = $branding->logo_path;
        if ($request->hasFile('logo')) {
            MediaStorage::deletePublicFile($logoPath);
            $logoPath = $request->file('logo')->store('teacher-branding', 'public');
        } elseif ($request->boolean('remove_logo') && $logoPath) {
            MediaStorage::deletePublicFile($logoPath);
            $logoPath = null;
        }

        $signaturePath = $branding->certificate_signature_path;
        if ($request->hasFile('certificate_signature')) {
            MediaStorage::deletePublicFile($signaturePath);
            $signaturePath = $request->file('certificate_signature')->store('teacher-branding', 'public');
        } elseif ($request->boolean('remove_certificate_signature') && $signaturePath) {
            MediaStorage::deletePublicFile($signaturePath);
            $signaturePath = null;
        }

        $branding->fill([
            'academy_name' => $this->nullableTrim($validated['academy_name'] ?? null),
            'academy_tagline' => $this->nullableTrim($validated['academy_tagline'] ?? null),
            'brand_color' => $validated['brand_color'] ?: '#4f46e5',
            'logo_path' => $logoPath,
            'certificate_signature_path' => $signaturePath,
            'certificate_signer_name' => $this->nullableTrim($validated['certificate_signer_name'] ?? null),
            'certificate_signer_title' => $this->nullableTrim($validated['certificate_signer_title'] ?? null),
            'report_footer_note' => $this->nullableTrim($validated['report_footer_note'] ?? null),
            'show_platform_branding' => (bool) ($validated['show_platform_branding'] ?? true),
        ]);
        $branding->save();

        AuditLogger::record(
            $user,
            'teacher.branding_updated',
            $branding,
            $branding->academy_name ?: $user->name,
            ['brand_color' => $branding->brand_color],
            $request
        );

        return back()->with('success', 'White-label academy branding updated.');
    }

    public function translateExam(Request $request, Exam $exam, AiQuestionGeneratorService $ai): RedirectResponse
    {
        $user = $request->user();
        abort_unless($exam->isManagedBy($user), 403);
        $this->authorizeProFeature($user, 'ai_exam_translator');

        $validated = $request->validate([
            'target_language' => ['required', Rule::in(['en', 'ar'])],
            'mode' => ['nullable', Rule::in(['duplicate', 'in_place'])],
        ]);

        $mode = $validated['mode'] ?? 'duplicate';
        $exam->load('questions');

        try {
            $result = $ai->translateExam($exam, $validated['target_language'], $user);
        } catch (AiGovernanceException $e) {
            return back()->with('error', $e->getMessage());
        }

        $translatedQuestionsById = collect($result['questions'])->keyBy('id');

        if ($mode === 'in_place') {
            DB::transaction(function () use ($exam, $result, $translatedQuestionsById): void {
                $exam->update([
                    'title' => $result['exam']['title'],
                    'description' => $result['exam']['description'] !== '' ? $result['exam']['description'] : $exam->description,
                ]);

                foreach ($exam->questions as $q) {
                    $tq = $translatedQuestionsById->get($q->id);
                    if (! $tq) {
                        continue;
                    }
                    $q->update([
                        'stem' => $tq['stem'],
                        'options' => $tq['options'],
                        'answer_config' => $tq['answer_config'],
                        'explanation' => $tq['explanation'],
                        'hint' => $tq['hint'],
                    ]);
                }
            });

            AuditLogger::record(
                $user,
                'exam.ai_translated',
                $exam,
                "{$exam->title} (in-place → {$validated['target_language']})",
                ['provider' => $result['provider'], 'mode' => 'in_place'],
                $request
            );

            return back()->with('success', "Exam translated to {$validated['target_language']} ({$result['provider']}).");
        }

        $copy = DB::transaction(function () use ($exam, $user, $result, $translatedQuestionsById): Exam {
            $newExam = Exam::query()->create([
                'topic_id' => $exam->topic_id,
                'creator_id' => $user->id,
                'title' => Str::limit($result['exam']['title'], 160, ''),
                'slug' => Str::slug($exam->title).'-'.$result['target_language'].'-'.Str::lower(Str::random(5)),
                'description' => $result['exam']['description'] !== '' ? $result['exam']['description'] : $exam->description,
                'status' => 'draft',
                'visibility' => $exam->visibility ?? Exam::VISIBILITY_PUBLIC,
                'adaptive_mode' => $exam->adaptive_mode,
                'selection_strategy' => $exam->selection_strategy ?? Exam::SELECTION_DETERMINISTIC,
                'randomesque_k' => (int) ($exam->randomesque_k ?? 3),
                'content_blueprint' => $exam->content_blueprint,
                'min_questions' => $exam->min_questions,
                'max_questions' => $exam->max_questions,
                'target_se' => $exam->target_se,
                'initial_theta' => $exam->initial_theta,
                'passing_theta' => $exam->passing_theta,
                'time_limit_minutes' => $exam->time_limit_minutes,
                'show_feedback_immediately' => $exam->show_feedback_immediately,
                'practice_enabled' => $exam->practice_enabled,
                'shuffle_options' => $exam->shuffle_options,
                'proctoring_enabled' => $exam->proctoring_enabled,
                'require_fullscreen' => $exam->require_fullscreen,
                'max_violations' => $exam->max_violations,
                'require_webcam' => $exam->require_webcam,
                'webcam_interval_seconds' => $exam->webcam_interval_seconds,
                'hide_results_until_close' => $exam->hide_results_until_close,
                'auto_reminders_enabled' => $exam->auto_reminders_enabled,
            ]);

            foreach ($exam->questions as $orig) {
                $tq = $translatedQuestionsById->get($orig->id);
                $newExam->questions()->create([
                    'topic_id' => $orig->topic_id,
                    'question_type' => $orig->question_type ?? 'mcq',
                    'stem' => $tq['stem'] ?? $orig->stem,
                    'code_snippet' => $orig->code_snippet,
                    'image_path' => $orig->image_path,
                    'audio_path' => $orig->audio_path,
                    'options' => $tq['options'] ?? $orig->options,
                    'answer_config' => $tq['answer_config'] ?? $orig->answer_config,
                    'correct_option' => $orig->correct_option,
                    'explanation' => $tq['explanation'] ?? $orig->explanation,
                    'hint' => $tq['hint'] ?? $orig->hint,
                    'difficulty' => $orig->difficulty,
                    'discrimination' => $orig->discrimination,
                    'guessing' => $orig->guessing,
                    'exposure_count' => 0,
                    'is_active' => $orig->is_active,
                ]);
            }

            return $newExam;
        });

        AuditLogger::record(
            $user,
            'exam.ai_translated',
            $copy,
            "{$copy->title} (copy → {$validated['target_language']})",
            ['source_exam_id' => $exam->id, 'provider' => $result['provider']],
            $request
        );

        return redirect()
            ->route('studio.exams.show', $copy)
            ->with('success', "Translated draft created in {$validated['target_language']} ({$result['provider']}).");
    }

    public function aiItemDoctor(
        Request $request,
        Exam $exam,
        Question $question,
        AiQuestionGeneratorService $ai,
        AdaptiveEngineService $engine
    ): JsonResponse {
        $user = $request->user();
        abort_unless($exam->isManagedBy($user) && $question->exam_id === $exam->id, 403);

        if (! $this->entitlements->canUseFeature($user, 'diagnostics_auto_calibration')) {
            return response()->json([
                'ok' => false,
                'message' => 'AI Item Quality Doctor requires a Pro subscription.',
            ], 403);
        }

        $answers = AttemptAnswer::query()
            ->where('question_id', $question->id)
            ->where('grading_status', '!=', 'pending')
            ->with('attempt:id,current_theta')
            ->get();

        $total = $answers->count();
        $correct = $answers->where('is_correct', true)->count();
        $empiricalP = $total > 0 ? round(($correct / $total) * 100, 1) : null;
        $pointBiserial = $engine->computePointBiserial($answers);

        $distractors = [];
        if (in_array($question->question_type ?? 'mcq', ['mcq', 'true_false', 'multi_select'], true)) {
            $counts = [];
            foreach ($answers as $ans) {
                foreach (array_filter(explode(',', (string) $ans->selected_option)) as $optId) {
                    $k = strtolower(trim($optId));
                    $counts[$k] = ($counts[$k] ?? 0) + 1;
                }
            }
            $correctKeys = array_filter(explode(',', Question::normalizeSelection((string) $question->correct_option)));
            foreach ($question->options ?? [] as $opt) {
                $id = strtolower((string) ($opt['id'] ?? ''));
                $cnt = (int) ($counts[$id] ?? 0);
                $pct = $total > 0 ? round(($cnt / $total) * 100, 1) : 0.0;
                $isCorrect = in_array($id, $correctKeys, true);
                $distractors[] = [
                    'id' => $id,
                    'text' => (string) ($opt['text'] ?? ''),
                    'count' => $cnt,
                    'percent' => $pct,
                    'is_correct' => $isCorrect,
                    'non_functioning' => ! $isCorrect && $total >= 5 && $pct < 5.0,
                ];
            }
        }

        $locale = $request->string('locale', 'en')->toString();

        try {
            $diagnosis = $ai->diagnoseAndFixQuestion(
                question: $question,
                empiricalP: $empiricalP,
                pointBiserial: $pointBiserial,
                distractors: $distractors,
                locale: $locale,
                actor: $user
            );
        } catch (AiGovernanceException $e) {
            return response()->json([
                'ok' => false,
                'message' => $e->getMessage(),
                'reason' => $e->reason,
            ], $e->statusCode);
        }

        return response()->json([
            'ok' => true,
            'diagnosis' => $diagnosis,
        ]);
    }

    public function applyAiItemDoctor(Request $request, Exam $exam, Question $question): RedirectResponse
    {
        $user = $request->user();
        abort_unless($exam->isManagedBy($user) && $question->exam_id === $exam->id, 403);
        $this->authorizeProFeature($user, 'diagnostics_auto_calibration');

        $validated = $request->validate([
            'stem' => ['required', 'string', 'max:3000'],
            'options' => ['nullable', 'array'],
            'options.*.id' => ['required_with:options', 'string', 'max:20'],
            'options.*.text' => ['required_with:options', 'string', 'max:500'],
            'explanation' => ['nullable', 'string', 'max:2000'],
            'hint' => ['nullable', 'string', 'max:1000'],
        ]);

        $question->update([
            'stem' => trim($validated['stem']),
            'options' => ! empty($validated['options']) ? $validated['options'] : $question->options,
            'explanation' => $this->nullableTrim($validated['explanation'] ?? null),
            'hint' => $this->nullableTrim($validated['hint'] ?? null),
        ]);

        AuditLogger::record(
            $user,
            'question.ai_doctor_applied',
            $question,
            Str::limit($question->stem, 90),
            ['exam_id' => $exam->id],
            $request
        );

        return back()->with('success', "AI Item Doctor improvements applied to question #{$question->id}.");
    }

    public function storeVouchers(Request $request, Exam $exam): RedirectResponse
    {
        $user = $request->user();
        abort_unless($exam->isManagedBy($user), 403);
        $this->authorizeProFeature($user, 'paid_exam_vouchers');

        $validated = $request->validate([
            'quantity' => ['required', 'integer', 'min:1', 'max:100'],
            'max_uses' => ['nullable', 'integer', 'min:1', 'max:500'],
            'prefix' => ['nullable', 'string', 'max:8', 'regex:/^[A-Za-z0-9]+$/'],
            'label' => ['nullable', 'string', 'max:120'],
            'price' => ['nullable', 'numeric', 'min:0', 'max:99999.99'],
            'currency' => ['nullable', 'string', 'max:10'],
            'expires_at' => ['nullable', 'date'],
        ]);

        $qty = (int) $validated['quantity'];
        $maxUses = (int) ($validated['max_uses'] ?? 1);
        $prefix = $validated['prefix'] ?: 'EXM';
        $price = isset($validated['price']) ? (float) $validated['price'] : $exam->access_price;
        $currency = $validated['currency'] ?: ($exam->access_currency ?: 'USD');

        DB::transaction(function () use ($exam, $user, $qty, $maxUses, $prefix, $validated, $price, $currency): void {
            for ($i = 0; $i < $qty; $i++) {
                ExamVoucher::query()->create([
                    'exam_id' => $exam->id,
                    'created_by' => $user->id,
                    'code' => ExamVoucher::generateUniqueCode($prefix),
                    'label' => $this->nullableTrim($validated['label'] ?? null),
                    'max_uses' => $maxUses,
                    'uses_count' => 0,
                    'price' => $price,
                    'currency' => $currency,
                    'expires_at' => $validated['expires_at'] ?? null,
                    'is_active' => true,
                ]);
            }

            if (! $exam->requires_voucher) {
                $exam->update(['requires_voucher' => true]);
            }
        });

        AuditLogger::record(
            $user,
            'exam.vouchers_generated',
            $exam,
            "{$exam->title} (+{$qty} vouchers)",
            ['quantity' => $qty, 'max_uses' => $maxUses],
            $request
        );

        return back()->with('success', "Generated {$qty} exam access voucher(s).");
    }

    public function toggleVoucher(Request $request, Exam $exam, ExamVoucher $voucher): RedirectResponse
    {
        $user = $request->user();
        abort_unless($exam->isManagedBy($user) && $voucher->exam_id === $exam->id, 403);
        $this->authorizeProFeature($user, 'paid_exam_vouchers');

        $voucher->update(['is_active' => ! $voucher->is_active]);

        return back()->with('success', $voucher->is_active ? 'Voucher activated.' : 'Voucher revoked.');
    }

    public function destroyVoucher(Request $request, Exam $exam, ExamVoucher $voucher): RedirectResponse
    {
        $user = $request->user();
        abort_unless($exam->isManagedBy($user) && $voucher->exam_id === $exam->id, 403);
        $this->authorizeProFeature($user, 'paid_exam_vouchers');

        $voucher->delete();

        return back()->with('success', 'Voucher deleted.');
    }

    public function exportVouchers(Request $request, Exam $exam): StreamedResponse
    {
        $user = $request->user();
        abort_unless($exam->isManagedBy($user), 403);
        $this->authorizeProFeature($user, 'paid_exam_vouchers');

        $vouchers = $exam->vouchers()->with('redeemedBy:id,name,email')->orderByDesc('id')->get();

        return CsvExporter::download(
            Str::slug($exam->title).'-vouchers-'.now()->format('Y-m-d').'.csv',
            ['Code', 'Label', 'Price', 'Usage', 'Status', 'Expires At', 'Last Redeemed By', 'Redeemed At'],
            function (callable $writeRow) use ($vouchers): void {
                foreach ($vouchers as $v) {
                    $writeRow([
                        $v->code,
                        $v->label ?? '',
                        $v->price !== null ? number_format((float) $v->price, 2).' '.$v->currency : 'Free',
                        "{$v->uses_count}/{$v->max_uses}",
                        $v->is_active ? 'Active' : 'Revoked',
                        $v->expires_at?->toIso8601String() ?? '',
                        $v->redeemedBy?->email ?? '',
                        $v->redeemed_at?->toIso8601String() ?? '',
                    ]);
                }
            }
        );
    }

    public function storeWebhook(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);
        $this->authorizeProFeature($user, 'webhooks_api');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'url' => ['required', 'url', 'max:500'],
            'events' => ['required', 'array', 'min:1'],
            'events.*' => ['string', Rule::in(TeacherWebhook::SUPPORTED_EVENTS)],
        ]);

        $webhook = TeacherWebhook::query()->create([
            'user_id' => $user->id,
            'name' => trim($validated['name']),
            'url' => trim($validated['url']),
            'secret' => 'whsec_'.Str::random(32),
            'events' => array_values(array_unique($validated['events'])),
            'is_active' => true,
        ]);

        AuditLogger::record(
            $user,
            'teacher.webhook_created',
            $webhook,
            $webhook->name,
            ['events' => $webhook->events],
            $request
        );

        return back()
            ->with('success', "Webhook \"{$webhook->name}\" created.")
            ->with('new_webhook_secret', $webhook->secret);
    }

    public function toggleWebhook(Request $request, TeacherWebhook $webhook): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null && ($user->isAdmin() || $webhook->user_id === $user->id), 403);
        $this->authorizeProFeature($user, 'webhooks_api');

        $webhook->update(['is_active' => ! $webhook->is_active]);

        return back()->with('success', $webhook->is_active ? 'Webhook enabled.' : 'Webhook paused.');
    }

    public function pingWebhook(
        Request $request,
        TeacherWebhook $webhook,
        WebhookDispatcherService $dispatcher
    ): RedirectResponse {
        $user = $request->user();
        abort_unless($user !== null && ($user->isAdmin() || $webhook->user_id === $user->id), 403);
        $this->authorizeProFeature($user, 'webhooks_api');

        $result = $dispatcher->ping($webhook);

        if ($result['ok']) {
            return back()->with('success', "Webhook ping succeeded (HTTP {$result['status_code']}).");
        }

        return back()->with('error', 'Webhook ping failed: '.($result['error'] ?? 'Unknown error'));
    }

    public function destroyWebhook(Request $request, TeacherWebhook $webhook): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null && ($user->isAdmin() || $webhook->user_id === $user->id), 403);
        $this->authorizeProFeature($user, 'webhooks_api');

        $webhook->delete();

        return back()->with('success', 'Webhook endpoint removed.');
    }

    public function storeApiToken(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);
        $this->authorizeProFeature($user, 'webhooks_api');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'abilities' => ['nullable', 'array'],
            'abilities.*' => ['string', Rule::in(TeacherApiToken::SUPPORTED_ABILITIES)],
            'expires_days' => ['nullable', 'integer', 'min:1', 'max:365'],
        ]);

        $pair = TeacherApiToken::generateTokenPair();
        $abilities = ! empty($validated['abilities'])
            ? array_values(array_unique($validated['abilities']))
            : TeacherApiToken::SUPPORTED_ABILITIES;

        $token = TeacherApiToken::query()->create([
            'user_id' => $user->id,
            'name' => trim($validated['name']),
            'token_hash' => $pair['hash'],
            'token_prefix' => $pair['prefix'],
            'abilities' => $abilities,
            'is_active' => true,
            'expires_at' => ! empty($validated['expires_days'])
                ? now()->addDays((int) $validated['expires_days'])
                : null,
        ]);

        AuditLogger::record(
            $user,
            'teacher.api_token_created',
            $token,
            "{$token->name} ({$token->token_prefix}...)",
            ['abilities' => $abilities],
            $request
        );

        return back()
            ->with('success', 'REST API token created. Copy it now — it will not be shown again.')
            ->with('new_api_token', $pair['plain']);
    }

    public function destroyApiToken(Request $request, TeacherApiToken $token): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null && ($user->isAdmin() || $token->user_id === $user->id), 403);
        $this->authorizeProFeature($user, 'webhooks_api');

        $token->delete();

        return back()->with('success', 'REST API token revoked.');
    }

    private function authorizeProFeature(User $user, string $featureKey): void
    {
        abort_unless(
            $this->entitlements->canUseFeature($user, $featureKey),
            403,
            "This feature ({$featureKey}) requires an active Pro subscription."
        );
    }

    private function nullableTrim(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim($value);

        return $trimmed !== '' ? $trimmed : null;
    }
}
