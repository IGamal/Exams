import { Link, router } from '@inertiajs/react';
import { CheckCircle2, ExternalLink, Flag, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function QuestionReportsTab({ reports = [] }) {
    const { t, locale } = usePreferences();
    const [statusFilter, setStatusFilter] = useState('all');
    const [resolutionNotes, setResolutionNotes] = useState({});
    const [busyId, setBusyId] = useState(null);

    const filteredReports = useMemo(() => {
        if (statusFilter === 'all') return reports;
        return reports.filter((r) => r.status === statusFilter);
    }, [reports, statusFilter]);

    const updateStatus = (reportId, status) => {
        setBusyId(reportId);
        router.patch(
            `/studio/reports/${reportId}`,
            {
                status,
                resolution_note: resolutionNotes[reportId] ?? '',
            },
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            }
        );
    };

    const statusBadgeClass = {
        open: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
        resolved: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
        dismissed: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400">
                        <Flag className="h-4 w-4" />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t('reports.heading', { count: filteredReports.length })}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{t('reports.sub')}</p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5">
                    {['all', 'open', 'resolved', 'dismissed'].map((st) => (
                        <button
                            key={st}
                            type="button"
                            onClick={() => setStatusFilter(st)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                statusFilter === st
                                    ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                    : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                        >
                            {t(`reports.filter_${st}`)}
                        </button>
                    ))}
                </div>
            </div>

            {filteredReports.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    {t('reports.empty')}
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredReports.map((rep) => (
                        <div
                            key={rep.id}
                            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4"
                        >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="space-y-1 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span
                                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                                statusBadgeClass[rep.status] || statusBadgeClass.open
                                            }`}
                                        >
                                            {t(`reports.status_${rep.status}`)}
                                        </span>
                                        <span className="rounded-md bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                                            {t(`reports.reason_${rep.reason}`)}
                                        </span>
                                        {rep.exam && (
                                            <Link
                                                href={`/studio/exams/${rep.exam_id}`}
                                                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                            >
                                                <span>{rep.exam.title}</span>
                                                <ExternalLink className="h-3 w-3" />
                                            </Link>
                                        )}
                                    </div>
                                    <p className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                                        {rep.question?.stem}
                                    </p>
                                    {rep.notes && (
                                        <p className="text-xs text-slate-600 dark:text-slate-300 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3 py-2 border border-slate-100 dark:border-slate-800">
                                            “{rep.notes}”
                                        </p>
                                    )}
                                </div>

                                <div className="text-end text-xs text-slate-500 dark:text-slate-400 shrink-0">
                                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                                        {rep.reporter?.name}
                                    </div>
                                    <div dir="ltr" className="text-[11px]">
                                        {rep.reporter?.email}
                                    </div>
                                    {rep.created_at && (
                                        <div dir="ltr" className="text-[10px] font-mono mt-0.5">
                                            {new Date(rep.created_at).toLocaleString(
                                                locale === 'ar' ? 'ar-EG' : 'en-US'
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {rep.status === 'open' ? (
                                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                                    <input
                                        type="text"
                                        value={resolutionNotes[rep.id] ?? ''}
                                        onChange={(e) =>
                                            setResolutionNotes((prev) => ({
                                                ...prev,
                                                [rep.id]: e.target.value,
                                            }))
                                        }
                                        placeholder={t('reports.resolution_placeholder')}
                                        className="flex-1 min-w-[200px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                                    />
                                    <button
                                        type="button"
                                        disabled={busyId === rep.id}
                                        onClick={() => updateStatus(rep.id, 'resolved')}
                                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                    >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        {t('reports.mark_resolved')}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busyId === rep.id}
                                        onClick={() => updateStatus(rep.id, 'dismissed')}
                                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                                    >
                                        <XCircle className="h-3.5 w-3.5" />
                                        {t('reports.dismiss')}
                                    </button>
                                </div>
                            ) : (
                                rep.resolution_note && (
                                    <div className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                                        <strong className="text-slate-700 dark:text-slate-200">
                                            {t('reports.resolution_label')}:
                                        </strong>{' '}
                                        {rep.resolution_note}
                                    </div>
                                )
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
