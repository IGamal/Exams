<?php

namespace App\Http\Controllers;

use App\Models\AiUsageLog;
use App\Models\SiteSetting;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionTier;
use App\Models\UserNotification;
use App\Services\AuditLogger;
use App\Services\PaymobService;
use App\Services\PlanEntitlementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;
use Throwable;

class SubscriptionController extends Controller
{
    public function __construct(
        private readonly PlanEntitlementService $entitlements,
        private readonly PaymobService $paymob,
    ) {}

    public function index(Request $request): Response
    {
        $user = $request->user();
        $hasTables = Schema::hasTable('subscription_tiers')
            && Schema::hasTable('subscription_features')
            && Schema::hasTable('subscription_tier_features');

        $features = [];
        $tiers = [];

        if ($hasTables) {
            $featureModels = SubscriptionFeature::query()
                ->where('is_active', true)
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get();

            $tierModels = SubscriptionTier::query()
                ->where('is_active', true)
                ->with('tierFeatures')
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get();

            $features = $featureModels
                ->map(fn (SubscriptionFeature $feat): array => [
                    'id' => $feat->id,
                    'key' => $feat->key,
                    'name_en' => $feat->name_en,
                    'name_ar' => $feat->name_ar,
                    'description_en' => $feat->description_en ?? '',
                    'description_ar' => $feat->description_ar ?? '',
                    'category' => $feat->category,
                    'value_type' => $feat->value_type,
                    'is_pro_only' => (bool) $feat->is_pro_only,
                ])
                ->values()
                ->all();

            $tiers = $tierModels->map(function (SubscriptionTier $tier) use ($featureModels): array {
                $pivotsByFeatureId = $tier->tierFeatures->keyBy('subscription_feature_id');
                $featureMap = [];
                $enabledCount = 0;

                foreach ($featureModels as $feat) {
                    $pivot = $pivotsByFeatureId->get($feat->id);
                    $isEnabled = false;
                    $limitValue = null;

                    if (! ($feat->is_pro_only && ! $tier->is_pro)) {
                        if ($pivot !== null) {
                            $isEnabled = (bool) $pivot->is_enabled;
                            $limitValue = $pivot->limit_value !== null ? (int) $pivot->limit_value : null;
                        } else {
                            $isEnabled = ! $feat->is_pro_only;
                        }
                    }

                    if ($isEnabled) {
                        $enabledCount++;
                    }

                    $featureMap[$feat->key] = [
                        'enabled' => $isEnabled,
                        'limit_value' => $isEnabled ? $limitValue : null,
                    ];
                }

                $monthlyPricing = $this->paymob->resolveAmountAndCurrency($tier, 'monthly');
                $yearlyPricing = $this->paymob->resolveAmountAndCurrency($tier, 'yearly');

                return [
                    'id' => $tier->id,
                    'slug' => $tier->slug,
                    'name_en' => $tier->name_en,
                    'name_ar' => $tier->name_ar,
                    'description_en' => $tier->description_en ?? '',
                    'description_ar' => $tier->description_ar ?? '',
                    'audience' => $tier->audience,
                    'price_monthly' => (float) $tier->price_monthly,
                    'price_yearly' => (float) $tier->price_yearly,
                    'currency' => $tier->currency,
                    'paymob_monthly_amount' => $monthlyPricing['amount'],
                    'paymob_yearly_amount' => $yearlyPricing['amount'],
                    'paymob_currency' => $monthlyPricing['currency'],
                    'badge_color' => $tier->badge_color ?: '#4f46e5',
                    'is_pro' => (bool) $tier->is_pro,
                    'is_featured' => (bool) $tier->is_featured,
                    'is_default' => (bool) $tier->is_default,
                    'enabled_features_count' => $enabledCount,
                    'features' => $featureMap,
                ];
            })->values()->all();
        }

        $current = null;
        $usage = null;
        $paymentHistory = [];

        if ($user) {
            $current = $this->entitlements->describeUserSubscription($user);
            $settings = SiteSetting::current();

            $aiMonthlyLimit = $this->entitlements->featureLimit($user, 'ai_monthly_quota');
            $siteAiMonthlyLimit = (int) ($settings->ai_monthly_quota ?? 300);
            if (! $user->isAdmin() && $siteAiMonthlyLimit > 0) {
                $aiMonthlyLimit = $aiMonthlyLimit !== null
                    ? min($aiMonthlyLimit, $siteAiMonthlyLimit)
                    : $siteAiMonthlyLimit;
            }

            $aiMonthUsed = Schema::hasTable('ai_usage_logs')
                ? AiUsageLog::query()
                    ->where('user_id', $user->id)
                    ->where('created_at', '>=', now()->startOfMonth())
                    ->whereIn('status', ['success', 'fallback'])
                    ->count()
                : 0;

            $practiceUsed30d = $user->attempts()
                ->where('is_practice', true)
                ->where('created_at', '>=', now()->subDays(30))
                ->count();

            $unlimitedPractice = $this->entitlements->canUseFeature($user, 'unlimited_practice_mistake_bank');

            $usage = [
                'ai_month_used' => $aiMonthUsed,
                'ai_monthly_limit' => $aiMonthlyLimit,
                'practice_30d_used' => $practiceUsed30d,
                'unlimited_practice' => $unlimitedPractice,
                'practice_limit' => $unlimitedPractice ? null : 3,
            ];

            if (Schema::hasTable('subscription_payments')) {
                $paymentHistory = SubscriptionPayment::query()
                    ->with('tier:id,name_en,name_ar,slug')
                    ->where('user_id', $user->id)
                    ->orderByDesc('id')
                    ->limit(10)
                    ->get()
                    ->map(fn (SubscriptionPayment $p): array => [
                        'id' => $p->id,
                        'merchant_order_id' => $p->merchant_order_id,
                        'paymob_transaction_id' => $p->paymob_transaction_id,
                        'billing_cycle' => $p->billing_cycle,
                        'amount' => round($p->amount_cents / 100, 2),
                        'currency' => $p->currency,
                        'status' => $p->status,
                        'provider' => $p->provider,
                        'failure_reason' => $p->failure_reason,
                        'tier' => $p->tier ? [
                            'id' => $p->tier->id,
                            'name_en' => $p->tier->name_en,
                            'name_ar' => $p->tier->name_ar,
                        ] : null,
                        'paid_at' => $p->paid_at?->toIso8601String(),
                        'created_at' => $p->created_at?->toIso8601String(),
                    ])
                    ->values()
                    ->all();
            }
        }

        return Inertia::render('Subscription/Plans', [
            'tiers' => $tiers,
            'features' => $features,
            'categories' => SubscriptionFeature::CATEGORIES,
            'current' => $current,
            'usage' => $usage,
            'paymentHistory' => $paymentHistory,
            'paymob' => [
                'configured' => $this->paymob->isConfigured(),
                'mode' => $this->paymob->mode(),
                'currency' => strtoupper(trim((string) config('services.paymob.currency', 'EGP'))) ?: 'USD',
                'usd_rate' => max(0.01, (float) config('services.paymob.usd_rate', 50)),
            ],
            'isAdminAccount' => (bool) ($user?->isAdmin()),
            'defaultAudience' => match (true) {
                $user?->isAdmin() => 'all',
                $user?->isInstructor() => 'teacher',
                $user !== null => 'student',
                default => 'all',
            },
        ]);
    }

    public function subscribe(Request $request): SymfonyResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);

        $validated = $request->validate([
            'tier_id' => ['required', 'integer', 'exists:subscription_tiers,id'],
            'billing_cycle' => ['required', Rule::in(['monthly', 'yearly'])],
        ]);

        $tier = SubscriptionTier::query()
            ->where('is_active', true)
            ->find($validated['tier_id']);

        if (! $tier) {
            throw ValidationException::withMessages([
                'tier_id' => 'This subscription plan is currently unavailable.',
            ]);
        }

        if (! $user->isAdmin()) {
            if ($tier->audience === 'teacher' && ! $user->isInstructor()) {
                throw ValidationException::withMessages([
                    'tier_id' => 'Teacher and Academy plans require an instructor account.',
                ]);
            }

            if ($tier->audience === 'student' && $user->isInstructor()) {
                throw ValidationException::withMessages([
                    'tier_id' => 'This tier is exclusively for student accounts; Teacher Pro includes all student tools.',
                ]);
            }
        }

        $billingCycle = (string) $validated['billing_cycle'];
        $isFreeTier = (bool) $tier->is_default || ($tier->price_monthly <= 0 && $tier->price_yearly <= 0);

        if ($isFreeTier) {
            $user->forceFill([
                'subscription_tier_id' => $tier->id,
                'subscription_expires_at' => null,
            ])->save();

            AuditLogger::record(
                $user,
                'subscription.subscribed',
                $tier,
                $tier->name_en,
                ['tier_slug' => $tier->slug, 'billing_cycle' => $billingCycle, 'provider' => 'free'],
                $request
            );

            return back()->with('success', "Subscription updated to {$tier->name_en}.");
        }

        if (! $this->paymob->isConfigured()) {
            throw ValidationException::withMessages([
                'tier_id' => 'Paymob payment gateway credentials are not configured in .env yet.',
            ]);
        }

        $pricing = $this->paymob->resolveAmountAndCurrency($tier, $billingCycle);
        $merchantOrderId = 'SUB-'.$user->id.'-'.now()->format('YmdHis').'-'.Str::upper(Str::random(6));

        $payment = SubscriptionPayment::create([
            'user_id' => $user->id,
            'subscription_tier_id' => $tier->id,
            'billing_cycle' => $billingCycle,
            'amount_cents' => $pricing['amount_cents'],
            'currency' => $pricing['currency'],
            'status' => 'pending',
            'provider' => 'paymob',
            'merchant_order_id' => $merchantOrderId,
        ]);

        try {
            $checkout = $this->paymob->createSubscriptionCheckout($payment, $user, $tier);
        } catch (Throwable $e) {
            $payment->update([
                'status' => 'failed',
                'failure_reason' => substr($e->getMessage(), 0, 250),
            ]);

            throw ValidationException::withMessages([
                'tier_id' => $e->getMessage(),
            ]);
        }

        $payment->update([
            'checkout_url' => $checkout['checkout_url'],
            'paymob_intention_id' => $checkout['paymob_intention_id'],
            'paymob_order_id' => $checkout['paymob_order_id'],
            'raw_payload' => $checkout['raw_payload'],
        ]);

        return Inertia::location($checkout['checkout_url']);
    }

    public function paymobWebhook(Request $request): JsonResponse
    {
        $payload = $request->all();
        $hmac = (string) ($request->query('hmac') ?: ($payload['hmac'] ?? ''));

        if (! $this->paymob->verifyHmac($payload, $hmac, true)) {
            return response()->json(['ok' => false, 'message' => 'Invalid HMAC signature.'], 403);
        }

        $this->processPaymobTransaction($payload, true, $request);

        return response()->json(['ok' => true]);
    }

    public function paymobCallback(Request $request): RedirectResponse
    {
        $query = $request->query();
        $hmac = (string) ($query['hmac'] ?? '');

        if (! $this->paymob->verifyHmac($query, $hmac, false)) {
            return redirect()
                ->route('subscription.index')
                ->with('error', 'Paymob signature verification failed.');
        }

        $payment = $this->processPaymobTransaction($query, false, $request);

        if ($payment && $payment->isPaid()) {
            $tierName = $payment->tier?->name_en ?? 'Pro Plan';

            return redirect()
                ->route('subscription.index')
                ->with('success', "Paymob payment confirmed. Subscription updated to {$tierName}.");
        }

        if ($payment && $payment->isPending()) {
            return redirect()
                ->route('subscription.index')
                ->with('error', 'Your Paymob payment is pending confirmation. Your plan will activate as soon as it clears.');
        }

        return redirect()
            ->route('subscription.index')
            ->with('error', 'Paymob payment was declined or cancelled.');
    }

    public function cancel(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);

        $freeTier = SubscriptionTier::query()
            ->where('is_default', true)
            ->where('is_active', true)
            ->first();

        $user->forceFill([
            'subscription_tier_id' => $freeTier?->id,
            'subscription_expires_at' => null,
        ])->save();

        AuditLogger::record(
            $user,
            'subscription.cancelled',
            $freeTier,
            $freeTier?->name_en ?? 'Free',
            [],
            $request
        );

        return back()->with('success', 'Subscription reverted to the Free plan.');
    }

    /**
     * Idempotently reconcile a verified Paymob callback or webhook payload inside a transaction lock.
     *
     * @param  array<string, mixed>  $payload
     */
    protected function processPaymobTransaction(
        array $payload,
        bool $isWebhook,
        Request $request
    ): ?SubscriptionPayment {
        $obj = ($isWebhook && isset($payload['obj']) && is_array($payload['obj']))
            ? $payload['obj']
            : $payload;

        $merchantOrderId = $obj['merchant_order_id']
            ?? (is_array($obj['order'] ?? null) ? ($obj['order']['merchant_order_id'] ?? null) : null);

        $paymobOrderId = is_array($obj['order'] ?? null)
            ? ($obj['order']['id'] ?? null)
            : ($obj['order'] ?? ($obj['order_id'] ?? null));

        $txnId = isset($obj['id']) && $obj['id'] !== '' ? (string) $obj['id'] : null;
        $success = $this->paymob->isTruthy($obj['success'] ?? false);
        $pending = $this->paymob->isTruthy($obj['pending'] ?? false);
        $amountCents = (int) ($obj['amount_cents'] ?? 0);

        if (! $merchantOrderId && ! $paymobOrderId) {
            return null;
        }

        return DB::transaction(function () use (
            $merchantOrderId,
            $paymobOrderId,
            $txnId,
            $success,
            $pending,
            $amountCents,
            $payload,
            $obj,
            $request
        ): ?SubscriptionPayment {
            $query = SubscriptionPayment::query()->lockForUpdate();

            if ($merchantOrderId) {
                $query->where('merchant_order_id', (string) $merchantOrderId);
            } else {
                $query->where('paymob_order_id', (string) $paymobOrderId);
            }

            $payment = $query->first();

            if (! $payment && $merchantOrderId && $paymobOrderId) {
                $payment = SubscriptionPayment::query()
                    ->where('paymob_order_id', (string) $paymobOrderId)
                    ->lockForUpdate()
                    ->first();
            }

            if (! $payment) {
                return null;
            }

            if ($payment->isPaid()) {
                return $payment->load('tier');
            }

            if ($success && ! $pending) {
                if ($amountCents > 0 && $amountCents < $payment->amount_cents) {
                    $payment->update([
                        'status' => 'failed',
                        'paymob_transaction_id' => $txnId,
                        'failure_reason' => 'Paid amount mismatch.',
                        'raw_payload' => $payload,
                    ]);

                    return $payment->load('tier');
                }

                $tier = SubscriptionTier::query()->find($payment->subscription_tier_id);
                $user = $payment->user;

                if (! $tier || ! $user) {
                    return $payment;
                }

                $expiresAt = $payment->billing_cycle === 'yearly'
                    ? now()->addYear()
                    : now()->addMonth();

                $payment->update([
                    'status' => 'paid',
                    'paymob_order_id' => $paymobOrderId ? (string) $paymobOrderId : $payment->paymob_order_id,
                    'paymob_transaction_id' => $txnId,
                    'paid_at' => now(),
                    'raw_payload' => $payload,
                ]);

                $user->forceFill([
                    'subscription_tier_id' => $tier->id,
                    'subscription_expires_at' => $expiresAt,
                ])->save();

                AuditLogger::record(
                    $user,
                    'subscription.paid',
                    $tier,
                    $tier->name_en,
                    [
                        'provider' => 'paymob',
                        'merchant_order_id' => $payment->merchant_order_id,
                        'paymob_transaction_id' => $txnId,
                        'amount_cents' => $payment->amount_cents,
                        'currency' => $payment->currency,
                        'billing_cycle' => $payment->billing_cycle,
                        'expires_at' => $expiresAt->toIso8601String(),
                    ],
                    $request
                );

                if (Schema::hasTable('user_notifications')) {
                    UserNotification::notifyUser(
                        $user->id,
                        'subscription_updated',
                        "Payment confirmed: {$tier->name_en}",
                        "تم تأكيد الدفع وتفعيل باقة {$tier->name_ar}",
                        "Your {$payment->billing_cycle} {$tier->name_en} subscription is now active via Paymob.",
                        "تم تفعيل اشتراكك ({$tier->name_ar}) بنجاح عبر Paymob.",
                        route('subscription.index')
                    );
                }

                return $payment->load('tier');
            }

            if (! $pending) {
                $reason = (is_array($obj['data'] ?? null) ? ($obj['data']['message'] ?? null) : null)
                    ?? ($obj['txn_response_code'] ?? 'Payment declined or cancelled.');

                $payment->update([
                    'status' => 'failed',
                    'paymob_order_id' => $paymobOrderId ? (string) $paymobOrderId : $payment->paymob_order_id,
                    'paymob_transaction_id' => $txnId,
                    'failure_reason' => substr((string) $reason, 0, 250),
                    'raw_payload' => $payload,
                ]);
            }

            return $payment->load('tier');
        });
    }
}
