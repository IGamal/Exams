<?php

namespace Tests\Feature;

use App\Models\SocialAccount;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Socialite\Contracts\User as SocialiteUserContract;
use Laravel\Socialite\Facades\Socialite;
use Mockery;
use Tests\TestCase;

class SocialAuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_login_and_register_routes_render_unified_auth_page(): void
    {
        $this->get(route('login'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Auth/Auth')
                ->where('initialMode', 'login')
                ->has('oauthConfigured', fn (Assert $oauth) => $oauth
                    ->has('google')
                    ->has('facebook')
                    ->has('x')
                )
            );

        $this->get(route('register'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Auth/Auth')
                ->where('initialMode', 'register')
            );
    }

    public function test_missing_oauth_credentials_redirect_back_gracefully(): void
    {
        config([
            'services.google.client_id' => null,
            'services.google.client_secret' => null,
        ]);

        $this->get(route('social.redirect', ['provider' => 'google']))
            ->assertRedirect(route('login'))
            ->assertSessionHas('error');
    }

    public function test_social_callback_registers_new_user_for_google_facebook_and_x(): void
    {
        $socialUser = Mockery::mock(SocialiteUserContract::class);
        $socialUser->shouldReceive('getId')->andReturn('google-98765');
        $socialUser->shouldReceive('getEmail')->andReturn('social.teacher@exams.test');
        $socialUser->shouldReceive('getName')->andReturn('Social Teacher');
        $socialUser->shouldReceive('getNickname')->andReturn('socialteacher');
        $socialUser->shouldReceive('getAvatar')->andReturn('https://example.com/avatar.png');

        $providerMock = Mockery::mock();
        $providerMock->shouldReceive('user')->once()->andReturn($socialUser);

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($providerMock);

        $this->withSession(['social_auth_role' => 'instructor'])
            ->get(route('social.callback', ['provider' => 'google']))
            ->assertRedirect(route('teacher.index'));

        $user = User::where('email', 'social.teacher@exams.test')->firstOrFail();
        $this->assertSame('instructor', $user->role);
        $this->assertDatabaseHas('social_accounts', [
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_id' => 'google-98765',
        ]);

        // Test X callback when email is null (no confirmed_email scope)
        $this->post('/logout');

        $xUser = Mockery::mock(SocialiteUserContract::class);
        $xUser->shouldReceive('getId')->andReturn('x-55511');
        $xUser->shouldReceive('getEmail')->andReturn(null);
        $xUser->shouldReceive('getName')->andReturn(null);
        $xUser->shouldReceive('getNickname')->andReturn('xhandle');
        $xUser->shouldReceive('getAvatar')->andReturn(null);

        $xProviderMock = Mockery::mock();
        $xProviderMock->shouldReceive('user')->once()->andReturn($xUser);

        Socialite::shouldReceive('driver')->with('x')->once()->andReturn($xProviderMock);

        $this->get(route('social.callback', ['provider' => 'x']))
            ->assertRedirect(route('home'));

        $this->assertDatabaseHas('social_accounts', [
            'provider' => 'x',
            'provider_id' => 'x-55511',
        ]);
    }

    public function test_social_callback_links_existing_user_and_blocks_suspended_user(): void
    {
        $existing = User::factory()->student()->create([
            'email' => 'fbuser@exams.test',
            'is_active' => false,
        ]);

        $fbUser = Mockery::mock(SocialiteUserContract::class);
        $fbUser->shouldReceive('getId')->andReturn('fb-112233');
        $fbUser->shouldReceive('getEmail')->andReturn('fbuser@exams.test');
        $fbUser->shouldReceive('getName')->andReturn('FB User');
        $fbUser->shouldReceive('getNickname')->andReturn(null);
        $fbUser->shouldReceive('getAvatar')->andReturn(null);

        $fbMock = Mockery::mock();
        $fbMock->shouldReceive('user')->once()->andReturn($fbUser);

        Socialite::shouldReceive('driver')->with('facebook')->once()->andReturn($fbMock);

        $this->get(route('social.callback', ['provider' => 'facebook']))
            ->assertRedirect(route('login'))
            ->assertSessionHas('error');

        $this->assertGuest();

        // Activate and retry
        $existing->update(['is_active' => true]);
        $fbMock2 = Mockery::mock();
        $fbMock2->shouldReceive('user')->once()->andReturn($fbUser);
        Socialite::shouldReceive('driver')->with('facebook')->once()->andReturn($fbMock2);

        $this->get(route('social.callback', ['provider' => 'facebook']))
            ->assertRedirect(route('home'));

        $this->assertAuthenticatedAs($existing);
        $this->assertDatabaseHas('social_accounts', [
            'user_id' => $existing->id,
            'provider' => 'facebook',
            'provider_id' => 'fb-112233',
        ]);
    }

    public function test_social_account_factory_creates_valid_record(): void
    {
        $account = SocialAccount::factory()->create();

        $this->assertDatabaseHas('social_accounts', ['id' => $account->id]);
    }
}
