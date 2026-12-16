import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function ResetPassword({ token, email = '' }) {
    const { t } = usePreferences();
    const form = useForm({
        token,
        email,
        password: '',
        password_confirmation: '',
    });

    const submit = (e) => {
        e.preventDefault();
        form.post('/reset-password', {
            onFinish: () => form.reset('password', 'password_confirmation'),
        });
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/70 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    return (
        <AppLayout>
            <Head title={t('auth.reset_title')} />

            <div className="mx-auto max-w-md px-4 py-12">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8 shadow-sm space-y-6">
                    <Link
                        href="/login"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                        {t('auth.back_to_login')}
                    </Link>

                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                            <ShieldCheck className="h-5 w-5" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                                {t('auth.reset_heading')}
                            </h1>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('auth.reset_sub')}
                            </p>
                        </div>
                    </div>

                    <form onSubmit={submit} className="space-y-4">
                        <div>
                            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                                {t('auth.email')}
                            </label>
                            <div className="relative">
                                <Mail className="h-4 w-4 text-slate-400 absolute start-3 top-3" />
                                <input
                                    type="email"
                                    value={form.data.email}
                                    onChange={(e) => form.setData('email', e.target.value)}
                                    className={`${inputClass} ps-9`}
                                    required
                                />
                            </div>
                            {form.errors.email && (
                                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                                    {form.errors.email}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                                {t('account.new_password')}
                            </label>
                            <div className="relative">
                                <KeyRound className="h-4 w-4 text-slate-400 absolute start-3 top-3" />
                                <input
                                    type="password"
                                    value={form.data.password}
                                    onChange={(e) => form.setData('password', e.target.value)}
                                    className={`${inputClass} ps-9`}
                                    placeholder="••••••••"
                                    required
                                />
                            </div>
                            {form.errors.password && (
                                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                                    {form.errors.password}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                                {t('auth.confirm_password')}
                            </label>
                            <div className="relative">
                                <KeyRound className="h-4 w-4 text-slate-400 absolute start-3 top-3" />
                                <input
                                    type="password"
                                    value={form.data.password_confirmation}
                                    onChange={(e) => form.setData('password_confirmation', e.target.value)}
                                    className={`${inputClass} ps-9`}
                                    placeholder="••••••••"
                                    required
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={form.processing}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                            {t('auth.reset_submit')}
                            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                        </button>
                    </form>
                </div>
            </div>
        </AppLayout>
    );
}
