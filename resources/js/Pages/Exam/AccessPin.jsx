import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, Clock, KeyRound, Layers, Lock, Sparkles, Ticket } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function AccessPin({ exam }) {
    const { t } = usePreferences();
    const requiresPin = Boolean(exam.requires_pin ?? true);
    const requiresVoucher = Boolean(exam.requires_voucher);

    const form = useForm({
        access_pin: '',
        voucher_code: '',
    });

    const canSubmit =
        (!requiresPin || form.data.access_pin.trim() !== '') &&
        (!requiresVoucher || form.data.voucher_code.trim() !== '');

    const submit = (e) => {
        e.preventDefault();
        form.post(`/exams/${exam.id}/start`);
    };

    return (
        <AppLayout>
            <Head title={`${t('pin.page_title')} · ${exam.title}`} />

            <div className="mx-auto max-w-md px-4 py-12">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-sm space-y-6">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                        {t('results.back_catalog')}
                    </Link>

                    <div className="flex items-start gap-3">
                        <div className="h-11 w-11 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                            <Lock className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                                {t('pin.badge')}
                            </div>
                            <h1 className="text-lg font-extrabold text-slate-900 dark:text-white leading-snug mt-0.5">
                                {exam.title}
                            </h1>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                                <span className="inline-flex items-center gap-1">
                                    <Layers className="h-3.5 w-3.5" />
                                    {exam.min_questions}–{exam.max_questions}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                    <Clock className="h-3.5 w-3.5" />
                                    {t('dash.minutes', { min: exam.time_limit_minutes })}
                                </span>
                                {requiresVoucher && exam.access_price !== null && exam.access_price !== undefined && (
                                    <span
                                        className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 font-mono"
                                        dir="ltr"
                                    >
                                        {Number(exam.access_price).toFixed(2)} {exam.access_currency || 'USD'}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    <form onSubmit={submit} className="space-y-4">
                        {requiresPin && (
                            <div>
                                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                                    {t('pin.label')}
                                </label>
                                <div className="relative">
                                    <KeyRound className="h-4 w-4 text-slate-400 absolute start-3 top-3" />
                                    <input
                                        type="text"
                                        dir="ltr"
                                        value={form.data.access_pin}
                                        onChange={(e) => form.setData('access_pin', e.target.value)}
                                        placeholder={t('pin.placeholder')}
                                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 ps-9 pe-3.5 py-2.5 text-sm font-mono tracking-widest text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                        required={requiresPin}
                                        autoFocus={requiresPin && !requiresVoucher}
                                    />
                                </div>
                                {form.errors.access_pin && (
                                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                                        {form.errors.access_pin}
                                    </p>
                                )}
                            </div>
                        )}

                        {requiresVoucher && (
                            <div>
                                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                                    {t('pro.voucher_code_label')}
                                </label>
                                <div className="relative">
                                    <Ticket className="h-4 w-4 text-emerald-500 absolute start-3 top-3" />
                                    <input
                                        type="text"
                                        dir="ltr"
                                        value={form.data.voucher_code}
                                        onChange={(e) => form.setData('voucher_code', e.target.value.toUpperCase())}
                                        placeholder={t('pro.voucher_code_placeholder')}
                                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 ps-9 pe-3.5 py-2.5 text-sm font-mono tracking-wider uppercase text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                        required={requiresVoucher}
                                        autoFocus={!requiresPin}
                                    />
                                </div>
                                {form.errors.voucher_code && (
                                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                                        {form.errors.voucher_code}
                                    </p>
                                )}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={form.processing || !canSubmit}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                            {requiresVoucher && !requiresPin ? t('pro.voucher_unlock_btn') : t('pin.submit')}
                            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                        </button>

                        {exam.practice_enabled && (
                            <button
                                type="button"
                                onClick={() => router.post(`/exams/${exam.id}/start`, { practice: true })}
                                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/70 dark:bg-violet-950/35 px-4 py-2 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 transition-colors cursor-pointer"
                            >
                                <Sparkles className="h-3.5 w-3.5" />
                                {t('practice.start_btn')}
                            </button>
                        )}
                    </form>
                </div>
            </div>
        </AppLayout>
    );
}
