<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionTier;
use App\Models\SubscriptionTierFeature;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class UserSubscriptionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_and_users_can_view_subscription_plans_matrix_and_receipts(): void
    {
        $freeTier = SubscriptionTier::factory()->free()->create([
            'slug' => 'free-starter',
            'audience' => 'all',
            'is_default' => true,
            'is_active' => true,
            'sort_order' => 1,
        ]);

        $studentPro = SubscriptionTier::factory()->pro()->create([
            'slug' => 'student-pro',
            'audience' => 'student',
            'price_monthly' => 9.00,
            'price_yearly' => 84.00,
            'currency' => 'USD',
            'is_active' => true,
            'sort_order' => 2,
        ]);

        SubscriptionTier::factory()->pro()->create([
            'slug' => 'hidden-retired-tier',
            'is_active' => false,
            'sort_order' => 3,
        ]);

        $aiTutor = SubscriptionFeature::factory()->proOnly()->create([
            'key' => 'ai_socratic_tutor',
            'category' => 'student',
            'is_active' => true,
        ]);

        SubscriptionTierFeature::create([
            'subscription_tier_id' => $studentPro->id,
            'subscription_feature_id' => $aiTutor->id,
            'is_enabled' => true,
        ]);

        $this->get(route('subscription.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Subscription/Plans')
                ->has('tiers', 2)
                ->has('features', 1)
                ->where('current', null)
                ->where('tiers.1.features.ai_socratic_tutor.enabled', true)
                ->where('tiers.0.features.ai_socratic_tutor.enabled', false)
            );

        $this->get(route('pricing'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Subscription/Plans'));

        $student = User::factory()->student()->create([
            'subscription_tier_id' => $freeTier->id,
        ]);

        SubscriptionPayment::factory()
            ->for($student, 'user')
            ->for($studentPro, 'tier')
            ->create([
                'merchant_order_id' => 'SUB-TEST-RECEIPT-1',
            ]);

        $this->actingAs($student)
            ->get(route('subscription.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Subscription/Plans')
                ->where('current.is_pro', false)
                ->where('current.tier.id', $freeTier->id)
                ->has('paymentHistory', 1)
                ->where('paymentHistory.0.merchant_order_id', 'SUB-TEST-RECEIPT-1')
                ->has('paymob.configured')
            );
    }

    public function test_paid_tier_checkout_requires_paymob_credentials_and_audience_guards(): void
    {
        config()->set('services.paymob.secret_key', '');
        config()->set('services.paymob.public_key', '');
        config()->set('services.paymob.api_key', '');
        config()->set('services.paymob.integration_id', '');
        config()->set('services.paymob.iframe_id', '');

        $freeTier = SubscriptionTier::factory()->free()->create([
            'slug' => 'free-starter',
            'audience' => 'all',
            'is_default' => true,
            'is_active' => true,
        ]);

        $studentPro = SubscriptionTier::factory()->pro()->create([
            'slug' => 'student-pro',
            'audience' => 'student',
            'price_monthly' => 9.00,
            'price_yearly' => 84.00,
            'is_active' => true,
        ]);

        $teacherPro = SubscriptionTier::factory()->pro()->create([
            'slug' => 'teacher-pro',
            'audience' => 'teacher',
            'price_monthly' => 24.00,
            'price_yearly' => 228.00,
            'is_active' => true,
        ]);

        $student = User::factory()->student()->create([
            'subscription_tier_id' => $freeTier->id,
        ]);

        $this->post(route('subscription.subscribe'), [
            'tier_id' => $studentPro->id,
            'billing_cycle' => 'monthly',
        ])->assertRedirect(route('login'));

        $this->actingAs($student)
            ->post(route('subscription.subscribe'), [
                'tier_id' => $teacherPro->id,
                'billing_cycle' => 'monthly',
            ])
            ->assertSessionHasErrors('tier_id');

        // Without Paymob env keys, paid checkout rejects safely
        $this->actingAs($student)
            ->post(route('subscription.subscribe'), [
                'tier_id' => $studentPro->id,
                'billing_cycle' => 'monthly',
            ])
            ->assertSessionHasErrors('tier_id');

        $this->assertFalse($student->fresh()->hasActiveProSubscription());
    }

    public function test_paymob_intention_checkout_hmac_webhook_idempotent_callback_and_cancel_flow(): void
    {
        config()->set('services.paymob.base_url', 'https://accept.paymob.com');
        config()->set('services.paymob.secret_key', 'egy_sk_test_secret');
        config()->set('services.paymob.public_key', 'egy_pk_test_public');
        config()->set('services.paymob.integration_id', '4811223');
        config()->set('services.paymob.hmac_secret', 'test_hmac_secret_value');
        config()->set('services.paymob.currency', 'EGP');
        config()->set('services.paymob.usd_rate', 50);

        $freeTier = SubscriptionTier::factory()->free()->create([
            'slug' => 'free-starter',
            'audience' => 'all',
            'is_default' => true,
            'is_active' => true,
        ]);

        $studentPro = SubscriptionTier::factory()->pro()->create([
            'slug' => 'student-pro',
            'audience' => 'student',
            'price_monthly' => 9.00,
            'price_yearly' => 84.00,
            'currency' => 'USD',
            'is_active' => true,
        ]);

        $tutorFeature = SubscriptionFeature::factory()->proOnly()->create([
            'key' => 'ai_socratic_tutor',
            'category' => 'student',
            'is_active' => true,
        ]);

        SubscriptionTierFeature::create([
            'subscription_tier_id' => $studentPro->id,
            'subscription_feature_id' => $tutorFeature->id,
            'is_enabled' => true,
        ]);

        Http::fake([
            'https://accept.paymob.com/v1/intention/' => Http::response([
                'id' => 'int_demo_999',
                'intention_order_id' => 77889911,
                'client_secret' => 'csk_test_secret_abc',
            ], 201),
        ]);

        $student = User::factory()->student()->create([
            'subscription_tier_id' => $freeTier->id,
        ]);

        $res = $this->actingAs($student)
            ->post(route('subscription.subscribe'), [
                'tier_id' => $studentPro->id,
                'billing_cycle' => 'yearly',
            ]);

        $res->assertRedirect(
            'https://accept.paymob.com/unifiedcheckout/?publicKey=egy_pk_test_public&clientSecret=csk_test_secret_abc'
        );

        Http::assertSent(fn ($req): bool => $req->url() === 'https://accept.paymob.com/v1/intention/'
            && $req['amount'] === 420000
            && $req['currency'] === 'EGP'
            && $req['payment_methods'] === [4811223]);

        $payment = SubscriptionPayment::query()->where('user_id', $student->id)->firstOrFail();
        $this->assertSame('pending', $payment->status);
        $this->assertSame('int_demo_999', $payment->paymob_intention_id);
        $this->assertSame('77889911', $payment->paymob_order_id);
        $this->assertFalse($student->fresh()->hasActiveProSubscription());

        $webhookObj = [
            'id' => 9001122,
            'pending' => false,
            'amount_cents' => 420000,
            'success' => true,
            'is_auth' => false,
            'is_capture' => false,
            'is_standalone_payment' => true,
            'is_voided' => false,
            'is_refunded' => false,
            'is_3d_secure' => true,
            'integration_id' => 4811223,
            'has_parent_transaction' => false,
            'order' => [
                'id' => 77889911,
                'merchant_order_id' => $payment->merchant_order_id,
            ],
            'created_at' => '2026-12-06T04:15:00.000000',
            'currency' => 'EGP',
            'source_data' => [
                'pan' => '2346',
                'sub_type' => 'MasterCard',
                'type' => 'card',
            ],
            'error_occured' => false,
            'owner' => 112233,
        ];

        // Bad HMAC is rejected
        $this->postJson(route('subscription.paymob.webhook', ['hmac' => 'bad_hmac']), [
            'type' => 'TRANSACTION',
            'obj' => $webhookObj,
        ])->assertForbidden();

        $this->assertFalse($student->fresh()->hasActiveProSubscription());

        // Valid HMAC activates Pro subscription
        $validWebhookHmac = $this->computePaymobHmac($webhookObj, 'test_hmac_secret_value', true);

        $this->postJson(route('subscription.paymob.webhook', ['hmac' => $validWebhookHmac]), [
            'type' => 'TRANSACTION',
            'obj' => $webhookObj,
        ])->assertOk()->assertJson(['ok' => true]);

        $payment->refresh();
        $student->refresh();

        $this->assertSame('paid', $payment->status);
        $this->assertSame('9001122', $payment->paymob_transaction_id);
        $this->assertNotNull($payment->paid_at);
        $this->assertSame($studentPro->id, $student->subscription_tier_id);
        $this->assertTrue($student->subscription_expires_at->greaterThan(now()->addMonths(11)));
        $this->assertTrue($student->hasActiveProSubscription());
        $this->assertTrue($student->hasFeature('ai_socratic_tutor'));

        $this->assertTrue(
            AuditLog::query()
                ->where('actor_id', $student->id)
                ->where('action', 'subscription.paid')
                ->exists()
        );
        $this->assertTrue(
            UserNotification::query()
                ->where('user_id', $student->id)
                ->where('type', 'subscription_updated')
                ->exists()
        );

        // Browser GET callback with valid HMAC is idempotent
        $callbackQuery = [
            'id' => '9001122',
            'pending' => 'false',
            'amount_cents' => '420000',
            'success' => 'true',
            'is_auth' => 'false',
            'is_capture' => 'false',
            'is_standalone_payment' => 'true',
            'is_voided' => 'false',
            'is_refunded' => 'false',
            'is_3d_secure' => 'true',
            'integration_id' => '4811223',
            'has_parent_transaction' => 'false',
            'order' => '77889911',
            'merchant_order_id' => $payment->merchant_order_id,
            'created_at' => '2026-12-06T04:15:00.000000',
            'currency' => 'EGP',
            'source_data_pan' => '2346',
            'source_data_sub_type' => 'MasterCard',
            'source_data_type' => 'card',
            'error_occured' => 'false',
            'owner' => '112233',
        ];
        $callbackQuery['hmac'] = $this->computePaymobHmac($callbackQuery, 'test_hmac_secret_value', false);

        $this->actingAs($student)
            ->get(route('subscription.paymob.callback', $callbackQuery))
            ->assertRedirect(route('subscription.index'))
            ->assertSessionHas('success');

        // Downgrade back to Free Starter
        $this->actingAs($student)
            ->post(route('subscription.cancel'))
            ->assertRedirect();

        $student->refresh();
        $this->assertSame($freeTier->id, $student->subscription_tier_id);
        $this->assertNull($student->subscription_expires_at);
        $this->assertFalse($student->hasActiveProSubscription());
    }

    public function test_paymob_classic_iframe_checkout_and_declined_or_successful_callback(): void
    {
        config()->set('services.paymob.base_url', 'https://accept.paymob.com');
        config()->set('services.paymob.secret_key', '');
        config()->set('services.paymob.public_key', '');
        config()->set('services.paymob.api_key', 'classic_api_key');
        config()->set('services.paymob.integration_id', '991122');
        config()->set('services.paymob.iframe_id', '774411');
        config()->set('services.paymob.hmac_secret', 'classic_hmac_secret');
        config()->set('services.paymob.currency', 'EGP');
        config()->set('services.paymob.usd_rate', 50);

        $freeTier = SubscriptionTier::factory()->free()->create([
            'slug' => 'free-starter',
            'audience' => 'all',
            'is_default' => true,
            'is_active' => true,
        ]);

        $studentPro = SubscriptionTier::factory()->pro()->create([
            'slug' => 'student-pro',
            'audience' => 'student',
            'is_active' => true,
        ]);

        $teacherPro = SubscriptionTier::factory()->pro()->create([
            'slug' => 'teacher-pro',
            'audience' => 'teacher',
            'price_monthly' => 24.00,
            'price_yearly' => 228.00,
            'currency' => 'USD',
            'is_active' => true,
        ]);

        $brandingFeature = SubscriptionFeature::factory()->proOnly()->create([
            'key' => 'custom_branding',
            'category' => 'branding',
            'is_active' => true,
        ]);

        SubscriptionTierFeature::create([
            'subscription_tier_id' => $teacherPro->id,
            'subscription_feature_id' => $brandingFeature->id,
            'is_enabled' => true,
        ]);

        $instructor = User::factory()->instructor()->create([
            'subscription_tier_id' => $freeTier->id,
        ]);

        // Instructor blocked from student-only tier
        $this->actingAs($instructor)
            ->post(route('subscription.subscribe'), [
                'tier_id' => $studentPro->id,
                'billing_cycle' => 'monthly',
            ])
            ->assertSessionHasErrors('tier_id');

        Http::fake([
            'https://accept.paymob.com/api/auth/tokens' => Http::response(['token' => 'auth_tok_1'], 200),
            'https://accept.paymob.com/api/ecommerce/orders' => Http::response(['id' => 66554433], 201),
            'https://accept.paymob.com/api/acceptance/payment_keys' => Http::response(['token' => 'pay_tok_xyz'], 201),
        ]);

        $res = $this->actingAs($instructor)
            ->post(route('subscription.subscribe'), [
                'tier_id' => $teacherPro->id,
                'billing_cycle' => 'monthly',
            ]);

        $res->assertRedirect('https://accept.paymob.com/api/acceptance/iframes/774411?payment_token=pay_tok_xyz');

        $payment = SubscriptionPayment::query()->where('user_id', $instructor->id)->firstOrFail();
        $this->assertSame('66554433', $payment->paymob_order_id);
        $this->assertSame(120000, $payment->amount_cents);

        // Declined browser callback marks payment failed and keeps instructor on Free
        $failedQuery = [
            'id' => '551100',
            'pending' => 'false',
            'amount_cents' => '120000',
            'success' => 'false',
            'is_auth' => 'false',
            'is_capture' => 'false',
            'is_standalone_payment' => 'true',
            'is_voided' => 'false',
            'is_refunded' => 'false',
            'is_3d_secure' => 'true',
            'integration_id' => '991122',
            'has_parent_transaction' => 'false',
            'order' => '66554433',
            'merchant_order_id' => $payment->merchant_order_id,
            'created_at' => '2026-12-06T04:16:00.000000',
            'currency' => 'EGP',
            'source_data_pan' => '1111',
            'source_data_sub_type' => 'Visa',
            'source_data_type' => 'card',
            'error_occured' => 'true',
            'owner' => '112233',
            'txn_response_code' => 'DECLINED',
        ];
        $failedQuery['hmac'] = $this->computePaymobHmac($failedQuery, 'classic_hmac_secret', false);

        $this->actingAs($instructor)
            ->get(route('subscription.paymob.callback', $failedQuery))
            ->assertRedirect(route('subscription.index'))
            ->assertSessionHas('error');

        $this->assertSame('failed', $payment->fresh()->status);
        $this->assertFalse($instructor->fresh()->hasActiveProSubscription());

        // Successful callback activates Teacher Pro directly (localhost compatibility)
        $successQuery = [
            ...$failedQuery,
            'id' => '551101',
            'success' => 'true',
            'error_occured' => 'false',
        ];
        unset($successQuery['hmac'], $successQuery['txn_response_code']);
        $successQuery['hmac'] = $this->computePaymobHmac($successQuery, 'classic_hmac_secret', false);

        $this->actingAs($instructor)
            ->get(route('subscription.paymob.callback', $successQuery))
            ->assertRedirect(route('subscription.index'))
            ->assertSessionHas('success');

        $instructor->refresh();
        $this->assertSame('paid', $payment->fresh()->status);
        $this->assertTrue($instructor->hasActiveProSubscription());
        $this->assertTrue($instructor->hasFeature('custom_branding'));
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function computePaymobHmac(array $data, string $secret, bool $isObj): string
    {
        $bool = fn (mixed $v): string => (is_bool($v) ? $v : in_array(strtolower((string) $v), ['true', '1'], true)) ? 'true' : 'false';

        $order = $isObj ? ($data['order']['id'] ?? '') : ($data['order'] ?? '');
        $pan = $isObj ? ($data['source_data']['pan'] ?? '') : ($data['source_data_pan'] ?? '');
        $subType = $isObj ? ($data['source_data']['sub_type'] ?? '') : ($data['source_data_sub_type'] ?? '');
        $type = $isObj ? ($data['source_data']['type'] ?? '') : ($data['source_data_type'] ?? '');

        $concat = implode('', [
            (string) ($data['amount_cents'] ?? ''),
            (string) ($data['created_at'] ?? ''),
            (string) ($data['currency'] ?? ''),
            $bool($data['error_occured'] ?? false),
            $bool($data['has_parent_transaction'] ?? false),
            (string) ($data['id'] ?? ''),
            (string) ($data['integration_id'] ?? ''),
            $bool($data['is_3d_secure'] ?? false),
            $bool($data['is_auth'] ?? false),
            $bool($data['is_capture'] ?? false),
            $bool($data['is_refunded'] ?? false),
            $bool($data['is_standalone_payment'] ?? false),
            $bool($data['is_voided'] ?? false),
            (string) $order,
            (string) ($data['owner'] ?? ''),
            $bool($data['pending'] ?? false),
            (string) $pan,
            (string) $subType,
            (string) $type,
            $bool($data['success'] ?? false),
        ]);

        return hash_hmac('sha512', $concat, $secret);
    }
}
