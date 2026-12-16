<?php

namespace App\Services;

use App\Models\SubscriptionPayment;
use App\Models\SubscriptionTier;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class PaymobService
{
    /**
     * Determine active Paymob checkout mode ('intention', 'classic', or 'unconfigured').
     */
    public function mode(): string
    {
        $secretKey = trim((string) config('services.paymob.secret_key'));
        $publicKey = trim((string) config('services.paymob.public_key'));
        $integrationIds = $this->integrationIds();

        if ($secretKey !== '' && $publicKey !== '' && $integrationIds !== []) {
            return 'intention';
        }

        $apiKey = trim((string) config('services.paymob.api_key'));
        $iframeId = trim((string) config('services.paymob.iframe_id'));

        if ($apiKey !== '' && $iframeId !== '' && $integrationIds !== []) {
            return 'classic';
        }

        return 'unconfigured';
    }

    public function isConfigured(): bool
    {
        return $this->mode() !== 'unconfigured';
    }

    /**
     * Parse comma-separated numeric integration IDs from config.
     *
     * @return array<int, int>
     */
    public function integrationIds(): array
    {
        $raw = (string) config('services.paymob.integration_id', '');
        $parts = array_filter(array_map('trim', explode(',', $raw)));
        $ids = [];

        foreach ($parts as $part) {
            if (is_numeric($part) && (int) $part > 0) {
                $ids[] = (int) $part;
            }
        }

        return array_values(array_unique($ids));
    }

    /**
     * Compute Paymob charge amount (in minor units/cents) and currency for a subscription tier.
     *
     * @return array{amount_cents: int, currency: string, amount: float, base_amount: float, base_currency: string}
     */
    public function resolveAmountAndCurrency(SubscriptionTier $tier, string $billingCycle): array
    {
        $baseAmount = $billingCycle === 'yearly'
            ? (float) $tier->price_yearly
            : (float) $tier->price_monthly;
        $baseCurrency = strtoupper(trim((string) ($tier->currency ?: 'USD')));

        $configuredCurrency = strtoupper(trim((string) config('services.paymob.currency', '')));
        $targetCurrency = $configuredCurrency !== '' ? $configuredCurrency : $baseCurrency;
        $usdRate = max(0.01, (float) config('services.paymob.usd_rate', 50));

        $chargeAmount = $baseAmount;
        if ($baseCurrency === 'USD' && $targetCurrency !== 'USD') {
            $chargeAmount = round($baseAmount * $usdRate, 2);
        }

        return [
            'amount_cents' => (int) round($chargeAmount * 100),
            'currency' => $targetCurrency,
            'amount' => $chargeAmount,
            'base_amount' => $baseAmount,
            'base_currency' => $baseCurrency,
        ];
    }

    /**
     * Create a hosted Paymob checkout session and return URL + gateway identifiers.
     *
     * @return array{checkout_url: string, paymob_intention_id: ?string, paymob_order_id: ?string, raw_payload: array<string, mixed>}
     */
    public function createSubscriptionCheckout(
        SubscriptionPayment $payment,
        User $user,
        SubscriptionTier $tier
    ): array {
        $mode = $this->mode();
        if ($mode === 'unconfigured') {
            throw new RuntimeException('Paymob credentials are not configured.');
        }

        $baseUrl = rtrim((string) config('services.paymob.base_url', 'https://accept.paymob.com'), '/');
        $billingData = $this->buildBillingData($user);

        if ($mode === 'intention') {
            return $this->createIntentionCheckout($baseUrl, $payment, $user, $tier, $billingData);
        }

        return $this->createClassicIframeCheckout($baseUrl, $payment, $tier, $billingData);
    }

    /**
     * Verify Paymob SHA-512 HMAC signature using exact 20-field lexicographical concatenation.
     *
     * @param  array<string, mixed>  $payload
     */
    public function verifyHmac(array $payload, ?string $receivedHmac, bool $isWebhook = true): bool
    {
        $secret = trim((string) config('services.paymob.hmac_secret'));
        $hmac = strtolower(trim((string) ($receivedHmac ?? '')));

        if ($secret === '' || $hmac === '') {
            return false;
        }

        $obj = ($isWebhook && isset($payload['obj']) && is_array($payload['obj']))
            ? $payload['obj']
            : $payload;

        $orderId = is_array($obj['order'] ?? null)
            ? ($obj['order']['id'] ?? '')
            : ($obj['order'] ?? ($obj['order_id'] ?? ''));

        $sourceData = is_array($obj['source_data'] ?? null) ? $obj['source_data'] : [];
        $sourcePan = $sourceData['pan'] ?? ($obj['source_data_pan'] ?? ($obj['source_data.pan'] ?? ''));
        $sourceSubType = $sourceData['sub_type'] ?? ($obj['source_data_sub_type'] ?? ($obj['source_data.sub_type'] ?? ''));
        $sourceType = $sourceData['type'] ?? ($obj['source_data_type'] ?? ($obj['source_data.type'] ?? ''));

        $orderedValues = [
            $this->stringifyHmacField($obj['amount_cents'] ?? ''),
            $this->stringifyHmacField($obj['created_at'] ?? ''),
            $this->stringifyHmacField($obj['currency'] ?? ''),
            $this->stringifyHmacBool($obj['error_occured'] ?? false),
            $this->stringifyHmacBool($obj['has_parent_transaction'] ?? false),
            $this->stringifyHmacField($obj['id'] ?? ''),
            $this->stringifyHmacField($obj['integration_id'] ?? ''),
            $this->stringifyHmacBool($obj['is_3d_secure'] ?? false),
            $this->stringifyHmacBool($obj['is_auth'] ?? false),
            $this->stringifyHmacBool($obj['is_capture'] ?? false),
            $this->stringifyHmacBool($obj['is_refunded'] ?? false),
            $this->stringifyHmacBool($obj['is_standalone_payment'] ?? false),
            $this->stringifyHmacBool($obj['is_voided'] ?? false),
            $this->stringifyHmacField($orderId),
            $this->stringifyHmacField($obj['owner'] ?? ''),
            $this->stringifyHmacBool($obj['pending'] ?? false),
            $this->stringifyHmacField($sourcePan),
            $this->stringifyHmacField($sourceSubType),
            $this->stringifyHmacField($sourceType),
            $this->stringifyHmacBool($obj['success'] ?? false),
        ];

        $calculated = hash_hmac('sha512', implode('', $orderedValues), $secret);

        return hash_equals($calculated, $hmac);
    }

    /**
     * Normalize boolean flag from Paymob callback payload.
     */
    public function isTruthy(mixed $value): bool
    {
        if (is_bool($value)) {
            return $value;
        }

        return in_array(strtolower(trim((string) $value)), ['true', '1', 'yes'], true);
    }

    /**
     * @param  array<string, string>  $billingData
     * @return array{checkout_url: string, paymob_intention_id: ?string, paymob_order_id: ?string, raw_payload: array<string, mixed>}
     */
    protected function createIntentionCheckout(
        string $baseUrl,
        SubscriptionPayment $payment,
        User $user,
        SubscriptionTier $tier,
        array $billingData
    ): array {
        $secretKey = trim((string) config('services.paymob.secret_key'));
        $publicKey = trim((string) config('services.paymob.public_key'));
        $cycleLabel = $payment->billing_cycle === 'yearly' ? 'Yearly' : 'Monthly';

        $response = Http::timeout(20)
            ->acceptJson()
            ->withHeaders([
                'Authorization' => "Token {$secretKey}",
            ])
            ->post("{$baseUrl}/v1/intention/", [
                'amount' => $payment->amount_cents,
                'currency' => $payment->currency,
                'payment_methods' => $this->integrationIds(),
                'items' => [
                    [
                        'name' => "{$tier->name_en} ({$cycleLabel})",
                        'amount' => $payment->amount_cents,
                        'description' => substr((string) ($tier->description_en ?: 'Adaptive Exams Subscription'), 0, 200),
                        'quantity' => 1,
                    ],
                ],
                'billing_data' => $billingData,
                'customer' => [
                    'first_name' => $billingData['first_name'],
                    'last_name' => $billingData['last_name'],
                    'email' => $user->email,
                ],
                'special_reference' => $payment->merchant_order_id,
                'redirection_url' => route('subscription.paymob.callback'),
                'notification_url' => route('subscription.paymob.webhook'),
            ]);

        if (! $response->successful()) {
            $detail = $response->json('detail')
                ?? $response->json('message')
                ?? $response->body();
            throw new RuntimeException('Paymob Intention API error: '.substr((string) $detail, 0, 220));
        }

        $data = $response->json();
        $clientSecret = is_array($data) ? ($data['client_secret'] ?? null) : null;
        if (! is_string($clientSecret) || $clientSecret === '') {
            throw new RuntimeException('Paymob Intention response did not include a client_secret.');
        }

        $checkoutUrl = "{$baseUrl}/unifiedcheckout/?publicKey=".urlencode($publicKey).'&clientSecret='.urlencode($clientSecret);

        return [
            'checkout_url' => $checkoutUrl,
            'paymob_intention_id' => isset($data['id']) ? (string) $data['id'] : null,
            'paymob_order_id' => isset($data['intention_order_id']) ? (string) $data['intention_order_id'] : null,
            'raw_payload' => is_array($data) ? $data : [],
        ];
    }

    /**
     * @param  array<string, string>  $billingData
     * @return array{checkout_url: string, paymob_intention_id: ?string, paymob_order_id: ?string, raw_payload: array<string, mixed>}
     */
    protected function createClassicIframeCheckout(
        string $baseUrl,
        SubscriptionPayment $payment,
        SubscriptionTier $tier,
        array $billingData
    ): array {
        $apiKey = trim((string) config('services.paymob.api_key'));
        $iframeId = trim((string) config('services.paymob.iframe_id'));
        $integrationIds = $this->integrationIds();

        $authRes = Http::timeout(20)->acceptJson()->post("{$baseUrl}/api/auth/tokens", [
            'api_key' => $apiKey,
        ]);

        if (! $authRes->successful() || ! $authRes->json('token')) {
            throw new RuntimeException('Paymob authentication failed. Check PAYMOB_API_KEY.');
        }
        $authToken = (string) $authRes->json('token');

        $orderRes = Http::timeout(20)->acceptJson()->post("{$baseUrl}/api/ecommerce/orders", [
            'auth_token' => $authToken,
            'delivery_needed' => 'false',
            'amount_cents' => $payment->amount_cents,
            'currency' => $payment->currency,
            'merchant_order_id' => $payment->merchant_order_id,
            'items' => [
                [
                    'name' => $tier->name_en,
                    'amount_cents' => $payment->amount_cents,
                    'description' => "{$payment->billing_cycle} subscription",
                    'quantity' => 1,
                ],
            ],
        ]);

        if (! $orderRes->successful() || ! $orderRes->json('id')) {
            throw new RuntimeException('Paymob order registration failed: '.substr($orderRes->body(), 0, 200));
        }
        $orderId = (string) $orderRes->json('id');

        $keyRes = Http::timeout(20)->acceptJson()->post("{$baseUrl}/api/acceptance/payment_keys", [
            'auth_token' => $authToken,
            'amount_cents' => $payment->amount_cents,
            'expiration' => 3600,
            'order_id' => (int) $orderId,
            'billing_data' => $billingData,
            'currency' => $payment->currency,
            'integration_id' => $integrationIds[0],
            'lock_order_when_paid' => true,
        ]);

        if (! $keyRes->successful() || ! $keyRes->json('token')) {
            throw new RuntimeException('Paymob payment key generation failed: '.substr($keyRes->body(), 0, 200));
        }

        $paymentToken = (string) $keyRes->json('token');
        $checkoutUrl = "{$baseUrl}/api/acceptance/iframes/".urlencode($iframeId).'?payment_token='.urlencode($paymentToken);

        return [
            'checkout_url' => $checkoutUrl,
            'paymob_intention_id' => null,
            'paymob_order_id' => $orderId,
            'raw_payload' => [
                'order_id' => $orderId,
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    protected function buildBillingData(User $user): array
    {
        $parts = preg_split('/\s+/', trim((string) $user->name)) ?: [];
        $firstName = trim((string) ($parts[0] ?? 'Candidate')) ?: 'Candidate';
        $lastName = trim(implode(' ', array_slice($parts, 1))) ?: 'User';

        return [
            'apartment' => 'NA',
            'email' => $user->email,
            'floor' => 'NA',
            'first_name' => $firstName,
            'street' => 'NA',
            'building' => 'NA',
            'phone_number' => '+201000000000',
            'shipping_method' => 'NA',
            'postal_code' => '00000',
            'city' => 'Cairo',
            'country' => 'EG',
            'last_name' => $lastName,
            'state' => 'NA',
        ];
    }

    protected function stringifyHmacField(mixed $value): string
    {
        if (is_bool($value)) {
            return $value ? 'true' : 'false';
        }

        return (string) ($value ?? '');
    }

    protected function stringifyHmacBool(mixed $value): string
    {
        return $this->isTruthy($value) ? 'true' : 'false';
    }
}
