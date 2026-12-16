import { Link, router, usePoll } from '@inertiajs/react';
import {
    Camera,
    Clock,
    Play,
    Radio,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
    StopCircle,
    Unlock,
    Wifi,
    WifiOff,
} from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';

function formatRemaining(seconds) {
    if (seconds === null || seconds === undefined) return '—';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export default function LiveSessionsTab({ liveSessions = [] }) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();
    const [busyId, setBusyId] = useState(null);
    const [expandedViolations, setExpandedViolations] = useState({});
    const [expandedSnapshots, setExpandedSnapshots] = useState({});

    usePoll(8000, { only: ['liveSessions', 'teacherStats'] });

    const refresh = () => {
        router.reload({ only: ['liveSessions', 'teacherStats'] });
    };

    const extendSession = (attemptId, minutes = 15) => {
        setBusyId(attemptId);
        router.post(
            `/studio/attempts/${attemptId}/extend`,
            { minutes },
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            }
        );
    };

    const unlockSession = (attemptId) => {
        setBusyId(attemptId);
        router.post(
            `/studio/attempts/${attemptId}/unlock-session`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            }
        );
    };

    const terminateSession = async (attempt) => {
        const ok = await confirm({
            title: t('confirm.action_title'),
            message: t('live.terminate_confirm', { name: attempt.candidate?.name ?? 'student' }),
            tone: 'danger',
        });
        if (!ok) {
            return;
        }
        setBusyId(attempt.id);
        router.post(
            `/studio/attempts/${attempt.id}/terminate`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyId(null),
            }
        );
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        <Radio className="h-4 w-4" />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t('live.heading', { count: liveSessions.length })}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{t('live.sub')}</p>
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
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <RefreshCw className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        {t('live.refresh')}
                    </button>
                </div>
            </div>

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
                        const riskScore = session.integrity_risk_score ?? 0;
                        const mismatchCount = session.device_mismatch_count ?? 0;
                        const snapshots = session.recent_snapshots ?? [];
                        const snapshotsCount = session.snapshots_count ?? snapshots.length;
                        const showSnaps = Boolean(expandedSnapshots[session.id]);
                        const riskTone =
                            riskScore >= 70
                                ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                : riskScore >= 35
                                  ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                  : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300';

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
                                                {session.candidate?.id ? (
                                                    <Link
                                                        href={`/teacher/students/${session.candidate.id}`}
                                                        className="font-bold text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline truncate block"
                                                    >
                                                        {session.candidate.name}
                                                    </Link>
                                                ) : (
                                                    <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                                        {session.candidate?.name}
                                                    </div>
                                                )}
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
                                        <Link
                                            href={`/studio/exams/${session.exam_id}`}
                                            className="font-semibold text-xs text-indigo-600 dark:text-indigo-400 hover:underline truncate"
                                        >
                                            {session.exam?.title}
                                        </Link>

                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${riskTone}`}
                                                dir="ltr"
                                                title={t('pro.integrity_risk_score')}
                                            >
                                                <ShieldCheck className="h-3 w-3" />
                                                {t('pro.risk_short')}: {riskScore}
                                            </span>

                                            {mismatchCount > 0 && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                                    {t('pro.device_drift', { count: mismatchCount })}
                                                </span>
                                            )}

                                            {snapshotsCount > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setExpandedSnapshots((prev) => ({
                                                            ...prev,
                                                            [session.id]: !prev[session.id],
                                                        }))
                                                    }
                                                    className="inline-flex items-center gap-1 rounded-full bg-indigo-100 dark:bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer"
                                                >
                                                    <Camera className="h-3 w-3" />
                                                    {snapshotsCount}
                                                </button>
                                            )}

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
                                    </div>

                                    {showSnaps && snapshots.length > 0 && (
                                        <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-800/50 bg-indigo-50/40 dark:bg-indigo-950/20 p-2.5 space-y-2">
                                            <div className="flex items-center justify-between text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                                                <span>{t('pro.webcam_snapshots_title')}</span>
                                                {session.last_ip && (
                                                    <span className="font-mono opacity-80" dir="ltr">
                                                        IP: {session.last_ip}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="grid grid-cols-4 gap-1.5">
                                                {snapshots.map((snap) => (
                                                    <a
                                                        key={snap.id}
                                                        href={snap.image_url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="group relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-900 aspect-video block"
                                                    >
                                                        <img
                                                            src={snap.image_url}
                                                            alt={snap.capture_type}
                                                            className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                                                        />
                                                        <span className="absolute bottom-0 inset-x-0 bg-black/60 px-1 py-0.5 text-[9px] font-mono text-white truncate">
                                                            {snap.capture_type}
                                                        </span>
                                                    </a>
                                                ))}
                                            </div>
                                        </div>
                                    )}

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
                                            disabled={busyId === session.id}
                                            onClick={() => unlockSession(session.id)}
                                            className="inline-flex items-center gap-1 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 disabled:opacity-50 cursor-pointer"
                                        >
                                            <Unlock className="h-3.5 w-3.5" />
                                            {t('live.unlock_device')}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        disabled={busyId === session.id}
                                        onClick={() => extendSession(session.id, 15)}
                                        className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 disabled:opacity-50 cursor-pointer"
                                    >
                                        <Clock className="h-3.5 w-3.5" />
                                        {t('live.extend_15')}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busyId === session.id}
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
    );
}
