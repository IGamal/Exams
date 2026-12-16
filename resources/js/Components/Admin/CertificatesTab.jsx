import { Link, router } from '@inertiajs/react';
import {
    Award,
    ExternalLink,
    RotateCcw,
    Search,
    ShieldAlert,
    ShieldCheck,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function CertificatesTab({ certificates = [] }) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [busyId, setBusyId] = useState(null);
    const [revokeTarget, setRevokeTarget] = useState(null);
    const [revokeReason, setRevokeReason] = useState('');

    const validCount = useMemo(() => certificates.filter((c) => c.is_valid).length, [certificates]);
    const revokedCount = useMemo(() => certificates.filter((c) => !c.is_valid).length, [certificates]);

    const filteredCertificates = useMemo(() => {
        const q = search.trim().toLowerCase();
        return certificates.filter((cert) => {
            const matchesStatus =
                statusFilter === 'all' ||
                (statusFilter === 'valid' ? cert.is_valid : !cert.is_valid);
            const matchesQuery =
                !q ||
                String(cert.certificate_code || '').toLowerCase().includes(q) ||
                String(cert.recipient_name || '').toLowerCase().includes(q) ||
                String(cert.user?.email || '').toLowerCase().includes(q) ||
                String(cert.exam_title || '').toLowerCase().includes(q);
            return matchesStatus && matchesQuery;
        });
    }, [certificates, search, statusFilter]);

    const openRevokeModal = (cert) => {
        setRevokeTarget(cert);
        setRevokeReason('');
    };

    const submitRevoke = (e) => {
        e.preventDefault();
        if (!revokeTarget) return;
        setBusyId(revokeTarget.id);
        router.patch(
            `/admin/certificates/${revokeTarget.id}/revoke`,
            { reason: revokeReason },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setRevokeTarget(null);
                    setRevokeReason('');
                },
                onFinish: () => setBusyId(null),
            }
        );
    };

    const restoreCertificate = async (cert) => {
        const ok = await confirm({
            title: t('confirm.action_title'),
            message: t('admin.certs_restore_confirm', { code: cert.certificate_code }),
            tone: 'primary',
        });
        if (!ok) {
            return;
        }
        setBusyId(cert.id);
        router.patch(
            `/admin/certificates/${cert.id}/restore`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            }
        );
    };

    return (
        <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
                        <Award className="h-5 w-5" />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t('admin.certs_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t('admin.certs_sub')}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[230px]">
                        <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t('admin.certs_search')}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 ps-9 pe-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                        />
                    </div>

                    <div className="flex items-center gap-1.5">
                        {[
                            { id: 'all', count: certificates.length },
                            { id: 'valid', count: validCount },
                            { id: 'revoked', count: revokedCount },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setStatusFilter(tab.id)}
                                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                    statusFilter === tab.id
                                        ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                            >
                                {t(`admin.certs_filter_${tab.id}`, { count: tab.count })}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {revokeTarget && (
                <form
                    onSubmit={submitRevoke}
                    className="rounded-2xl border border-rose-200 dark:border-rose-800/60 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3"
                >
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <h3 className="text-sm font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                                <ShieldAlert className="h-4 w-4" />
                                {t('admin.certs_revoke_title', { code: revokeTarget.certificate_code })}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {t('admin.certs_revoke_sub')}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setRevokeTarget(null)}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <input
                            type="text"
                            value={revokeReason}
                            onChange={(e) => setRevokeReason(e.target.value)}
                            placeholder={t('admin.certs_revoke_reason_ph')}
                            aria-label={t('admin.certs_revoke_reason')}
                            maxLength={300}
                            className="flex-1 min-w-[240px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-rose-500 focus:outline-none"
                        />
                        <button
                            type="button"
                            onClick={() => setRevokeTarget(null)}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                            {t('teacher.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={busyId === revokeTarget.id}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                        >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            {t('admin.certs_revoke_confirm')}
                        </button>
                    </div>
                </form>
            )}

            {filteredCertificates.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    {t('admin.certs_empty')}
                </div>
            ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-sm">
                    <table className="w-full text-sm">
                        <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <tr>
                                <th className="text-start px-5 py-3">{t('admin.certs_col_code')}</th>
                                <th className="text-start px-5 py-3">{t('admin.certs_col_recipient')}</th>
                                <th className="text-start px-5 py-3">{t('admin.certs_col_exam')}</th>
                                <th className="text-start px-5 py-3">{t('admin.certs_col_score')}</th>
                                <th className="text-start px-5 py-3">{t('admin.certs_col_issued')}</th>
                                <th className="text-start px-5 py-3">{t('admin.col_status')}</th>
                                <th className="text-end px-5 py-3">{t('admin.col_actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredCertificates.map((cert) => (
                                <tr key={cert.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                    <td className="px-5 py-3.5 whitespace-nowrap">
                                        <Link
                                            href={`/certificates/${cert.certificate_code}`}
                                            className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                                            dir="ltr"
                                        >
                                            {cert.certificate_code}
                                        </Link>
                                    </td>
                                    <td className="px-5 py-3.5">
                                        <div className="font-semibold text-slate-900 dark:text-white">
                                            {cert.recipient_name}
                                        </div>
                                        {cert.user?.email && (
                                            <div className="text-xs text-slate-500 dark:text-slate-400" dir="ltr">
                                                {cert.user.email}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-5 py-3.5">
                                        <div className="font-medium text-slate-800 dark:text-slate-200 max-w-xs truncate">
                                            {cert.exam_title}
                                        </div>
                                        {cert.topic?.name && (
                                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                                <span
                                                    className="h-1.5 w-1.5 rounded-full"
                                                    style={{ backgroundColor: cert.topic.color }}
                                                />
                                                {cert.topic.name}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap" dir="ltr">
                                        {cert.final_score}% · θ={cert.theta >= 0 ? `+${cert.theta}` : cert.theta}
                                    </td>
                                    <td className="px-5 py-3.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                        {cert.issued_at
                                            ? new Date(cert.issued_at).toLocaleDateString(
                                                  locale === 'ar' ? 'ar-EG' : 'en-US'
                                              )
                                            : '—'}
                                    </td>
                                    <td className="px-5 py-3.5 whitespace-nowrap">
                                        {cert.is_valid ? (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                                <ShieldCheck className="h-3.5 w-3.5" />
                                                {t('cert.status_valid')}
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                                                <ShieldAlert className="h-3.5 w-3.5" />
                                                {t('cert.status_revoked')}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-5 py-3.5 text-end whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1.5">
                                            <Link
                                                href={`/certificates/${cert.certificate_code}`}
                                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                            >
                                                <ExternalLink className="h-3 w-3" />
                                                {t('cert.view_btn')}
                                            </Link>

                                            {cert.is_valid ? (
                                                <button
                                                    type="button"
                                                    disabled={busyId === cert.id}
                                                    onClick={() => openRevokeModal(cert)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50 cursor-pointer"
                                                >
                                                    <ShieldAlert className="h-3 w-3" />
                                                    {t('admin.certs_revoke_btn')}
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={busyId === cert.id}
                                                    onClick={() => restoreCertificate(cert)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 disabled:opacity-50 cursor-pointer"
                                                >
                                                    <RotateCcw className="h-3 w-3" />
                                                    {t('admin.certs_restore_btn')}
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
