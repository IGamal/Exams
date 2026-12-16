<?php

namespace Tests\Feature;

use App\Models\SubscriptionFeature;
use App\Models\SubscriptionTier;
use App\Models\SubscriptionTierFeature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminSubscriptionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_non_admins_cannot_access_or_mutate_subscription_management(): void
    {
        $student = User::factory()->student()->create();
        $instructor = User::factory()->instructor()->create();
        $tier = SubscriptionTier::factory()->pro()->create();
        $feature = SubscriptionFeature::factory()->proOnly()->create();

        foreach ([$student, $instructor] as $actor) {
            $this->actingAs($actor)->get(route('admin.section', ['tab' => 'subscriptions']))->assertForbidden();
            $this->actingAs($actor)->post(route('admin.subscriptions.tiers.store'), [])->assertForbidden();
            $this->actingAs($actor)->put(route('admin.subscriptions.tiers.update', $tier), [])->assertForbidden();
            $this->actingAs($actor)->patch(route('admin.subscriptions.tiers.toggle', $tier))->assertForbidden();
            $this->actingAs($actor)->delete(route('admin.subscriptions.tiers.destroy', $tier))->assertForbidden();
            $this->actingAs($actor)->post(route('admin.subscriptions.features.store'), [])->assertForbidden();
            $this->actingAs($actor)->put(route('admin.subscriptions.features.update', $feature), [])->assertForbidden();
            $this->actingAs($actor)->patch(route('admin.subscriptions.features.toggle-pro', $feature))->assertForbidden();
            $this->actingAs($actor)->delete(route('admin.subscriptions.features.destroy', $feature))->assertForbidden();
            $this->actingAs($actor)->post(route('admin.subscriptions.matrix.sync'), [])->assertForbidden();
        }
    }

    public function test_admin_can_view_subscriptions_tab_and_crud_tiers_with_feature_entitlements(): void
    {
        $admin = User::factory()->admin()->create();
        $existingDefault = SubscriptionTier::factory()->free()->create([
            'name_en' => 'Starter Free',
            'name_ar' => 'المجاني',
            'is_default' => true,
        ]);
        $proFeature = SubscriptionFeature::factory()->proOnly()->create([
            'key' => 'ai_essay_grading',
            'name_en' => 'AI Essay Grading',
            'name_ar' => 'تصحيح المقالات بالذكاء',
            'category' => 'ai',
        ]);
        $limitFeature = SubscriptionFeature::factory()->freeIncluded()->limit()->create([
            'key' => 'max_published_exams',
            'name_en' => 'Max Published Exams',
            'name_ar' => 'الحد الأقصى للاختبارات',
        ]);

        // Render Subscriptions admin page
        $this->actingAs($admin)
            ->get(route('admin.section', ['tab' => 'subscriptions']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Admin/Index')
                ->where('initialTab', 'subscriptions')
                ->has('subscriptions.tiers', 1)
                ->has('subscriptions.features', 2)
                ->where('subscriptions.summary.pro_only_features', 1)
            );

        // Create a new Pro Tier with feature assignments & limit value
        $this->actingAs($admin)
            ->post(route('admin.subscriptions.tiers.store'), [
                'name_en' => 'Teacher Pro Plus',
                'name_ar' => 'احترافي بلس للمعلمين',
                'description_en' => 'Full adaptive studio suite.',
                'description_ar' => 'حزمة كاملة للمعلمين.',
                'audience' => 'teacher',
                'price_monthly' => 29.50,
                'price_yearly' => 290.00,
                'currency' => 'USD',
                'badge_color' => '#4f46e5',
                'is_pro' => true,
                'is_featured' => true,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 2,
                'features' => [
                    ['feature_id' => $proFeature->id, 'is_enabled' => true, 'limit_value' => null],
                    ['feature_id' => $limitFeature->id, 'is_enabled' => true, 'limit_value' => 50],
                ],
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $createdTier = SubscriptionTier::query()->where('slug', 'teacher-pro-plus')->firstOrFail();
        $this->assertTrue($createdTier->is_pro);
        $this->assertTrue($createdTier->is_featured);
        $this->assertTrue($createdTier->is_default);
        $this->assertFalse($existingDefault->fresh()->is_default);

        $this->assertDatabaseHas('subscription_tier_features', [
            'subscription_tier_id' => $createdTier->id,
            'subscription_feature_id' => $proFeature->id,
            'is_enabled' => true,
        ]);
        $this->assertDatabaseHas('subscription_tier_features', [
            'subscription_tier_id' => $createdTier->id,
            'subscription_feature_id' => $limitFeature->id,
            'is_enabled' => true,
            'limit_value' => 50,
        ]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'subscription.tier_created']);

        // Update tier to non-Pro -> automatically disables Pro-only features on that tier
        $this->actingAs($admin)
            ->put(route('admin.subscriptions.tiers.update', $createdTier), [
                'name_en' => 'Teacher Basic',
                'name_ar' => 'أساسي للمعلمين',
                'slug' => 'teacher-basic',
                'audience' => 'teacher',
                'price_monthly' => 0,
                'price_yearly' => 0,
                'currency' => 'USD',
                'badge_color' => '#64748b',
                'is_pro' => false,
                'is_featured' => false,
                'is_default' => false,
                'is_active' => true,
                'sort_order' => 3,
                'features' => [
                    ['feature_id' => $proFeature->id, 'is_enabled' => true, 'limit_value' => null],
                    ['feature_id' => $limitFeature->id, 'is_enabled' => true, 'limit_value' => 5],
                ],
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('subscription_tier_features', [
            'subscription_tier_id' => $createdTier->id,
            'subscription_feature_id' => $proFeature->id,
            'is_enabled' => false,
        ]);
        $this->assertDatabaseHas('subscription_tier_features', [
            'subscription_tier_id' => $createdTier->id,
            'subscription_feature_id' => $limitFeature->id,
            'is_enabled' => true,
            'limit_value' => 5,
        ]);

        // Toggle active status
        $this->actingAs($admin)
            ->patch(route('admin.subscriptions.tiers.toggle', $createdTier))
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertFalse($createdTier->fresh()->is_active);

        // Delete tier -> cascades pivot entries
        $this->actingAs($admin)
            ->delete(route('admin.subscriptions.tiers.destroy', $createdTier))
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseMissing('subscription_tiers', ['id' => $createdTier->id]);
        $this->assertDatabaseMissing('subscription_tier_features', ['subscription_tier_id' => $createdTier->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'subscription.tier_deleted']);
    }

    public function test_admin_can_crud_features_toggle_pro_only_and_sync_entitlement_matrix(): void
    {
        $admin = User::factory()->admin()->create();
        $freeTier = SubscriptionTier::factory()->free()->create(['name_en' => 'Free', 'is_active' => true]);
        $proTier = SubscriptionTier::factory()->pro()->create(['name_en' => 'Pro', 'is_active' => true]);

        // Create a Free/Standard feature assigned to both Free & Pro tiers
        $this->actingAs($admin)
            ->post(route('admin.subscriptions.features.store'), [
                'name_en' => 'Webcam Snapshot Proctoring',
                'name_ar' => 'المراقبة عبر لقطات الكاميرا',
                'description_en' => 'Periodic candidate webcam snapshots.',
                'description_ar' => 'التقاط صور دورية للتحقق أثناء الاختبار.',
                'category' => 'proctoring',
                'value_type' => 'boolean',
                'is_pro_only' => false,
                'is_active' => true,
                'tier_ids' => [$freeTier->id, $proTier->id],
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $feature = SubscriptionFeature::query()->where('key', 'webcam_snapshot_proctoring')->firstOrFail();
        $this->assertFalse($feature->is_pro_only);
        $this->assertDatabaseHas('subscription_tier_features', [
            'subscription_tier_id' => $freeTier->id,
            'subscription_feature_id' => $feature->id,
            'is_enabled' => true,
        ]);

        // Toggle feature to Pro-Only -> disables it on Free tier automatically
        $this->actingAs($admin)
            ->patch(route('admin.subscriptions.features.toggle-pro', $feature), [
                'is_pro_only' => true,
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertTrue($feature->fresh()->is_pro_only);
        $this->assertDatabaseHas('subscription_tier_features', [
            'subscription_tier_id' => $freeTier->id,
            'subscription_feature_id' => $feature->id,
            'is_enabled' => false,
        ]);
        $this->assertDatabaseHas('subscription_tier_features', [
            'subscription_tier_id' => $proTier->id,
            'subscription_feature_id' => $feature->id,
            'is_enabled' => true,
        ]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'subscription.feature_toggled_pro']);

        // Update feature metadata
        $this->actingAs($admin)
            ->put(route('admin.subscriptions.features.update', $feature), [
                'key' => 'webcam_snapshot_proctoring',
                'name_en' => 'AI Webcam Proctoring',
                'name_ar' => 'المراقبة الذكية بالكاميرا',
                'category' => 'proctoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'is_active' => true,
                'tier_ids' => [$freeTier->id, $proTier->id],
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame('AI Webcam Proctoring', $feature->fresh()->name_en);
        $this->assertDatabaseHas('subscription_tier_features', [
            'subscription_tier_id' => $freeTier->id,
            'subscription_feature_id' => $feature->id,
            'is_enabled' => false,
        ]);

        // Matrix sync: enforces Pro-only lock on Free tier & stores numeric limit on quota feature
        $quotaFeature = SubscriptionFeature::factory()->freeIncluded()->limit()->create([
            'key' => 'monthly_ai_calls',
        ]);
        SubscriptionTierFeature::factory()->create([
            'subscription_tier_id' => $freeTier->id,
            'subscription_feature_id' => $quotaFeature->id,
            'is_enabled' => true,
            'limit_value' => 5,
        ]);

        $this->actingAs($admin)
            ->post(route('admin.subscriptions.matrix.sync'), [
                'assignments' => [
                    [
                        'tier_id' => $freeTier->id,
                        'feature_id' => $feature->id,
                        'is_enabled' => true, // must be forced false because feature is Pro-only
                        'limit_value' => null,
                    ],
                    [
                        'tier_id' => $freeTier->id,
                        'feature_id' => $quotaFeature->id,
                        'is_enabled' => true,
                        'limit_value' => 10,
                    ],
                    [
                        'tier_id' => $proTier->id,
                        'feature_id' => $quotaFeature->id,
                        'is_enabled' => true,
                        'limit_value' => null, // Unlimited
                    ],
                ],
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseHas('subscription_tier_features', [
            'subscription_tier_id' => $freeTier->id,
            'subscription_feature_id' => $feature->id,
            'is_enabled' => false,
        ]);
        $this->assertDatabaseHas('subscription_tier_features', [
            'subscription_tier_id' => $freeTier->id,
            'subscription_feature_id' => $quotaFeature->id,
            'is_enabled' => true,
            'limit_value' => 10,
        ]);
        $this->assertDatabaseHas('subscription_tier_features', [
            'subscription_tier_id' => $proTier->id,
            'subscription_feature_id' => $quotaFeature->id,
            'is_enabled' => true,
            'limit_value' => null,
        ]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'subscription.matrix_synced']);

        // Delete feature
        $this->actingAs($admin)
            ->delete(route('admin.subscriptions.features.destroy', $feature))
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseMissing('subscription_features', ['id' => $feature->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'subscription.feature_deleted']);
    }

    public function test_tier_and_feature_validation_rejects_invalid_payloads(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)
            ->post(route('admin.subscriptions.tiers.store'), [
                'name_en' => '',
                'name_ar' => '',
                'audience' => 'invalid_audience',
                'price_monthly' => -10,
                'price_yearly' => -50,
                'currency' => 'ZZZ',
            ])
            ->assertSessionHasErrors(['name_en', 'name_ar', 'audience', 'price_monthly', 'price_yearly', 'currency']);

        $this->actingAs($admin)
            ->post(route('admin.subscriptions.features.store'), [
                'name_en' => '',
                'name_ar' => '',
                'key' => 'Invalid Key With Spaces!',
                'category' => 'unknown_cat',
                'value_type' => 'unknown_type',
            ])
            ->assertSessionHasErrors(['name_en', 'name_ar', 'key', 'category', 'value_type']);
    }
}
