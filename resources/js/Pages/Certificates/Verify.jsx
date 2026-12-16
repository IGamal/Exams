import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Award,
    Calendar,
    ExternalLink,
    Lock,
    Search,
    ShieldAlert,
    ShieldCheck,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function CertificateVerify({
    lookupCode = '',
    lookupStatus = null,
    resultsAvailableAt = null,
    certificate = null,
}) {
    const { t, locale } = usePreferences();
    const [code, setCode] = useState(lookupCode ?? '');

    const handleVerify = (e) => {
        e.preventDefault();
        const trimmed = code.trim().toUpperCase();
        if (!trimmed) return;
        router.get('/verify', { code: trimmed }, { preserveState: true, preserveScroll: true });
    };

    return (
        <AppLayout>
            <Head title={t('verify.page_title')} />

            <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-10 space-y-6">
                <div>
                    <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                        {t('results.back_catalog')}
                    </Link>
                </div>

                {/* Search Card */}
                <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-5">
                    <div className="flex items-start gap-3.5">
                        <div className="h-12 w-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                            <ShieldCheck className="h-6 w-6" />
                        </div>
                        <div className="space-y-1">
                            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                                {t('verify.heading')}
                            </h1>
                            <p className="text-sm text-slate-600 dark:text-slate-300">
                                {t('verify.sub')}
                            </p>
                        </div>
                    </div>

                    <form onSubmit={handleVerify} className="flex flex-col sm:flex-row gap-2.5">
                        <div className="relative flex-1">
                            <Search className="h-4 w-4 text-slate-400 absolute start-3.5 top-3.5" />
                            <input
                                type="text"
                                dir="ltr"
                                value={code}
                                onChange={(e) => setCode(e.target.value.toUpperCase())}
                                placeholder={t('verify.placeholder')}
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 ps-10 pe-4 py-3 font-mono text-sm font-semibold tracking-wider text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                required
                            />
                        </div>
                        <button
                            type="submit"
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors cursor-pointer shrink-0"
                        >
                            <ShieldCheck className="h-4 w-4" />
                            {t('verify.submit_btn')}
                        </button>
                    </form>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t('verify.hint')}
                    </p>
                </section>

                {/* Result State */}
                {lookupStatus === 'not_found' && (
                    <div className="rounded-2xl border border-rose-200 dark:border-rose-800/60 bg-white dark:bg-slate-900 p-8 text-center space-y-3 shadow-sm">
                        <div className="mx-auto h-12 w-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                            <XCircle className="h-6 w-6" />
                        </div>
                        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                            {t('verify.not_found_title')}
                        </h2>
                        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                            {t('verify.not_found_body', { code: lookupCode })}
                        </p>
                    </div>
                )}

                {lookupStatus === 'locked' && (
                    <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-8 text-center space-y-3 shadow-sm">
                        <div className="mx-auto h-12 w-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                            <Lock className="h-6 w-6" />
                        </div>
                        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                            {certificate?.exam_title}
                        </h2>
                        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                            {t('results_lock.body', {
                                date: resultsAvailableAt
                                    ? new Date(resultsAvailableAt).toLocaleString(
                                          locale === 'ar' ? 'ar-EG' : 'en-US'
                                      )
                                    : '—',
                            })}
                        </p>
                    </div>
                )}

                {(lookupStatus === 'valid' || lookupStatus === 'revoked') && certificate && (
                    <div
                        className={`rounded-3xl border-2 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-6 ${
                            lookupStatus === 'valid'
                                ? 'border-emerald-200 dark:border-emerald-800/70'
                                : 'border-rose-200 dark:border-rose-800/70'
                        }`}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                            <div className="flex items-center gap-3">
                                <div
                                    className={`h-11 w-11 rounded-2xl flex items-center justify-center ${
                                        lookupStatus === 'valid'
                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                    }`}
                                >
                                    {lookupStatus === 'valid' ? (
                                        <Award className="h-6 w-6" />
                                    ) : (
                                        <ShieldAlert className="h-6 w-6" />
                                    )}
                                </div>
                                <div>
                                    <div className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400" dir="ltr">
                                        {certificate.certificate_code}
                                    </div>
                                    <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                                        {certificate.recipient_name}
                                    </h2>
                                </div>
                            </div>

                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ${
                                    lookupStatus === 'valid'
                                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                        : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                }`}
                            >
                                {lookupStatus === 'valid' ? (
                                    <ShieldCheck className="h-4 w-4" />
                                ) : (
                                    <ShieldAlert className="h-4 w-4" />
                                )}
                                {lookupStatus === 'valid' ? t('cert.status_valid') : t('cert.status_revoked')}
                            </span>
                        </div>

                        <div className="space-y-2">
                            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                {t('verify.assessment_label')}
                            </div>
                            <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400">
                                {certificate.exam_title}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                                {certificate.topic?.name && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 font-semibold text-slate-700 dark:text-slate-200">
                                        <span
                                            className="h-2 w-2 rounded-full"
                                            style={{ backgroundColor: certificate.topic.color }}
                                        />
                                        {certificate.topic.name}
                                    </span>
                                )}
                                {certificate.instructor_name && (
                                    <span>
                                        {t('cert.authorized_by')}:{' '}
                                        <strong className="text-slate-700 dark:text-slate-200">
                                            {certificate.instructor_name}
                                        </strong>
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 text-center">
                            <div>
                                <div className="text-[11px] font-semibold uppercase text-slate-400">
                                    {t('cert.score')}
                                </div>
                                <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                                    {certificate.final_score}%
                                </div>
                            </div>
                            <div>
                                <div className="text-[11px] font-semibold uppercase text-slate-400">
                                    {t('cert.ability_theta')}
                                </div>
                                <div className="text-lg font-extrabold text-slate-900 dark:text-white font-mono" dir="ltr">
                                    {certificate.theta >= 0 ? `+${certificate.theta}` : certificate.theta}
                                </div>
                            </div>
                            <div>
                                <div className="text-[11px] font-semibold uppercase text-slate-400">
                                    {t('cert.band')}
                                </div>
                                <div className="text-sm font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                                    {t(`band.${certificate.proficiency_band}`) || certificate.proficiency_band}
                                </div>
                            </div>
                            <div>
                                <div className="text-[11px] font-semibold uppercase text-slate-400">
                                    {t('cert.issued_date')}
                                </div>
                                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-1.5 inline-flex items-center gap-1">
                                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                    {certificate.issued_at
                                        ? new Date(certificate.issued_at).toLocaleDateString(
                                              locale === 'ar' ? 'ar-EG' : 'en-US'
                                          )
                                        : '—'}
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <Link
                                href={`/certificates/${certificate.certificate_code}`}
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors"
                            >
                                <ExternalLink className="h-3.5 w-3.5" />
                                {t('verify.open_full_cert')}
                            </Link>
                        </div>
                    </div>
                )}
            </div>
        </AppLayout>
    );
}
