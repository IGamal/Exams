import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, KeyRound, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import { ALERT_DISMISS_MS, useAutoDismiss } from '../../hooks/useAutoDismiss';
import AppLayout from '../../Layouts/AppLayout';

export default function ForgotPassword() {
    const { flash } = usePage().props;
    const { t } = usePreferences();
    const form = useForm({
        email: '',
    });
    const [showSuccessBanner, setShowSuccessBanner] = useState(Boolean(flash?.success));
    const [successTick, setSuccessTick] = useState(0);
    const [errorTick, setErrorTick] = useState(0);

    const submit = (e) => {
        e.preventDefault();
        form.clearErrors();
        form.post('/forgot-password', {
            preserveScroll: true,
            onSuccess: () => {
                setShowSuccessBanner(true);
                setSuccessTick((n) => n + 1);
            },
            onError: () => {
                setShowSuccessBanner(false);
                setErrorTick((n) => n + 1);
            },
        });
    };

    const localizeEmailError = (rawError) => {
        if (!rawError) {
            return '';
        }
        const lower = rawError.toLowerCase();
        if (rawError === 'mail_delivery_failed') {
            return t('auth.reset_mail_failed');
        }
        if (lower.includes("can't find a user") || lower.includes('passwords.user')) {
            return t('auth.reset_email_not_found');
        }
        if (lower.includes('wait before retrying') || lower.includes('passwords.throttled')) {
            return t('auth.reset_throttled');
        }
        return rawError;
    };

    const emailError = localizeEmailError(form.errors.email);

    useEffect(() => {
        if (flash?.success && !emailError) {
            setShowSuccessBanner(true);
            setSuccessTick((n) => n + 1);
        } else if (!flash?.success) {
            setShowSuccessBanner(false);
        }
    }, [flash?.success, emailError]);

    useAutoDismiss(
        showSuccessBanner && !emailError,
        () => setShowSuccessBanner(false),
        ALERT_DISMISS_MS,
        successTick
    );

    useAutoDismiss(
        Boolean(emailError),
        () => form.clearErrors('email'),
        ALERT_DISMISS_MS,
        `${errorTick}:${emailError}`
    );

    const hasSuccess = showSuccessBanner && !emailError;

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/70 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    return (
        <AppLayout>
            <Head title={t('auth.forgot_title')} />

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
                        <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                            <KeyRound className="h-5 w-5" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                                {t('auth.forgot_heading')}
                            </h1>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('auth.forgot_sub')}
                            </p>
                        </div>
                    </div>

                    {hasSuccess && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/60 px-3.5 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <span>{t('auth.reset_link_sent')}</span>
                        </div>
                    )}

                    {emailError && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/60 px-3.5 py-3 text-xs font-medium text-rose-800 dark:text-rose-200">
                            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            <span>{emailError}</span>
                        </div>
                    )}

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
                                    placeholder="you@example.com"
                                    required
                                    autoFocus
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={form.processing}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                            {form.processing ? t('auth.sending_reset_link') : t('auth.send_reset_link')}
                            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                        </button>
                    </form>
                </div>
            </div>
        </AppLayout>
    );
}
