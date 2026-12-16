import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertCircle,
    ArrowRight,
    Eye,
    EyeOff,
    KeyRound,
    Mail,
    Shield,
    UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

function GoogleIcon() {
    return (
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
            <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
        </svg>
    );
}

function FacebookIcon() {
    return (
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-[#1877F2]" aria-hidden="true">
            <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.971h-1.514c-1.491 0-1.956.93-1.956 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
        </svg>
    );
}

function XIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            className="h-4 w-4 shrink-0 fill-slate-900 dark:fill-white"
            aria-hidden="true"
        >
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
    );
}

export default function Auth({ initialMode = 'login', oauthConfigured = {} }) {
    const { siteSettings } = usePage().props;
    const { t } = usePreferences();

    const [mode, setMode] = useState(initialMode);
    const [showPassword, setShowPassword] = useState(false);

    useEffect(() => {
        setMode(initialMode);
    }, [initialMode]);

    const allowRegistration = siteSettings?.allow_registration ?? true;
    const allowTeacher = siteSettings?.allow_teacher_registration ?? true;
    const requireTeacherApproval = Boolean(siteSettings?.require_teacher_approval);

    const loginForm = useForm({
        email: '',
        password: '',
        remember: true,
    });

    const registerForm = useForm({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
        role: 'student',
        headline: '',
    });

    const switchMode = (nextMode) => {
        setMode(nextMode);
        if (typeof window !== 'undefined') {
            const targetPath = nextMode === 'register' ? '/register' : '/login';
            if (window.location.pathname !== targetPath) {
                window.history.replaceState({}, '', targetPath);
            }
        }
    };

    const submitLogin = (e) => {
        e.preventDefault();
        loginForm.post('/login');
    };

    const submitRegister = (e) => {
        e.preventDefault();
        registerForm.post('/register');
    };

    const loginAsDemo = (email) => {
        router.post('/login', {
            email,
            password: 'password',
            remember: true,
        });
    };

    const roleQuery = mode === 'register' ? `?role=${registerForm.data.role}` : '';

    const socialProviders = [
        {
            id: 'google',
            label: t('auth.continue_google'),
            icon: <GoogleIcon />,
            configured: Boolean(oauthConfigured.google),
        },
        {
            id: 'facebook',
            label: t('auth.continue_facebook'),
            icon: <FacebookIcon />,
            configured: Boolean(oauthConfigured.facebook),
        },
        {
            id: 'x',
            label: t('auth.continue_x'),
            icon: <XIcon />,
            configured: Boolean(oauthConfigured.x),
        },
    ];

    const configuredSocialProviders = socialProviders.filter((p) => p.configured);
    const socialColsClass =
        configuredSocialProviders.length === 1
            ? 'grid-cols-1'
            : configuredSocialProviders.length === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1 sm:grid-cols-3';

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/70 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    return (
        <AppLayout>
            <Head title={mode === 'register' ? t('auth.register_title') : t('auth.login_title')} />

            <div className="mx-auto max-w-lg px-4 py-12">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8 shadow-sm space-y-6">
                    {/* Header */}
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                            <Activity className="h-5 w-5" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                                {mode === 'register' ? t('auth.register_heading') : t('auth.login_heading')}
                            </h1>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {mode === 'register' ? t('auth.register_sub') : t('auth.login_sub')}
                            </p>
                        </div>
                    </div>

                    {/* Unified Sign In / Sign Up Switcher */}
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                        <button
                            type="button"
                            onClick={() => switchMode('login')}
                            className={`rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
                                mode === 'login'
                                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                        >
                            {t('auth.tab_login')}
                        </button>
                        <button
                            type="button"
                            onClick={() => switchMode('register')}
                            className={`rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
                                mode === 'register'
                                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                        >
                            {t('auth.tab_register')}
                        </button>
                    </div>

                    {/* Account Role Selector (placed before OAuth in register mode so social signups inherit chosen role) */}
                    {mode === 'register' && allowRegistration && (
                        <div>
                            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                                {t('auth.account_role')}
                            </label>
                            <div className={`grid gap-2 ${allowTeacher ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                                {[
                                    { value: 'student', label: t('auth.role_student_label') },
                                    ...(allowTeacher
                                        ? [{ value: 'instructor', label: t('auth.role_teacher_label') }]
                                        : []),
                                ].map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => registerForm.setData('role', opt.value)}
                                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                                            registerForm.data.role === opt.value
                                                ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-600/20'
                                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                            {allowTeacher && requireTeacherApproval && registerForm.data.role === 'instructor' && (
                                <p className="mt-2 rounded-xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/40 px-3 py-2 text-[11px] font-medium text-sky-800 dark:text-sky-200">
                                    {t('auth.teacher_approval_note')}
                                </p>
                            )}
                        </div>
                    )}

                    {/* Social OAuth Buttons (only shown when configured) */}
                    {configuredSocialProviders.length > 0 && (
                        <>
                            <div className="space-y-2.5">
                                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                    <span>{t('auth.social_title')}</span>
                                </div>
                                <div className={`grid ${socialColsClass} gap-2.5`}>
                                    {configuredSocialProviders.map((provider) => (
                                        <a
                                            key={provider.id}
                                            href={`/auth/${provider.id}/redirect${roleQuery}`}
                                            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
                                        >
                                            {provider.icon}
                                            <span>{provider.label}</span>
                                        </a>
                                    ))}
                                </div>
                            </div>

                            {/* Divider */}
                            <div className="relative flex items-center py-1">
                                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                                <span className="mx-3 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                    {t('auth.or_continue')}
                                </span>
                                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                            </div>
                        </>
                    )}

                    {/* Sign In Form */}
                    {mode === 'login' ? (
                        <form onSubmit={submitLogin} className="space-y-4">
                            <div>
                                <label
                                    htmlFor="auth_login_email"
                                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
                                >
                                    {t('auth.email')}
                                </label>
                                <div className="relative">
                                    <Mail className="h-4 w-4 text-slate-400 absolute start-3 top-3" />
                                    <input
                                        id="auth_login_email"
                                        type="email"
                                        value={loginForm.data.email}
                                        onChange={(e) => loginForm.setData('email', e.target.value)}
                                        className={`${inputClass} ps-9`}
                                        placeholder="you@example.com"
                                        required
                                    />
                                </div>
                                {loginForm.errors.email && (
                                    <p className="mt-1 text-xs text-rose-600">{loginForm.errors.email}</p>
                                )}
                            </div>

                            <div>
                                <label
                                    htmlFor="auth_login_password"
                                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
                                >
                                    {t('auth.password')}
                                </label>
                                <div className="relative">
                                    <KeyRound className="h-4 w-4 text-slate-400 absolute start-3 top-3" />
                                    <input
                                        id="auth_login_password"
                                        type={showPassword ? 'text' : 'password'}
                                        value={loginForm.data.password}
                                        onChange={(e) => loginForm.setData('password', e.target.value)}
                                        className={`${inputClass} ps-9 pe-10`}
                                        placeholder="••••••••"
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        aria-label={showPassword ? t('auth.hide_password') : t('auth.show_password')}
                                        title={showPassword ? t('auth.hide_password') : t('auth.show_password')}
                                        className="absolute end-2.5 top-2.5 rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                    >
                                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </button>
                                </div>
                                {loginForm.errors.password && (
                                    <p className="mt-1 text-xs text-rose-600">{loginForm.errors.password}</p>
                                )}
                            </div>

                            <div className="flex items-center justify-between gap-2">
                                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={loginForm.data.remember}
                                        onChange={(e) => loginForm.setData('remember', e.target.checked)}
                                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                    />
                                    {t('auth.remember')}
                                </label>
                                <Link
                                    href="/forgot-password"
                                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                >
                                    {t('auth.forgot_link')}
                                </Link>
                            </div>

                            <button
                                type="submit"
                                disabled={loginForm.processing}
                                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
                            >
                                {t('nav.sign_in')}
                                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                            </button>
                        </form>
                    ) : !allowRegistration ? (
                        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/50 p-4 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2.5">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span>{t('auth.registration_disabled')}</span>
                        </div>
                    ) : (
                        <form onSubmit={submitRegister} className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                                    {t('auth.full_name')}
                                </label>
                                <input
                                    type="text"
                                    value={registerForm.data.name}
                                    onChange={(e) => registerForm.setData('name', e.target.value)}
                                    className={inputClass}
                                    required
                                />
                                {registerForm.errors.name && (
                                    <p className="mt-1 text-xs text-rose-600">{registerForm.errors.name}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                                    {t('auth.email')}
                                </label>
                                <input
                                    type="email"
                                    value={registerForm.data.email}
                                    onChange={(e) => registerForm.setData('email', e.target.value)}
                                    className={inputClass}
                                    required
                                />
                                {registerForm.errors.email && (
                                    <p className="mt-1 text-xs text-rose-600">{registerForm.errors.email}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                                    {t('auth.headline_optional')}
                                </label>
                                <input
                                    type="text"
                                    value={registerForm.data.headline}
                                    onChange={(e) => registerForm.setData('headline', e.target.value)}
                                    className={inputClass}
                                    placeholder={t('auth.headline_placeholder')}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                                        {t('auth.password')}
                                    </label>
                                    <div className="relative">
                                        <input
                                            type={showPassword ? 'text' : 'password'}
                                            value={registerForm.data.password}
                                            onChange={(e) => registerForm.setData('password', e.target.value)}
                                            className={`${inputClass} pe-10`}
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword((prev) => !prev)}
                                            aria-label={showPassword ? t('auth.hide_password') : t('auth.show_password')}
                                            title={showPassword ? t('auth.hide_password') : t('auth.show_password')}
                                            className="absolute end-2.5 top-2.5 rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                        >
                                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                        </button>
                                    </div>
                                    {registerForm.errors.password && (
                                        <p className="mt-1 text-xs text-rose-600">{registerForm.errors.password}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                                        {t('auth.confirm_password')}
                                    </label>
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        value={registerForm.data.password_confirmation}
                                        onChange={(e) =>
                                            registerForm.setData('password_confirmation', e.target.value)
                                        }
                                        className={inputClass}
                                        required
                                    />
                                    {registerForm.errors.password_confirmation && (
                                        <p className="mt-1 text-xs text-rose-600">
                                            {registerForm.errors.password_confirmation}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={registerForm.processing}
                                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
                            >
                                {t('auth.create_account_btn')}
                                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                            </button>
                        </form>
                    )}

                    {/* Quick Demo Accounts */}
                    <div className="pt-5 border-t border-slate-100 dark:border-slate-800">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                            {t('auth.quick_demo')}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <button
                                type="button"
                                onClick={() => loginAsDemo('student@exams.test')}
                                className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:border-indigo-200 dark:hover:border-indigo-700 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                            >
                                <span className="flex items-center gap-1 max-w-full">
                                    <UserCheck className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">{t('auth.demo_student')}</span>
                                </span>
                                <span className="text-[10px] font-mono font-normal text-slate-400 truncate max-w-full" dir="ltr">
                                    student@exams.test
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => loginAsDemo('instructor@exams.test')}
                                className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:border-indigo-200 dark:hover:border-indigo-700 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                            >
                                <span className="flex items-center gap-1 max-w-full">
                                    <UserCheck className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">{t('auth.demo_teacher')}</span>
                                </span>
                                <span className="text-[10px] font-mono font-normal text-slate-400 truncate max-w-full" dir="ltr">
                                    instructor@exams.test
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => loginAsDemo('admin@exams.test')}
                                className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-500/10 px-2 py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors cursor-pointer"
                            >
                                <span className="flex items-center gap-1 max-w-full">
                                    <Shield className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">{t('auth.demo_admin')}</span>
                                </span>
                                <span className="text-[10px] font-mono font-normal text-emerald-600/80 dark:text-emerald-400/80 truncate max-w-full" dir="ltr">
                                    admin@exams.test
                                </span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
