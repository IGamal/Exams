import { Head, Link, router, useForm } from '@inertiajs/react';
import { LogOut, MailCheck, Send } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function VerifyEmail({ email = '' }) {
    const { t } = usePreferences();
    const resendForm = useForm({});

    const resend = (e) => {
        e.preventDefault();
        resendForm.post('/email/verification-notification', {
            preserveScroll: true,
        });
    };

    return (
        <AppLayout>
            <Head title={t('auth.verify_title')} />

            <div className="mx-auto max-w-md px-4 py-12">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8 shadow-sm space-y-6">
                    <div className="flex items-center gap-3">
                        <div className="h-11 w-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                            <MailCheck className="h-5 w-5" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                                {t('auth.verify_heading')}
                            </h1>
                            {email && (
                                <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400" dir="ltr">
                                    {email}
                                </p>
                            )}
                        </div>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {t('auth.verify_body')}
                    </p>

                    <form onSubmit={resend} className="space-y-3">
                        <button
                            type="submit"
                            disabled={resendForm.processing}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                            <Send className="h-4 w-4" />
                            {t('auth.verify_resend')}
                        </button>
                    </form>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <Link
                            href="/"
                            className="font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                            {t('results.back_catalog')}
                        </Link>
                        <button
                            type="button"
                            onClick={() => router.post('/logout')}
                            className="inline-flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                            <LogOut className="h-3.5 w-3.5" />
                            {t('nav.sign_out')}
                        </button>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
