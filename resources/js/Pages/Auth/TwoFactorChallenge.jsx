import { Head, Link, useForm } from '@inertiajs/react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function TwoFactorChallenge() {
    const { t } = usePreferences();
    const [useRecovery, setUseRecovery] = useState(false);

    const form = useForm({
        code: '',
        recovery_code: '',
    });

    const submit = (e) => {
        e.preventDefault();
        form.post('/two-factor-challenge');
    };

    return (
        <AppLayout>
            <Head title={t('auth.tfa_challenge_title')} />

            <div className="mx-auto max-w-md px-4 py-14">
                <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm space-y-6">
                    <div className="text-center space-y-2">
                        <div className="mx-auto h-12 w-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                            <ShieldCheck className="h-6 w-6" />
                        </div>
                        <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
                            {t('auth.tfa_challenge_title')}
                        </h1>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {useRecovery ? t('auth.tfa_recovery_desc') : t('auth.tfa_code_desc')}
                        </p>
                    </div>

                    <form onSubmit={submit} className="space-y-4">
                        {!useRecovery ? (
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                                    {t('auth.tfa_code_label')}
                                </label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    value={form.data.code}
                                    onChange={(e) => form.setData('code', e.target.value)}
                                    placeholder="123456"
                                    dir="ltr"
                                    autoFocus
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-4 py-3 text-center text-lg font-mono font-bold tracking-widest text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                        ) : (
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                                    {t('auth.tfa_recovery_label')}
                                </label>
                                <input
                                    type="text"
                                    value={form.data.recovery_code}
                                    onChange={(e) => form.setData('recovery_code', e.target.value)}
                                    placeholder="ABCD-1234"
                                    dir="ltr"
                                    autoFocus
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-4 py-3 text-center text-sm font-mono font-bold tracking-wider text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none uppercase"
                                />
                            </div>
                        )}

                        {(form.errors.code || form.errors.recovery_code) && (
                            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                                {form.errors.code || form.errors.recovery_code}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={form.processing}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                        >
                            <KeyRound className="h-4 w-4" />
                            <span>{t('auth.tfa_verify_btn')}</span>
                        </button>
                    </form>

                    <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-4 text-xs">
                        <button
                            type="button"
                            onClick={() => {
                                setUseRecovery(!useRecovery);
                                form.setData({ code: '', recovery_code: '' });
                            }}
                            className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                            {useRecovery ? t('auth.tfa_use_app_code') : t('auth.tfa_use_recovery')}
                        </button>
                        <Link
                            href="/login"
                            className="font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                        >
                            {t('nav.sign_in')}
                        </Link>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
