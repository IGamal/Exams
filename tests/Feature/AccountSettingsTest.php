<?php

namespace Tests\Feature;

use App\Models\AiUsageLog;
use App\Models\ExamAttempt;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionTier;
use App\Models\SubscriptionTierFeature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AccountSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_cannot_access_account_settings(): void
    {
        $this->get(route('account.edit'))->assertRedirect(route('login'));
    }

    public function test_user_can_view_and_update_profile_name_and_avatar(): void
    {
        Storage::fake('public');

        $user = User::factory()->student()->create([
            'name' => 'Initial Name',
            'email' => 'initial@exams.test',
        ]);

        $this->actingAs($user)
            ->get(route('account.edit'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Account/Edit')
                ->where('account.name', 'Initial Name')
                ->where('account.avatar_url', null)
                ->has('accountStats')
            );

        $firstAvatar = UploadedFile::fake()->image('avatar1.png', 120, 120);

        $this->actingAs($user)
            ->post(route('account.profile.update'), [
                'name' => 'Updated Full Name',
                'email' => 'updated@exams.test',
                'headline' => 'Adaptive Candidate',
                'avatar' => $firstAvatar,
            ])
            ->assertRedirect();

        $user->refresh();
        $this->assertSame('Updated Full Name', $user->name);
        $this->assertSame('updated@exams.test', $user->email);
        $this->assertSame('Adaptive Candidate', $user->headline);
        $this->assertNotNull($user->avatar_path);
        Storage::disk('public')->assertExists($user->avatar_path);

        $oldPath = $user->avatar_path;
        $secondAvatar = UploadedFile::fake()->image('avatar2.jpg', 120, 120);

        // Replacing avatar deletes the previous file
        $this->actingAs($user)
            ->post(route('account.profile.update'), [
                'name' => 'Updated Full Name',
                'email' => 'updated@exams.test',
                'headline' => 'Adaptive Candidate',
                'avatar' => $secondAvatar,
            ])
            ->assertRedirect();

        $user->refresh();
        Storage::disk('public')->assertMissing($oldPath);
        Storage::disk('public')->assertExists($user->avatar_path);

        // Shared Inertia auth.user.avatar_url is populated
        $this->actingAs($user)
            ->get(route('home'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('auth.user.avatar_url', '/storage/'.$user->avatar_path)
            );

        // Removing avatar deletes stored file and clears avatar_path
        $removedPath = $user->avatar_path;
        $this->actingAs($user)
            ->delete(route('account.avatar.destroy'))
            ->assertRedirect();

        $user->refresh();
        $this->assertNull($user->avatar_path);
        Storage::disk('public')->assertMissing($removedPath);
    }

    public function test_user_can_change_password_with_valid_current_password(): void
    {
        $user = User::factory()->instructor()->create([
            'password' => 'old-password-123',
        ]);

        // Wrong current password is rejected
        $this->actingAs($user)
            ->put(route('account.password.update'), [
                'current_password' => 'wrong-password',
                'password' => 'new-password-456',
                'password_confirmation' => 'new-password-456',
            ])
            ->assertSessionHasErrors('current_password');

        // Valid current password succeeds
        $this->actingAs($user)
            ->put(route('account.password.update'), [
                'current_password' => 'old-password-123',
                'password' => 'new-password-456',
                'password_confirmation' => 'new-password-456',
            ])
            ->assertRedirect();

        $user->refresh();
        $this->assertTrue(Hash::check('new-password-456', $user->password));
    }

    public function test_account_page_displays_subscription_overview_and_usage_quotas(): void
    {
        $proTier = SubscriptionTier::factory()->pro()->create([
            'name_en' => 'Student Pro',
            'name_ar' => 'طالب برو',
            'audience' => 'student',
            'is_active' => true,
        ]);
        $freeTier = SubscriptionTier::factory()->free()->create([
            'name_en' => 'Starter Free',
            'name_ar' => 'المجاني',
            'audience' => 'all',
            'is_default' => true,
            'is_active' => true,
        ]);
        $teacherOnlyTier = SubscriptionTier::factory()->pro()->create([
            'name_en' => 'Teacher Academy',
            'name_ar' => 'أكاديمية المحاضر',
            'audience' => 'teacher',
            'is_active' => true,
        ]);

        $quotaFeature = SubscriptionFeature::factory()->create([
            'key' => 'ai_monthly_quota',
            'name_en' => 'Monthly AI Quota',
            'name_ar' => 'حصة الذكاء الاصطناعي الشهرية',
            'value_type' => 'limit',
            'is_pro_only' => false,
            'is_active' => true,
        ]);
        $proFeature = SubscriptionFeature::factory()->proOnly()->create([
            'key' => 'student_study_planner',
            'name_en' => 'AI Study Planner',
            'name_ar' => 'مخطط الدراسة الذكي',
            'value_type' => 'boolean',
            'is_active' => true,
        ]);

        SubscriptionTierFeature::query()->create([
            'subscription_tier_id' => $proTier->id,
            'subscription_feature_id' => $quotaFeature->id,
            'is_enabled' => true,
            'limit_value' => 120,
        ]);
        SubscriptionTierFeature::query()->create([
            'subscription_tier_id' => $proTier->id,
            'subscription_feature_id' => $proFeature->id,
            'is_enabled' => true,
        ]);

        $student = User::factory()->student()->create([
            'subscription_tier_id' => $proTier->id,
            'subscription_expires_at' => now()->addDays(20),
        ]);

        AiUsageLog::factory()->create([
            'user_id' => $student->id,
            'status' => 'success',
            'created_at' => now()->startOfMonth()->addMinute(),
        ]);
        ExamAttempt::factory()->create([
            'user_id' => $student->id,
            'is_practice' => true,
            'created_at' => now()->subDays(2),
        ]);

        $this->actingAs($student)
            ->get(route('account.edit'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Account/Edit')
                ->where('subscriptionOverview.current.is_pro', true)
                ->where('subscriptionOverview.current.tier.id', $proTier->id)
                ->where('subscriptionOverview.usage.ai_month_used', 1)
                ->where('subscriptionOverview.usage.ai_monthly_limit', 120)
                ->where('subscriptionOverview.usage.practice_30d_used', 1)
                ->has('subscriptionOverview.features', 2)
                ->has('subscriptionOverview.available_tiers', 2)
                ->where('subscriptionOverview.available_tiers.0.id', fn ($id) => in_array($id, [$proTier->id, $freeTier->id], true))
            );
    }
}
