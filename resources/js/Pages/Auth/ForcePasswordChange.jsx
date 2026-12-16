import { Head, useForm } from '@inertiajs/react';
import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function ForcePasswordChange({ student }) {
    const { t } = usePreferences();
    const [showPasswords, setShowPasswords] = useState(false);

    const form = useForm({
        password: '',
        password_confirmation: '',
    });

    const submit = (e) => {
        e.preventDefault();
        form.post('/first-login/password');
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    return (
        <AppLayout>
            <Head title={t('first_login.title')} />

            <div className="mx-auto max-w-lg px-4 py-12">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8 shadow-sm space-y-6">
                    <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                            <KeyRound className="h-5 w-5" />
                        </div>
                        <div>
                            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
                                {t('first_login.heading')}
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                                {t('first_login.sub')}
                            </p>
                        </div>
                    </div>

                    <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/30 px-4 py-3 text-xs space-y-0.5">
                        <div className="font-bold text-slate-900 dark:text-white">{student?.name}</div>
                        <div className="font-mono text-indigo-700 dark:text-indigo-300" dir="ltr">
                            {student?.email}
                        </div>
                    </div>

                    <form onSubmit={submit} className="space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                {t('account.new_password')}
                            </span>
                            <button
                                type="button"
                                onClick={() => setShowPasswords((p) => !p)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                                {showPasswords ? (
                                    <>
                                        <EyeOff className="h-3.5 w-3.5" />
                                        {t('account.hide_passwords')}
                                    </>
                                ) : (
                                    <>
                                        <Eye className="h-3.5 w-3.5" />
                                        {t('account.show_passwords')}
                                    </>
                                )}
                            </button>
                        </div>

                        <div>
                            <input
                                type={showPasswords ? 'text' : 'password'}
                                value={form.data.password}
                                onChange={(e) => form.setData('password', e.target.value)}
                                className={inputClass}
                                placeholder="••••••••"
                                minLength={8}
                                required
                                autoFocus
                            />
                            {form.errors.password && (
                                <p className="text-xs text-rose-600 mt-1">{form.errors.password}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('auth.confirm_password')}
                            </label>
                            <input
                                type={showPasswords ? 'text' : 'password'}
                                value={form.data.password_confirmation}
                                onChange={(e) => form.setData('password_confirmation', e.target.value)}
                                className={inputClass}
                                placeholder="••••••••"
                                minLength={8}
                                required
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={form.processing}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                        >
                            <ShieldCheck className="h-4 w-4" />
                            {t('first_login.submit')}
                        </button>
                    </form>
                </div>
            </div>
        </AppLayout>
    );
}
