import { Link, router, usePoll } from '@inertiajs/react';
import {
    BookOpen,
    CheckCircle2,
    Clock,
    ExternalLink,
    Flag,
    Play,
    Radio,
    RefreshCw,
    RotateCcw,
    Search,
    ShieldAlert,
    StopCircle,
    Unlock,
    Wifi,
    WifiOff,
    XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';

function formatRemaining(seconds) {
    if (seconds === null || seconds === undefined) return '—';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export default function ModerationProctoringTab({
    questionReports = [],
    liveSessions = [],
    recentViolations = [],
    sharedBankQueue = [],
}) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();
    const [subTab, setSubTab] = useState('reports');
    const [reportStatusFilter, setReportStatusFilter] = useState('all');
    const [sharedStatusFilter, setSharedStatusFilter] = useState('pending');
    const [sharedReasons, setSharedReasons] = useState({});
    const [resolutionNotes, setResolutionNotes] = useState({});
    const [busyId, setBusyId] = useState(null);
    const [expandedViolations, setExpandedViolations] = useState({});
    const [violSearch, setViolSearch] = useState('');
    const [violTypeFilter, setViolTypeFilter] = useState('all');

    usePoll(8000, { only: ['liveSessions', 'recentViolations', 'questionReports', 'sharedBankQueue', 'kpis'] });

    const refresh = () => {
        router.reload({ only: ['liveSessions', 'recentViolations', 'questionReports', 'sharedBankQueue', 'kpis'] });
    };

    const filteredSharedBank = useMemo(() => {
        if (sharedStatusFilter === 'all') return sharedBankQueue;
        return sharedBankQueue.filter((q) => q.shared_status === sharedStatusFilter);
    }, [sharedBankQueue, sharedStatusFilter]);

    const pendingSharedCount = useMemo(
        () => sharedBankQueue.filter((q) => q.shared_status === 'pending').length,
        [sharedBankQueue]
    );

    const approveShared = (questionId) => {
        setBusyId(`shared-${questionId}`);
        router.patch(`/admin/shared-bank/${questionId}/approve`, {}, {
            preserveScroll: true,
            onFinish: () => setBusyId(null),
        });
    };

    const rejectShared = (questionId) => {
        setBusyId(`shared-${questionId}`);
        router.patch(
            `/admin/shared-bank/${questionId}/reject`,
            { reason: sharedReasons[questionId] ?? '' },
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            }
        );
    };

    const filteredReports = useMemo(() => {
        if (reportStatusFilter === 'all') return questionReports;
        return questionReports.filter((r) => r.status === reportStatusFilter);
    }, [questionReports, reportStatusFilter]);

    const filteredViolations = useMemo(() => {
        const q = violSearch.trim().toLowerCase();
        return recentViolations.filter((v) => {
            const matchesType = violTypeFilter === 'all' || v.type === violTypeFilter;
            const matchesQuery =
                !q ||
                String(v.attempt?.candidate?.name || '').toLowerCase().includes(q) ||
                String(v.attempt?.candidate?.email || '').toLowerCase().includes(q) ||
                String(v.attempt?.exam?.title || '').toLowerCase().includes(q) ||
                String(v.details || '').toLowerCase().includes(q);
            return matchesType && matchesQuery;
        });
    }, [recentViolations, violSearch, violTypeFilter]);

    const updateReportStatus = (reportId, status) => {
        setBusyId(`report-${reportId}`);
        router.patch(
            `/admin/reports/${reportId}`,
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

    const extendSession = (attemptId, minutes = 15) => {
        setBusyId(`session-${attemptId}`);
        router.post(
            `/admin/attempts/${attemptId}/extend`,
            { minutes },
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            }
        );
    };

    const unlockSession = (attemptId) => {
        setBusyId(`session-${attemptId}`);
        router.post(
            `/admin/attempts/${attemptId}/unlock-session`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            }
        );
    };

    const terminateSession = async (session) => {
        const ok = await confirm({
            title: t('confirm.action_title'),
            message: t('live.terminate_confirm', { name: session.candidate?.name ?? 'student' }),
            tone: 'danger',
        });
        if (!ok) {
            return;
        }
        setBusyId(`session-${session.id}`);
        router.post(
            `/admin/attempts/${session.id}/terminate`,
            {},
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

    const openReportsCount = useMemo(
        () => questionReports.filter((r) => r.status === 'open').length,
        [questionReports]
    );

    return (
        <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                        <ShieldAlert className="h-5 w-5" />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t('admin.mod_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t('admin.mod_sub')}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-800/50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        {t('live.auto_poll')}
                    </span>
                    <button
                        type="button"
                        onClick={refresh}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <RefreshCw className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        {t('live.refresh')}
                    </button>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                {[
                    { id: 'reports', icon: Flag, count: openReportsCount || questionReports.length, label: t('admin.mod_tab_reports', { count: questionReports.length }) },
                    { id: 'shared_bank', icon: BookOpen, label: t('admin.mod_tab_shared', { count: pendingSharedCount }) },
                    { id: 'live', icon: Radio, label: t('admin.mod_tab_live', { count: liveSessions.length }) },
                    { id: 'violations', icon: ShieldAlert, label: t('admin.mod_tab_violations', { count: recentViolations.length }) },
                ].map((tab) => {
                    const Icon = tab.icon;
                    const active = subTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setSubTab(tab.id)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                active
                                    ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-sm'
                                    : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{tab.label}</span>
                        </button>
                    );
                })}
            </div>

            {/* SUB-TAB: PLATFORM QUESTION REPORTS */}
            {subTab === 'reports' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {['all', 'open', 'resolved', 'dismissed'].map((st) => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setReportStatusFilter(st)}
                                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                    reportStatusFilter === st
                                        ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                            >
                                {t(`reports.filter_${st}`)}
                            </button>
                        ))}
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
                                        <div className="space-y-1.5 min-w-0 flex-1">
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
                                                {rep.exam?.creator?.name && (
                                                    <span className="text-[11px] text-slate-400">
                                                        · {t('admin.mod_author', { name: rep.exam.creator.name })}
                                                    </span>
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
                                                disabled={busyId === `report-${rep.id}`}
                                                onClick={() => updateReportStatus(rep.id, 'resolved')}
                                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                            >
                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                {t('reports.mark_resolved')}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busyId === `report-${rep.id}`}
                                                onClick={() => updateReportStatus(rep.id, 'dismissed')}
                                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                                            >
                                                <XCircle className="h-3.5 w-3.5" />
                                                {t('reports.dismiss')}
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                                            <div>
                                                {rep.resolution_note && (
                                                    <span>
                                                        <strong className="text-slate-700 dark:text-slate-200">
                                                            {t('reports.resolution_label')}:
                                                        </strong>{' '}
                                                        {rep.resolution_note}
                                                    </span>
                                                )}
                                                {rep.resolver?.name && (
                                                    <span className="ms-2 text-[11px] text-slate-400">
                                                        ({t('admin.mod_resolved_by', { name: rep.resolver.name })})
                                                    </span>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                disabled={busyId === `report-${rep.id}`}
                                                onClick={() => updateReportStatus(rep.id, 'open')}
                                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                            >
                                                <RotateCcw className="h-3 w-3" />
                                                {t('admin.mod_reopen')}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* SUB-TAB: PLATFORM LIVE SESSIONS */}
            {subTab === 'live' && (
                <div>
                    {liveSessions.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                            {t('live.empty')}
                        </div>
                    ) : (
                        <div className="grid md:grid-cols-2 gap-4">
                            {liveSessions.map((session) => {
                                const violations = session.violations_count ?? 0;
                                const recentList = session.recent_violations ?? [];
                                const showLog = Boolean(expandedViolations[session.id]);

                                return (
                                    <div
                                        key={session.id}
                                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col justify-between gap-4"
                                    >
                                        <div className="space-y-3">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    {session.candidate?.avatar_url ? (
                                                        <img
                                                            src={session.candidate.avatar_url}
                                                            alt={session.candidate.name}
                                                            className="h-10 w-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                                        />
                                                    ) : (
                                                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-bold text-sm shrink-0">
                                                            {(session.candidate?.name || 'S').charAt(0).toUpperCase()}
                                                        </div>
                                                    )}
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                                            {session.candidate?.name}
                                                        </div>
                                                        <div className="text-xs text-slate-400 truncate" dir="ltr">
                                                            {session.candidate?.email}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex flex-col items-end gap-1 shrink-0">
                                                    {session.is_expired ? (
                                                        <span className="rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 whitespace-nowrap">
                                                            {t('live.expired')}
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                                            <Play className="h-3 w-3 fill-current" />
                                                            {t('live.active_badge')}
                                                        </span>
                                                    )}
                                                    <span
                                                        className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                                                            session.is_online
                                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                                : 'text-slate-400'
                                                        }`}
                                                    >
                                                        {session.is_online ? (
                                                            <Wifi className="h-3 w-3" />
                                                        ) : (
                                                            <WifiOff className="h-3 w-3" />
                                                        )}
                                                        {session.is_online ? t('live.online') : t('live.idle')}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="min-w-0">
                                                    <Link
                                                        href={`/studio/exams/${session.exam_id}`}
                                                        className="font-semibold text-xs text-indigo-600 dark:text-indigo-400 hover:underline truncate block"
                                                    >
                                                        {session.exam?.title}
                                                    </Link>
                                                    {session.exam?.creator?.name && (
                                                        <span className="text-[10px] text-slate-400">
                                                            {t('admin.mod_author', { name: session.exam.creator.name })}
                                                        </span>
                                                    )}
                                                </div>

                                                {(violations > 0 || session.exam?.proctoring_enabled) && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setExpandedViolations((prev) => ({
                                                                ...prev,
                                                                [session.id]: !prev[session.id],
                                                            }))
                                                        }
                                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                                                            violations > 0
                                                                ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                                        }`}
                                                    >
                                                        <ShieldAlert className="h-3 w-3" />
                                                        {t('proctor.violations_count', { count: violations })}
                                                        {session.exam?.max_violations
                                                            ? `/${session.exam.max_violations}`
                                                            : ''}
                                                    </button>
                                                )}
                                            </div>

                                            {showLog && recentList.length > 0 && (
                                                <div className="rounded-xl border border-rose-200/70 dark:border-rose-800/50 bg-rose-50/50 dark:bg-rose-950/30 p-2.5 space-y-1.5 text-[11px]">
                                                    {recentList.map((v) => (
                                                        <div
                                                            key={v.id}
                                                            className="flex items-center justify-between gap-2 text-rose-900 dark:text-rose-200"
                                                        >
                                                            <span className="font-semibold">
                                                                {t(`proctor.type_${v.type}`)}
                                                            </span>
                                                            <span className="font-mono text-[10px] opacity-80" dir="ltr">
                                                                {v.occurred_at
                                                                    ? new Date(v.occurred_at).toLocaleTimeString(
                                                                          locale === 'ar' ? 'ar-EG' : 'en-US'
                                                                      )
                                                                    : ''}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 text-center border border-slate-100 dark:border-slate-800">
                                                <div>
                                                    <div className="text-[10px] font-semibold uppercase text-slate-400">
                                                        {t('dash.col_items')}
                                                    </div>
                                                    <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5" dir="ltr">
                                                        {session.questions_answered}/{session.exam?.max_questions ?? '—'}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-[10px] font-semibold uppercase text-slate-400">
                                                        {t('dash.col_theta')}
                                                    </div>
                                                    <div className="text-xs font-mono font-bold text-slate-900 dark:text-white mt-0.5" dir="ltr">
                                                        {session.current_theta} ± {session.current_se}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-[10px] font-semibold uppercase text-slate-400">
                                                        {t('live.time_left')}
                                                    </div>
                                                    <div className="text-xs font-mono font-bold text-slate-900 dark:text-white mt-0.5" dir="ltr">
                                                        {formatRemaining(session.remaining_seconds)}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                            {session.has_session_lock && (
                                                <button
                                                    type="button"
                                                    disabled={busyId === `session-${session.id}`}
                                                    onClick={() => unlockSession(session.id)}
                                                    className="inline-flex items-center gap-1 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 disabled:opacity-50 cursor-pointer"
                                                >
                                                    <Unlock className="h-3.5 w-3.5" />
                                                    {t('live.unlock_device')}
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                disabled={busyId === `session-${session.id}`}
                                                onClick={() => extendSession(session.id, 15)}
                                                className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 disabled:opacity-50 cursor-pointer"
                                            >
                                                <Clock className="h-3.5 w-3.5" />
                                                {t('live.extend_15')}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busyId === `session-${session.id}`}
                                                onClick={() => terminateSession(session)}
                                                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50 cursor-pointer"
                                            >
                                                <StopCircle className="h-3.5 w-3.5" />
                                                {t('live.terminate_btn')}
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* SUB-TAB: VIOLATIONS AUDIT FEED */}
            {subTab === 'violations' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative flex-1 min-w-[220px] max-w-sm">
                            <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                            <input
                                type="text"
                                value={violSearch}
                                onChange={(e) => setViolSearch(e.target.value)}
                                placeholder={t('admin.mod_viol_search')}
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 ps-9 pe-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                            />
                        </div>
                        <select
                            value={violTypeFilter}
                            onChange={(e) => setViolTypeFilter(e.target.value)}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                            <option value="all">{t('admin.mod_viol_all_types')}</option>
                            {['tab_switch', 'window_blur', 'fullscreen_exit', 'copy_paste', 'context_menu', 'devtools_shortcut'].map((type) => (
                                <option key={type} value={type}>
                                    {t(`proctor.type_${type}`)}
                                </option>
                            ))}
                        </select>
                    </div>

                    {filteredViolations.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                            {t('admin.mod_viol_empty')}
                        </div>
                    ) : (
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-sm">
                            <table className="w-full text-xs">
                                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    <tr>
                                        <th className="text-start px-5 py-3">{t('admin.mod_viol_col_time')}</th>
                                        <th className="text-start px-4 py-3">{t('admin.mod_viol_col_candidate')}</th>
                                        <th className="text-start px-4 py-3">{t('admin.mod_viol_col_exam')}</th>
                                        <th className="text-start px-4 py-3">{t('admin.mod_viol_col_type')}</th>
                                        <th className="text-start px-4 py-3">{t('admin.mod_viol_col_status')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {filteredViolations.map((v) => (
                                        <tr key={v.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                            <td className="px-5 py-3 text-slate-500 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap" dir="ltr">
                                                {v.occurred_at
                                                    ? new Date(v.occurred_at).toLocaleString(
                                                          locale === 'ar' ? 'ar-EG' : 'en-US'
                                                      )
                                                    : '—'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-semibold text-slate-900 dark:text-white">
                                                    {v.attempt?.candidate?.name ?? '—'}
                                                </div>
                                                <div className="text-[11px] text-slate-400" dir="ltr">
                                                    {v.attempt?.candidate?.email}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200 max-w-xs truncate">
                                                {v.attempt?.exam?.title ?? '—'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                                                    <ShieldAlert className="h-3 w-3" />
                                                    {t(`proctor.type_${v.type}`)}
                                                </span>
                                                {v.details && (
                                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-xs truncate">
                                                        {v.details}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                {v.attempt?.status === 'in_progress' ? (
                                                    <span className="inline-flex items-center rounded-full bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                                        {t('status.in_progress')} ({v.attempt.violations_count})
                                                    </span>
                                                ) : (
                                                    <Link
                                                        href={`/attempts/${v.attempt_id}/results`}
                                                        className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                                    >
                                                        {v.attempt?.termination_reason
                                                            ? t(`term.${v.attempt.termination_reason}`)
                                                            : t(`status.${v.attempt?.status ?? 'completed'}`)}
                                                    </Link>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* SUB-TAB: VERIFIED SHARED QUESTION BANK MODERATION */}
            {subTab === 'shared_bank' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {['pending', 'approved', 'rejected', 'all'].map((st) => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setSharedStatusFilter(st)}
                                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                    sharedStatusFilter === st
                                        ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                            >
                                {t(`admin.shared_filter_${st}`)}
                            </button>
                        ))}
                    </div>

                    {filteredSharedBank.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                            {t('admin.shared_empty')}
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredSharedBank.map((q) => (
                                <div
                                    key={q.id}
                                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                                <span className="font-mono text-slate-400" dir="ltr">
                                                    #{q.id}
                                                </span>
                                                <span className="rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 uppercase">
                                                    {q.question_type}
                                                </span>
                                                {q.topic?.name && (
                                                    <span className="rounded-full border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                                        {q.topic.name}
                                                    </span>
                                                )}
                                                <span
                                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                                        q.shared_status === 'approved'
                                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                            : q.shared_status === 'rejected'
                                                              ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                                              : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                    }`}
                                                >
                                                    {t(`admin.shared_status_${q.shared_status}`)}
                                                </span>
                                            </div>
                                            <div className="text-sm font-semibold text-slate-900 dark:text-white">
                                                {q.stem}
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                {q.author_name ?? 'Instructor'}
                                                {q.exam_title ? ` · ${q.exam_title}` : ''}
                                                {' · '}
                                                <span className="font-mono" dir="ltr">
                                                    b={q.difficulty}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {q.shared_rejection_reason && (
                                        <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                                            {q.shared_rejection_reason}
                                        </div>
                                    )}

                                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                        <input
                                            type="text"
                                            value={sharedReasons[q.id] ?? ''}
                                            onChange={(e) =>
                                                setSharedReasons((prev) => ({ ...prev, [q.id]: e.target.value }))
                                            }
                                            placeholder={t('admin.shared_reason_ph')}
                                            className="flex-1 min-w-[200px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                                        />
                                        <button
                                            type="button"
                                            disabled={busyId === `shared-${q.id}`}
                                            onClick={() => rejectShared(q.id)}
                                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800/60 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                                        >
                                            <XCircle className="h-3.5 w-3.5" />
                                            <span>{t('admin.shared_reject')}</span>
                                        </button>
                                        <button
                                            type="button"
                                            disabled={busyId === `shared-${q.id}`}
                                            onClick={() => approveShared(q.id)}
                                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                        >
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            <span>{t('admin.shared_approve')}</span>
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
