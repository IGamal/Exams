import { Link } from '@inertiajs/react';
import {
    Activity,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    CheckCircle2,
    Download,
    MessageSquare,
    Printer,
    Search,
    XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import PrintReportShell, {
    PrintKpiGrid,
    PrintSectionHeading,
    PrintStatusBadge,
} from '../PrintReportShell';
import { usePreferences } from '../../Contexts/PreferencesContext';
import GroupComparisonCard from './GroupComparisonCard';
import ThetaDistributionChart from './ThetaDistributionChart';

const STATUS_RANK = {
    in_progress: 0,
    failed: 1,
    passed: 2,
};

function getAttemptStatusRank(attempt) {
    if (attempt.status === 'in_progress') {
        return STATUS_RANK.in_progress;
    }
    return attempt.passed ? STATUS_RANK.passed : STATUS_RANK.failed;
}

export default function ResultsAnalyticsTab({
    exams = [],
    attempts = [],
    thetaDistribution = [],
    teacherStats = {},
    groupComparison = [],
}) {
    const { t } = usePreferences();

    const [searchQuery, setSearchQuery] = useState('');
    const [examFilter, setExamFilter] = useState('all');
    const [outcomeFilter, setOutcomeFilter] = useState('all');
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'desc' });

    const toggleSort = (key, defaultDirection = 'asc') => {
        setSortConfig((prev) => {
            if (prev.key !== key) {
                return { key, direction: defaultDirection };
            }
            if (prev.direction === defaultDirection) {
                return { key, direction: defaultDirection === 'asc' ? 'desc' : 'asc' };
            }
            return { key: null, direction: 'desc' };
        });
    };

    const filteredAttempts = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const filtered = attempts.filter((a) => {
            const matchesExam = examFilter === 'all' || String(a.exam_id) === examFilter;
            const matchesOutcome =
                outcomeFilter === 'all' ||
                (outcomeFilter === 'passed' && a.status !== 'in_progress' && a.passed) ||
                (outcomeFilter === 'failed' && a.status !== 'in_progress' && !a.passed) ||
                (outcomeFilter === 'in_progress' && a.status === 'in_progress');
            const matchesSearch =
                !q ||
                (a.candidate?.name ?? '').toLowerCase().includes(q) ||
                (a.candidate?.email ?? '').toLowerCase().includes(q) ||
                (a.exam?.title ?? '').toLowerCase().includes(q);
            return matchesExam && matchesOutcome && matchesSearch;
        });

        if (!sortConfig.key) {
            return filtered;
        }

        const dir = sortConfig.direction === 'asc' ? 1 : -1;

        return [...filtered].sort((a, b) => {
            switch (sortConfig.key) {
                case 'candidate':
                    return dir * (a.candidate?.name ?? '').localeCompare(b.candidate?.name ?? '');
                case 'exam':
                    return dir * (a.exam?.title ?? '').localeCompare(b.exam?.title ?? '');
                case 'status':
                    return dir * (getAttemptStatusRank(a) - getAttemptStatusRank(b));
                case 'score': {
                    if (a.final_score === null && b.final_score === null) return 0;
                    if (a.final_score === null) return 1;
                    if (b.final_score === null) return -1;
                    return dir * (Number(a.final_score) - Number(b.final_score));
                }
                case 'theta':
                    return dir * (Number(a.current_theta ?? 0) - Number(b.current_theta ?? 0));
                case 'items': {
                    const countDiff = Number(a.questions_answered ?? 0) - Number(b.questions_answered ?? 0);
                    if (countDiff !== 0) return dir * countDiff;
                    return dir * (Number(a.correct_count ?? 0) - Number(b.correct_count ?? 0));
                }
                default:
                    return 0;
            }
        });
    }, [attempts, searchQuery, examFilter, outcomeFilter, sortConfig]);

    const renderSortHeader = (
        sortKey,
        label,
        defaultDirection = 'asc',
        extraClass = '',
        alignClass = 'text-start'
    ) => {
        const isActive = sortConfig.key === sortKey;
        const SortIcon = !isActive ? ArrowUpDown : sortConfig.direction === 'asc' ? ArrowUp : ArrowDown;

        return (
            <th
                className={`${alignClass} py-3 whitespace-nowrap ${extraClass}`}
                aria-sort={
                    isActive ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'
                }
            >
                <button
                    type="button"
                    onClick={() => toggleSort(sortKey, defaultDirection)}
                    className={`inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                        isActive
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                >
                    <span>{label}</span>
                    <SortIcon className="h-3.5 w-3.5 shrink-0" />
                </button>
            </th>
        );
    };

    const exportHref =
        examFilter !== 'all' ? `/studio/attempts/export?exam_id=${examFilter}` : '/studio/attempts/export';

    const selectedExamObj = examFilter !== 'all' ? exams.find((e) => String(e.id) === examFilter) : null;
    const totalDistCount = thetaDistribution.reduce((sum, b) => sum + Number(b.count ?? 0), 0);

    return (
        <div>
            <div className="space-y-6 print:hidden">
            {/* Cohort KPI Row */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
                    <div className="text-[11px] sm:text-xs font-semibold text-slate-400 uppercase tracking-wider leading-snug">
                        {t('teacher.stat_attempts')}
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-2" dir="ltr">
                        {teacherStats.total_attempts ?? 0}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {t('teacher.in_progress_count', { count: teacherStats.in_progress_attempts ?? 0 })}
                    </p>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
                    <div className="text-[11px] sm:text-xs font-semibold text-slate-400 uppercase tracking-wider leading-snug">
                        {t('teacher.stat_pass_rate')}
                    </div>
                    <div
                        className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-2"
                        dir="ltr"
                    >
                        {teacherStats.avg_pass_rate !== null && teacherStats.avg_pass_rate !== undefined
                            ? `${teacherStats.avg_pass_rate}%`
                            : '—'}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {t('teacher.across_published')}
                    </p>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
                    <div className="text-[11px] sm:text-xs font-semibold text-slate-400 uppercase tracking-wider leading-snug">
                        {t('teacher.avg_scaled_score')}
                    </div>
                    <div
                        className="text-2xl sm:text-3xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-2 whitespace-nowrap"
                        dir="ltr"
                    >
                        {teacherStats.avg_score !== null && teacherStats.avg_score !== undefined ? (
                            <>
                                {teacherStats.avg_score}
                                <span className="text-sm sm:text-base font-bold text-slate-400 ms-0.5">/100</span>
                            </>
                        ) : (
                            '—'
                        )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {t('teacher.cohort_mean_score')}
                    </p>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
                    <div className="text-[11px] sm:text-xs font-semibold text-slate-400 uppercase tracking-wider leading-snug">
                        {t('teacher.cohort_avg_theta')}
                    </div>
                    <div
                        className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 dark:text-white mt-2"
                        dir="ltr"
                    >
                        {teacherStats.avg_theta !== null && teacherStats.avg_theta !== undefined
                            ? teacherStats.avg_theta >= 0
                                ? `+${teacherStats.avg_theta}`
                                : teacherStats.avg_theta
                            : '—'}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {t('teacher.bayesian_eap')}
                    </p>
                </div>
            </div>

            {/* Cohort Ability Histogram */}
            <ThetaDistributionChart distribution={thetaDistribution} />

            {/* Group Comparison */}
            <GroupComparisonCard groups={groupComparison} />

            {/* Filters Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="relative sm:col-span-12 lg:col-span-5">
                    <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={t('teacher.results_search')}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 ps-9 pe-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                </div>

                <select
                    value={examFilter}
                    onChange={(e) => setExamFilter(e.target.value)}
                    className="sm:col-span-7 lg:col-span-4 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                    <option value="all">{t('teacher.filter_all_exams')}</option>
                    {exams.map((ex) => (
                        <option key={ex.id} value={String(ex.id)}>
                            {ex.title}
                        </option>
                    ))}
                </select>

                <select
                    value={outcomeFilter}
                    onChange={(e) => setOutcomeFilter(e.target.value)}
                    className="sm:col-span-5 lg:col-span-3 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                    <option value="all">{t('teacher.filter_all')}</option>
                    <option value="passed">{t('dash.passed_badge')}</option>
                    <option value="failed">{t('dash.failed_badge')}</option>
                    <option value="in_progress">{t('status.in_progress')}</option>
                </select>
            </div>

            {/* Attempts Transcript Card (Mobile Cards + Zero-Scroll Desktop Table) */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {t('teacher.results_table_title')}
                        </h3>
                        <span className="rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2 py-0.5 text-[11px] font-bold font-mono text-indigo-700 dark:text-indigo-300">
                            {filteredAttempts.length}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <a
                            href={exportHref}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                            <Download className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span>{t('teacher.export_csv')}</span>
                        </a>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                            <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span>{t('report.print_pdf')}</span>
                        </button>
                    </div>
                </div>

                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAttempts.length === 0 ? (
                        <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                            {t('teacher.results_empty')}
                        </div>
                    ) : (
                        filteredAttempts.map((a) => (
                            <div key={a.id} className="p-4 space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        {a.candidate?.id ? (
                                            <Link
                                                href={`/teacher/students/${a.candidate.id}`}
                                                className="font-semibold text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline truncate block"
                                            >
                                                {a.candidate.name}
                                            </Link>
                                        ) : (
                                            <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                                                {a.candidate?.name}
                                            </div>
                                        )}
                                        <div className="text-[11px] text-slate-400 truncate" dir="ltr">
                                            {a.candidate?.email}
                                        </div>
                                    </div>

                                    {a.status === 'in_progress' ? (
                                        <span className="inline-flex items-center whitespace-nowrap rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                                            {t('status.in_progress')}
                                        </span>
                                    ) : a.passed ? (
                                        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                                            <span>{t('dash.passed_badge')}</span>
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-rose-200/80 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 shrink-0">
                                            <XCircle className="h-3 w-3 shrink-0" />
                                            <span>{t('dash.failed_badge')}</span>
                                        </span>
                                    )}
                                </div>

                                <div className="text-xs">
                                    <Link
                                        href={`/studio/exams/${a.exam?.id}`}
                                        className="font-medium text-slate-700 dark:text-slate-200 hover:underline line-clamp-1"
                                    >
                                        {a.exam?.title}
                                    </Link>
                                </div>

                                <div className="flex items-center justify-between gap-2 text-xs pt-1">
                                    <div className="flex items-center gap-3 font-mono" dir="ltr">
                                        <span className="font-bold text-slate-900 dark:text-white">
                                            {a.final_score !== null ? `${a.final_score}/100` : '—'}
                                        </span>
                                        <span className="text-slate-500 dark:text-slate-400">
                                            θ {a.current_theta}
                                        </span>
                                        <span className="text-slate-500 dark:text-slate-400">
                                            {a.correct_count}/{a.questions_answered}
                                        </span>
                                    </div>
                                    {a.status !== 'in_progress' && (
                                        <Link
                                            href={`/attempts/${a.id}/results`}
                                            className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                        >
                                            <Activity className="h-3.5 w-3.5" />
                                            {t('dash.report_short')}
                                        </Link>
                                    )}
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Compact Zero-Overflow Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <tr>
                                {renderSortHeader('candidate', t('detail.candidate'), 'asc', 'px-4')}
                                {renderSortHeader('exam', t('dash.col_exam'), 'asc', 'px-2.5')}
                                {renderSortHeader('status', t('dash.col_status'), 'desc', 'px-2.5')}
                                {renderSortHeader('score', t('dash.col_score_short'), 'desc', 'px-2.5')}
                                {renderSortHeader('theta', t('dash.col_theta'), 'desc', 'px-2.5')}
                                {renderSortHeader('items', t('dash.col_items'), 'desc', 'px-2', 'text-center')}
                                <th className="text-center px-4 py-3 whitespace-nowrap">{t('dash.report_short')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredAttempts.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="px-6 py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                                    >
                                        {t('teacher.results_empty')}
                                    </td>
                                </tr>
                            ) : (
                                filteredAttempts.map((a) => (
                                    <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                        <td className="px-4 py-3 max-w-[155px]">
                                            {a.candidate?.id ? (
                                                <Link
                                                    href={`/teacher/students/${a.candidate.id}`}
                                                    title={a.candidate.name}
                                                    className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline truncate block"
                                                >
                                                    {a.candidate.name}
                                                </Link>
                                            ) : (
                                                <div className="font-semibold text-slate-900 dark:text-white truncate">
                                                    {a.candidate?.name}
                                                </div>
                                            )}
                                            <div
                                                title={a.candidate?.email}
                                                className="text-[11px] text-slate-400 truncate"
                                                dir="ltr"
                                            >
                                                {a.candidate?.email}
                                            </div>
                                        </td>
                                        <td className="px-2.5 py-3 max-w-[165px]">
                                            {a.exam?.id ? (
                                                <Link
                                                    href={`/studio/exams/${a.exam.id}`}
                                                    title={a.exam.title}
                                                    className="font-semibold text-slate-800 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline block truncate"
                                                >
                                                    {a.exam.title}
                                                </Link>
                                            ) : (
                                                <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                                    {a.exam?.title}
                                                </div>
                                            )}
                                            {a.exam?.topic && (
                                                <span
                                                    className="inline-flex items-center gap-1 mt-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold max-w-[150px] border"
                                                    style={{
                                                        backgroundColor: `${a.exam.topic.color}14`,
                                                        borderColor: `${a.exam.topic.color}30`,
                                                        color: a.exam.topic.color,
                                                    }}
                                                    title={a.exam.topic.name}
                                                >
                                                    <span
                                                        className="h-1.5 w-1.5 rounded-full shrink-0"
                                                        style={{ backgroundColor: a.exam.topic.color }}
                                                    />
                                                    <span className="truncate">{a.exam.topic.name}</span>
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-2.5 py-3 whitespace-nowrap">
                                            {a.status === 'in_progress' ? (
                                                <span className="inline-flex items-center whitespace-nowrap rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                                    {t('status.in_progress')}
                                                </span>
                                            ) : a.passed ? (
                                                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                                                    <span>{t('dash.passed_badge')}</span>
                                                </span>
                                            ) : (
                                                <span
                                                    title={t('results.failed')}
                                                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-rose-200/80 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
                                                >
                                                    <XCircle className="h-3 w-3 shrink-0" />
                                                    <span>{t('dash.failed_badge')}</span>
                                                </span>
                                            )}
                                        </td>
                                        <td
                                            className="px-2.5 py-3 font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap"
                                            dir="ltr"
                                        >
                                            {a.final_score !== null ? `${a.final_score}/100` : '—'}
                                        </td>
                                        <td className="px-2.5 py-3 whitespace-nowrap">
                                            <div className="font-mono text-[11px] text-slate-700 dark:text-slate-200" dir="ltr">
                                                {a.current_theta} <span className="text-slate-400">±{a.current_se}</span>
                                            </div>
                                            <div className="text-[10px] text-slate-400">
                                                {t(`band.${a.proficiency_band}`)}
                                            </div>
                                        </td>
                                        <td
                                            className="px-2 py-3 text-center text-slate-600 dark:text-slate-300 font-mono whitespace-nowrap"
                                            dir="ltr"
                                        >
                                            {a.correct_count}/{a.questions_answered}
                                        </td>
                                        <td className="px-4 py-3 text-center whitespace-nowrap">
                                            {a.status !== 'in_progress' && (
                                                <div className="inline-flex items-center justify-center gap-1.5">
                                                    {a.instructor_feedback && (
                                                        <span
                                                            title={a.instructor_feedback}
                                                            className="inline-flex items-center rounded-md bg-emerald-50 dark:bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                                                        >
                                                            <MessageSquare className="h-3 w-3" />
                                                        </span>
                                                    )}
                                                    <Link
                                                        href={`/attempts/${a.id}/results`}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200/70 dark:border-indigo-700/60 bg-indigo-50/70 dark:bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 whitespace-nowrap"
                                                    >
                                                        <Activity className="h-3 w-3 shrink-0" />
                                                        <span>{t('dash.report_short')}</span>
                                                    </Link>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
            </div>

            <PrintReportShell
                reportType={t('report.type_cohort')}
                title={t('teacher.nav_results')}
                subtitle={t('teacher.sub_results')}
                meta={[
                    {
                        label: t('dash.col_exam'),
                        value: selectedExamObj ? selectedExamObj.title : t('teacher.filter_all_exams'),
                    },
                    {
                        label: t('dash.col_status'),
                        value:
                            outcomeFilter === 'passed'
                                ? t('dash.passed_badge')
                                : outcomeFilter === 'failed'
                                  ? t('results.failed')
                                  : outcomeFilter === 'in_progress'
                                    ? t('status.in_progress')
                                    : t('teacher.filter_all'),
                    },
                    {
                        label: t('report.rows_shown'),
                        value: filteredAttempts.length,
                        ltr: true,
                    },
                ]}
            >
                <PrintKpiGrid
                    items={[
                        {
                            label: t('teacher.stat_attempts'),
                            value: teacherStats.total_attempts ?? 0,
                            ltr: true,
                            sub: t('teacher.in_progress_count', { count: teacherStats.in_progress_attempts ?? 0 }),
                        },
                        {
                            label: t('teacher.stat_pass_rate'),
                            value:
                                teacherStats.avg_pass_rate !== null && teacherStats.avg_pass_rate !== undefined
                                    ? `${teacherStats.avg_pass_rate}%`
                                    : '—',
                            toneClass: 'text-emerald-700',
                            ltr: true,
                        },
                        {
                            label: t('teacher.avg_scaled_score'),
                            value:
                                teacherStats.avg_score !== null && teacherStats.avg_score !== undefined
                                    ? `${teacherStats.avg_score}/100`
                                    : '—',
                            toneClass: 'text-indigo-700',
                            ltr: true,
                        },
                        {
                            label: t('teacher.cohort_avg_theta'),
                            value:
                                teacherStats.avg_theta !== null && teacherStats.avg_theta !== undefined
                                    ? teacherStats.avg_theta >= 0
                                        ? `+${teacherStats.avg_theta}`
                                        : teacherStats.avg_theta
                                    : '—',
                            ltr: true,
                        },
                    ]}
                />

                {groupComparison.length > 0 && (
                    <section className="print-avoid-break">
                        <PrintSectionHeading title={t('comparison.title')} />
                        <table className="w-full border-collapse border border-slate-300 text-[11px]">
                            <thead className="bg-slate-100 text-slate-700 font-bold">
                                <tr>
                                    <th className="border border-slate-300 px-3 py-1.5 text-start">{t('comparison.col_group')}</th>
                                    <th className="border border-slate-300 px-3 py-1.5 text-start">{t('comparison.col_students')}</th>
                                    <th className="border border-slate-300 px-3 py-1.5 text-start">{t('comparison.col_attempts')}</th>
                                    <th className="border border-slate-300 px-3 py-1.5 text-start">{t('teacher.pass_rate')}</th>
                                    <th className="border border-slate-300 px-3 py-1.5 text-start">{t('teacher.avg_score')}</th>
                                    <th className="border border-slate-300 px-3 py-1.5 text-start">{t('teacher.avg_theta')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {groupComparison.map((grp) => (
                                    <tr key={grp.id}>
                                        <td className="border border-slate-300 px-3 py-1.5 font-semibold">
                                            {grp.name} {grp.code ? `(${grp.code})` : ''}
                                        </td>
                                        <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                            {grp.students_count}
                                        </td>
                                        <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                            {grp.attempts_count}
                                        </td>
                                        <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold text-emerald-700" dir="ltr">
                                            {grp.pass_rate !== null && grp.pass_rate !== undefined ? `${grp.pass_rate}%` : '—'}
                                        </td>
                                        <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold" dir="ltr">
                                            {grp.avg_score !== null && grp.avg_score !== undefined ? `${grp.avg_score}/100` : '—'}
                                        </td>
                                        <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                            {grp.avg_theta !== null && grp.avg_theta !== undefined
                                                ? grp.avg_theta >= 0
                                                    ? `+${grp.avg_theta}`
                                                    : grp.avg_theta
                                                : '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                )}

                {thetaDistribution.length > 0 && (
                    <section className="print-avoid-break">
                        <PrintSectionHeading title={t('teacher.theta_dist_title')} />
                        <table className="w-full border-collapse border border-slate-300 text-[11px]">
                            <thead className="bg-slate-100 text-slate-700 font-bold">
                                <tr>
                                    {thetaDistribution.map((b) => (
                                        <th key={b.bucket} className="border border-slate-300 px-3 py-1.5 text-center" dir="ltr">
                                            {t(`teacher.bucket_${b.bucket}`)} ({b.range})
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    {thetaDistribution.map((b) => {
                                        const pct = totalDistCount > 0 ? Math.round((Number(b.count) / totalDistCount) * 100) : 0;
                                        return (
                                            <td key={b.bucket} className="border border-slate-300 px-3 py-2 text-center font-mono font-bold" dir="ltr">
                                                {b.count} ({pct}%)
                                            </td>
                                        );
                                    })}
                                </tr>
                            </tbody>
                        </table>
                    </section>
                )}

                <section>
                    <PrintSectionHeading
                        title={t('teacher.results_table_title')}
                        subtitle={`${filteredAttempts.length}`}
                    />
                    <table className="w-full border-collapse border border-slate-300 text-[11px]">
                        <thead className="bg-slate-100 text-slate-700 font-bold">
                            <tr>
                                <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('detail.candidate')}</th>
                                <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_exam')}</th>
                                <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_status')}</th>
                                <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_score')}</th>
                                <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_theta')}</th>
                                <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_items')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredAttempts.map((a) => (
                                <tr key={a.id}>
                                    <td className="border border-slate-300 px-2.5 py-1.5">
                                        <div className="font-semibold">{a.candidate?.name}</div>
                                        <div className="text-[10px] text-slate-500" dir="ltr">{a.candidate?.email}</div>
                                    </td>
                                    <td className="border border-slate-300 px-2.5 py-1.5">
                                        <div className="font-semibold">{a.exam?.title}</div>
                                        {a.instructor_feedback && (
                                            <div className="text-[10px] text-indigo-800 mt-0.5">
                                                {t('feedback.heading')}: {a.instructor_feedback}
                                            </div>
                                        )}
                                    </td>
                                    <td className="border border-slate-300 px-2.5 py-1.5">
                                        {a.status === 'in_progress' ? (
                                            <PrintStatusBadge tone="progress" label={t('status.in_progress')} />
                                        ) : a.passed ? (
                                            <PrintStatusBadge tone="pass" label={t('dash.passed_badge')} />
                                        ) : (
                                            <PrintStatusBadge tone="fail" label={t('results.failed')} />
                                        )}
                                    </td>
                                    <td className="border border-slate-300 px-2.5 py-1.5 font-bold" dir="ltr">
                                        {a.final_score !== null ? `${a.final_score}/100` : '—'}
                                    </td>
                                    <td className="border border-slate-300 px-2.5 py-1.5 font-mono" dir="ltr">
                                        {a.current_theta} ± {a.current_se}
                                    </td>
                                    <td className="border border-slate-300 px-2.5 py-1.5 font-mono" dir="ltr">
                                        {a.correct_count}/{a.questions_answered}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            </PrintReportShell>
        </div>
    );
}
