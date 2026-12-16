import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    Award,
    Calendar,
    Check,
    Copy,
    Lock,
    Printer,
    ShieldAlert,
    ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import QrCodeSvg from '../../Components/QrCodeSvg';
import { usePreferences } from '../../Contexts/PreferencesContext';
import { copyTextToClipboard } from '../../utils/clipboard';
import AppLayout from '../../Layouts/AppLayout';

export default function CertificateShow({
    certificate,
    resultsHidden = false,
    resultsAvailableAt = null,
}) {
    const { t, locale } = usePreferences();
    const { siteSettings } = usePage().props;
    const [copied, setCopied] = useState(false);

    const verificationUrl =
        certificate?.verification_url ||
        (typeof window !== 'undefined' ? window.location.href : '');

    const copyLink = async () => {
        const ok = await copyTextToClipboard(verificationUrl);
        if (ok) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    return (
        <AppLayout>
            <Head title={`${t('cert.page_title')} · ${certificate?.certificate_code ?? ''}`} />

            <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                        {t('results.back_catalog')}
                    </Link>

                    {!resultsHidden && (
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={copyLink}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                            >
                                {copied ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                )}
                                {copied ? t('cert.link_copied') : t('cert.copy_link')}
                            </button>
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                            >
                                <Printer className="h-3.5 w-3.5" />
                                {t('cert.print_btn')}
                            </button>
                        </div>
                    )}
                </div>

                {resultsHidden ? (
                    <div className="rounded-3xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-10 text-center space-y-3 shadow-sm">
                        <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-400">
                            <Lock className="h-7 w-7" />
                        </div>
                        <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
                            {certificate?.exam_title}
                        </h1>
                        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto">
                            {t('results_lock.body', {
                                date: resultsAvailableAt
                                    ? new Date(resultsAvailableAt).toLocaleString(
                                          locale === 'ar' ? 'ar-EG' : 'en-US'
                                      )
                                    : '',
                            })}
                        </p>
                    </div>
                ) : (
                    <div
                        className="relative overflow-hidden rounded-3xl border-2 bg-white dark:bg-slate-900 p-8 sm:p-12 shadow-lg print:shadow-none print:border-slate-300"
                        style={{
                            borderColor: certificate.teacher_branding?.brand_color
                                ? `${certificate.teacher_branding.brand_color}44`
                                : undefined,
                        }}
                    >
                        {/* Decorative Corner Accent */}
                        <div
                            className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-indigo-600 via-violet-500 to-emerald-500"
                            style={
                                certificate.teacher_branding?.brand_color
                                    ? { background: certificate.teacher_branding.brand_color }
                                    : undefined
                            }
                        />

                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-6">
                            <div className="flex items-center gap-3">
                                {certificate.teacher_branding?.logo_url ? (
                                    <img
                                        src={certificate.teacher_branding.logo_url}
                                        alt={certificate.teacher_branding.academy_name || t('cert.issuer_label')}
                                        className="h-12 max-w-[160px] object-contain"
                                    />
                                ) : (
                                    <div
                                        className="h-12 w-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm"
                                        style={
                                            certificate.teacher_branding?.brand_color
                                                ? { backgroundColor: certificate.teacher_branding.brand_color }
                                                : undefined
                                        }
                                    >
                                        <Award className="h-6 w-6" />
                                    </div>
                                )}
                                <div>
                                    <div
                                        className="text-[11px] font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400"
                                        style={
                                            certificate.teacher_branding?.brand_color
                                                ? { color: certificate.teacher_branding.brand_color }
                                                : undefined
                                        }
                                    >
                                        {certificate.teacher_branding?.academy_name || t('cert.issuer_label')}
                                    </div>
                                    <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                                        {t('cert.heading')}
                                    </h1>
                                    {certificate.teacher_branding?.academy_tagline && (
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                            {certificate.teacher_branding.academy_tagline}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {certificate.is_valid ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-3.5 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                                    <ShieldCheck className="h-4 w-4" />
                                    {t('cert.status_valid')}
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-3.5 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                                    <ShieldAlert className="h-4 w-4" />
                                    {t('cert.status_revoked')}
                                </span>
                            )}
                        </div>

                        <div className="py-8 text-center space-y-4">
                            <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                                {t('cert.awarded_to')}
                            </p>
                            <div className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                                {certificate.recipient_name}
                            </div>
                            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
                                {t('cert.completion_text')}
                            </p>
                            <div className="text-xl sm:text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                                {certificate.exam_title}
                            </div>
                            {certificate.topic?.name && (
                                <span
                                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                                >
                                    <span
                                        className="h-2 w-2 rounded-full"
                                        style={{ backgroundColor: certificate.topic.color }}
                                    />
                                    {certificate.topic.name}
                                </span>
                            )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 text-center">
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

                        <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-6">
                            <div className="space-y-2 text-center sm:text-start">
                                {(certificate.teacher_branding?.certificate_signature_url ||
                                    siteSettings?.certificate_signature_url) && (
                                    <div className="inline-block">
                                        <img
                                            src={
                                                certificate.teacher_branding?.certificate_signature_url ||
                                                siteSettings.certificate_signature_url
                                            }
                                            alt={
                                                certificate.teacher_branding?.certificate_signer_name ||
                                                siteSettings?.certificate_signer_name ||
                                                'Official Signature'
                                            }
                                            className="h-12 max-w-[180px] object-contain mx-auto sm:mx-0"
                                        />
                                    </div>
                                )}
                                {(certificate.teacher_branding?.certificate_signer_name ||
                                    certificate.teacher_branding?.certificate_signer_title ||
                                    siteSettings?.certificate_signer_name ||
                                    siteSettings?.certificate_signer_title) && (
                                    <div className="text-xs text-slate-600 dark:text-slate-300">
                                        <span className="font-bold text-slate-900 dark:text-white">
                                            {certificate.teacher_branding?.certificate_signer_name ||
                                                siteSettings?.certificate_signer_name}
                                        </span>
                                        {(certificate.teacher_branding?.certificate_signer_title ||
                                            siteSettings?.certificate_signer_title) && (
                                            <span className="text-slate-500 dark:text-slate-400">
                                                {' · '}
                                                {certificate.teacher_branding?.certificate_signer_title ||
                                                    siteSettings?.certificate_signer_title}
                                            </span>
                                        )}
                                    </div>
                                )}
                                {certificate.instructor_name && (
                                    <div className="text-xs text-slate-500 dark:text-slate-400">
                                        {t('cert.authorized_by')}:{' '}
                                        <span className="font-bold text-slate-800 dark:text-slate-100">
                                            {certificate.instructor_name}
                                        </span>
                                    </div>
                                )}
                                <div className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('cert.verification_code')}:{' '}
                                    <span className="font-mono font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md" dir="ltr">
                                        {certificate.certificate_code}
                                    </span>
                                </div>
                                <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 break-all" dir="ltr">
                                    {verificationUrl}
                                </div>
                            </div>

                            <div className="flex flex-col items-center gap-1.5 shrink-0">
                                <QrCodeSvg value={verificationUrl} size={112} />
                                <span className="text-[10px] font-semibold text-slate-400">
                                    {t('cert.scan_qr')}
                                </span>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </AppLayout>
    );
}
