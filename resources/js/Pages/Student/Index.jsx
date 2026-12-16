import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    ArrowLeft,
    Award,
    BookOpen,
    BookmarkCheck,
    Bot,
    Calendar,
    Check,
    CheckCircle2,
    Clock,
    Compass,
    Copy,
    Crown,
    Dumbbell,
    Eye,
    EyeOff,
    Filter,
    GraduationCap,
    HelpCircle,
    History,
    Loader2,
    Lock,
    MessageSquare,
    Printer,
    RotateCcw,
    Save,
    Search,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    Target,
    TrendingUp,
    Users,
    XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import PrintReportShell, {
    PrintKpiGrid,
    PrintSectionHeading,
    PrintStatusBadge,
} from '../../Components/PrintReportShell';
import ProFeatureGate from '../../Components/ProFeatureGate';
import QuestionResponseInput, {
    buildAnswerSubmission,
    getInitialAnswerValue,
    isQuestionAnswerComplete,
} from '../../Components/QuestionResponseInput';
import QuestionRichContent from '../../Components/QuestionRichContent';
import RichTextRenderer from '../../Components/RichTextRenderer';
import StudentProPlannerTab from '../../Components/Student/StudentProPlannerTab';
import StudentProgressChart from '../../Components/Student/StudentProgressChart';
import TopicMasteryHeatmap from '../../Components/Teacher/TopicMasteryHeatmap';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';
import { copyTextToClipboard } from '../../utils/clipboard';
import { getCsrfHeaders } from '../../utils/csrf';

function normalizeNumeric(raw) {
    const map = {
        '٠': '0',
        '١': '1',
        '٢': '2',
        '٣': '3',
        '٤': '4',
        '٥': '5',
        '٦': '6',
        '٧': '7',
        '٨': '8',
        '٩': '9',
        '۰': '0',
        '۱': '1',
        '۲': '2',
        '۳': '3',
        '۴': '4',
        '۵': '5',
        '۶': '6',
        '۷': '7',
        '۸': '8',
        '۹': '9',
        '٫': '.',
        '−': '-',
        '،': '.',
    };
    return String(raw ?? '')
        .trim()
        .replace(/[٠-٩۰-۹٫−،]/g, (ch) => map[ch] ?? ch);
}

function evaluateMistakeDrill(question, rawValue) {
    const submission = buildAnswerSubmission(question, rawValue);
    const type = question.question_type || 'mcq';
    const expected = String(question.correct_option ?? '').trim();
    const config = question.answer_config || {};

    if (type === 'numeric') {
        const candidate = Number(normalizeNumeric(submission.selected_option));
        const target = Number(config.expected_number ?? normalizeNumeric(expected));
        const tol = Math.max(0, Number(config.tolerance ?? 0));
        if (Number.isNaN(candidate) || Number.isNaN(target)) return false;
        return Math.abs(candidate - target) <= tol + 1e-9;
    }

    if (type === 'short_answer') {
        const clean = String(submission.selected_option ?? '').replace(/\s+/g, ' ').trim();
        if (!clean) return false;
        const caseSensitive = Boolean(config.case_sensitive);
        const accepted = Array.isArray(config.accepted_answers) && config.accepted_answers.length > 0
            ? config.accepted_answers
            : [expected];
        const normCand = caseSensitive ? clean : clean.toLowerCase();
        return accepted.some((item) => {
            const c = String(item ?? '').replace(/\s+/g, ' ').trim();
            return c && (caseSensitive ? c === normCand : c.toLowerCase() === normCand);
        });
    }

    if (type === 'essay') {
        return false;
    }

    if (type === 'ordering') {
        return String(submission.selected_option).toLowerCase() === expected.toLowerCase();
    }

    if (type === 'matching') {
        const expectedPairs = Array.isArray(config.pairs) && config.pairs.length > 0
            ? config.pairs.map((p) => `${String(p.id).trim()}:${String(p.right_id).trim()}`).sort().join(',')
            : expected;
        const normPairs = (val) =>
            String(val ?? '')
                .split(',')
                .map((s) => s.trim().toLowerCase())
                .filter(Boolean)
                .sort()
                .join(',');
        return normPairs(submission.selected_option) === normPairs(expectedPairs);
    }

    const norm = (val) =>
        String(val ?? '')
            .split(',')
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean)
            .sort()
            .join(',');

    return norm(submission.selected_option) === norm(expected);
}

function MistakeCard({ mistake, t, locale, canAiTutor = true, canSpacedRepetition = true }) {
    const [revealed, setRevealed] = useState(false);
    const [drillOpen, setDrillOpen] = useState(false);
    const [drillValue, setDrillValue] = useState(() => getInitialAnswerValue(mistake.question));
    const [drillResult, setDrillResult] = useState(null);
    const [noteOpen, setNoteOpen] = useState(false);
    const [noteText, setNoteText] = useState(mistake.notes ?? '');
    const [savingNote, setSavingNote] = useState(false);
    const [tutorText, setTutorText] = useState(mistake.ai_tutor_explanation ?? null);
    const [tutorLoading, setTutorLoading] = useState(false);
    const [tutorError, setTutorError] = useState('');
    const [ratingBusy, setRatingBusy] = useState(false);

    const askAiTutor = async () => {
        if (!canAiTutor || tutorLoading) return;
        setTutorLoading(true);
        setTutorError('');
        try {
            const res = await fetch(`/student/mistakes/${mistake.question_id}/ai-tutor`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: getCsrfHeaders(),
                body: JSON.stringify({
                    locale,
                    student_choice: mistake.last_selected_option || null,
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.ok) {
                setTutorError(json?.message || t('pro_student.tutor_error'));
                return;
            }
            setTutorText(json.tutor?.formatted_summary || '');
        } catch {
            setTutorError(t('pro_student.tutor_error'));
        } finally {
            setTutorLoading(false);
        }
    };

    const submitSm2Rating = (rating) => {
        if (!canSpacedRepetition || ratingBusy) return;
        setRatingBusy(true);
        router.post(
            `/student/mistakes/${mistake.question_id}/review-rating`,
            { rating },
            {
                preserveScroll: true,
                onFinish: () => setRatingBusy(false),
            }
        );
    };

    const q = mistake.question;
    const isComplete = isQuestionAnswerComplete(q, drillValue);

    const handleDrillCheck = (e) => {
        e.preventDefault();
        if (!isComplete) return;
        const ok = evaluateMistakeDrill(q, drillValue);
        setDrillResult(ok);
        setRevealed(true);
    };

    const toggleMastered = () => {
        router.post(
            `/student/mistakes/${mistake.question_id}/toggle-mastered`,
            {},
            { preserveScroll: true }
        );
    };

    const saveNote = (e) => {
        e.preventDefault();
        setSavingNote(true);
        router.patch(
            `/student/mistakes/${mistake.question_id}/notes`,
            { notes: noteText },
            {
                preserveScroll: true,
                onSuccess: () => setNoteOpen(false),
                onFinish: () => setSavingNote(false),
            }
        );
    };

    return (
        <article
            className={`rounded-2xl border p-5 sm:p-6 shadow-sm space-y-4 transition-colors ${
                mistake.is_mastered
                    ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/20 dark:bg-emerald-950/15'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
            }`}
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    {mistake.topic && (
                        <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                            style={{
                                backgroundColor: `${mistake.topic.color}18`,
                                color: mistake.topic.color,
                            }}
                        >
                            <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: mistake.topic.color }}
                            />
                            {mistake.topic.name}
                        </span>
                    )}
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300" dir="ltr">
                        b={q.difficulty >= 0 ? `+${q.difficulty}` : q.difficulty}
                    </span>
                    <span className="rounded-md bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                        {t('mistakes.miss_count', { count: mistake.miss_count })}
                    </span>
                    {mistake.is_mastered ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            {t('mistakes.mastered_badge')}
                        </span>
                    ) : mistake.is_due_for_review ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                            <Clock className="h-3 w-3" />
                            {t('pro_student.due_now_badge')}
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-0.5 text-[11px] font-mono font-semibold text-indigo-700 dark:text-indigo-300" dir="ltr">
                            {t('pro_student.next_review_days', { days: mistake.interval_days ?? 1 })}
                        </span>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setDrillOpen((prev) => !prev);
                            setDrillResult(null);
                            setDrillValue(getInitialAnswerValue(q));
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer"
                    >
                        <Dumbbell className="h-3.5 w-3.5" />
                        {t('mistakes.test_myself_btn')}
                    </button>

                    <button
                        type="button"
                        onClick={toggleMastered}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            mistake.is_mastered
                                ? 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                    >
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        {mistake.is_mastered ? t('mistakes.unmark_mastered') : t('mistakes.mark_mastered')}
                    </button>
                </div>
            </div>

            {mistake.exam && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                        {t('mistakes.from_exam')}:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">{mistake.exam.title}</strong>
                    </span>
                    {mistake.last_missed_at && (
                        <span dir="ltr">
                            {new Date(mistake.last_missed_at).toLocaleDateString(
                                locale === 'ar' ? 'ar-EG' : 'en-US'
                            )}
                        </span>
                    )}
                </div>
            )}

            <RichTextRenderer
                text={q.stem}
                className="text-base font-semibold text-slate-900 dark:text-white leading-relaxed whitespace-pre-wrap"
            />

            <QuestionRichContent
                imageUrl={q.image_url}
                audioUrl={q.audio_url}
                codeSnippet={q.code_snippet}
            />

            {drillOpen && (
                <form
                    onSubmit={handleDrillCheck}
                    className="rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3"
                >
                    <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                        {t('mistakes.drill_heading')}
                    </div>
                    <QuestionResponseInput
                        question={q}
                        value={drillValue}
                        onChange={(val) => {
                            setDrillValue(val);
                            setDrillResult(null);
                        }}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                            type="submit"
                            disabled={!isComplete}
                            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40 cursor-pointer"
                        >
                            {t('mistakes.check_answer_btn')}
                        </button>
                        {drillResult !== null && (
                            <span
                                className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                                    drillResult
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                }`}
                            >
                                {drillResult ? (
                                    <CheckCircle2 className="h-4 w-4" />
                                ) : (
                                    <XCircle className="h-4 w-4" />
                                )}
                                {drillResult ? t('mistakes.drill_correct') : t('mistakes.drill_incorrect')}
                            </span>
                        )}
                    </div>
                </form>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setRevealed((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        {revealed ? t('mistakes.hide_solution') : t('mistakes.reveal_solution')}
                    </button>

                    <button
                        type="button"
                        onClick={() => setNoteOpen((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <MessageSquare className="h-3.5 w-3.5" />
                        {t('mistakes.study_note_btn')}
                    </button>

                    {canAiTutor && (
                        <button
                            type="button"
                            disabled={tutorLoading}
                            onClick={askAiTutor}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50 dark:bg-violet-950/40 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 disabled:opacity-50 cursor-pointer"
                        >
                            {tutorLoading ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Bot className="h-3.5 w-3.5" />
                            )}
                            <span>{t('pro_student.ask_ai_tutor_btn')}</span>
                        </button>
                    )}
                </div>

                {mistake.exam?.can_practice && (
                    <button
                        type="button"
                        onClick={() => router.post(`/exams/${mistake.exam.id}/start`, { practice: true })}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                        <Sparkles className="h-3.5 w-3.5" />
                        {t('mistakes.practice_exam_btn')}
                    </button>
                )}
            </div>

            {!canAiTutor && (
                <ProFeatureGate
                    compact
                    allowed={false}
                    title={t('pro_student.ask_ai_tutor_btn')}
                    description={t('pro_student.locked_tutor')}
                    planLabel="Student Pro"
                >
                    <div className="rounded-xl border border-violet-200 dark:border-violet-800/60 bg-violet-50/70 dark:bg-violet-950/30 p-3 text-xs text-slate-700 dark:text-slate-200">
                        AI Socratic Tutor diagnoses why your answer differed and steps through the exact IRT concept.
                    </div>
                </ProFeatureGate>
            )}

            {revealed && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-2.5 text-xs">
                    <div className="grid sm:grid-cols-2 gap-2.5">
                        <div className="rounded-lg border border-rose-200/80 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 p-2.5">
                            <span className="font-bold text-rose-700 dark:text-rose-300 block mb-0.5">
                                {t('mistakes.your_last_answer')}
                            </span>
                            <span className="font-mono text-slate-800 dark:text-slate-200" dir="ltr">
                                {mistake.last_selected_option || '—'}
                            </span>
                        </div>
                        <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5">
                            <span className="font-bold text-emerald-700 dark:text-emerald-300 block mb-0.5">
                                {t('mistakes.correct_answer')}
                            </span>
                            <span className="font-mono text-slate-800 dark:text-slate-200">
                                {q.correct_answer_display || q.correct_option}
                            </span>
                        </div>
                    </div>
                    {q.explanation && (
                        <div className="pt-1 text-slate-700 dark:text-slate-200 leading-relaxed">
                            <span className="font-bold text-slate-900 dark:text-white me-1">
                                {t('results.explanation')}:
                            </span>
                            <RichTextRenderer text={q.explanation} inline />
                        </div>
                    )}
                </div>
            )}

            {mistake.notes && !noteOpen && (
                <div className="rounded-xl border border-amber-200/70 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/20 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <span className="font-bold me-1.5">{t('mistakes.your_note')}:</span>
                    {mistake.notes}
                </div>
            )}

            {tutorError && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
                    {tutorError}
                </div>
            )}

            {tutorText && (
                <div className="rounded-xl border border-violet-200 dark:border-violet-800/60 bg-violet-50/70 dark:bg-violet-950/30 p-4 space-y-2 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-violet-800 dark:text-violet-300">
                        <Bot className="h-4 w-4" />
                        <span>{t('pro_student.ai_tutor_heading')}</span>
                    </div>
                    <RichTextRenderer
                        text={tutorText}
                        className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap"
                    />
                </div>
            )}

            {!mistake.is_mastered && (
                <ProFeatureGate
                    compact
                    allowed={canSpacedRepetition}
                    title={t('pro_student.sm2_rate_recall')}
                    description={t('pro_student.locked_sm2')}
                    planLabel="Student Pro"
                >
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {t('pro_student.sm2_rate_recall')}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {[
                            { key: 'again', cls: 'border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40' },
                            { key: 'hard', cls: 'border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40' },
                            { key: 'good', cls: 'border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40' },
                            { key: 'easy', cls: 'border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40' },
                        ].map((btn) => (
                            <button
                                key={btn.key}
                                type="button"
                                disabled={ratingBusy}
                                onClick={() => submitSm2Rating(btn.key)}
                                className={`rounded-lg border bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-50 cursor-pointer ${btn.cls}`}
                            >
                                {t(`pro_student.sm2_${btn.key}`)}
                            </button>
                        ))}
                    </div>
                </div>
                </ProFeatureGate>
            )}

            {noteOpen && (
                <form onSubmit={saveNote} className="space-y-2">
                    <textarea
                        rows={2}
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder={t('mistakes.note_placeholder')}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setNoteOpen(false)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                            {t('teacher.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={savingNote}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                        >
                            <Save className="h-3 w-3" />
                            {t('mistakes.save_note_btn')}
                        </button>
                    </div>
                </form>
            )}
        </article>
    );
}

export default function StudentIndex({
    initialTab = 'overview',
    stats = {},
    thetaHistory = [],
    topicMastery = [],
    attempts = [],
    certificates = [],
    mistakes = [],
    recommendedExams = [],
    studyGoals = [],
    practiceExams = [],
    peerBenchmarks = {},
    practiceQuota = {},
    topics = [],
}) {
    const { t, locale } = usePreferences();
    const { auth } = usePage().props;
    const sub = auth?.user?.subscription ?? {};
    const subFeatures = sub.features ?? {};
    const canAiTutor = subFeatures.ai_socratic_tutor !== false;
    const canSpacedRepetition = subFeatures.spaced_repetition_drills !== false;
    const canTranscriptPdf =
        subFeatures.student_peer_benchmarks !== false && subFeatures.verified_certificates !== false;

    const [activeTab, setActiveTab] = useState(initialTab);

    // Attempt History filters
    const [attemptSearch, setAttemptSearch] = useState('');
    const [attemptMode, setAttemptMode] = useState('all');
    const [attemptOutcome, setAttemptOutcome] = useState('all');
    const [attemptTopic, setAttemptTopic] = useState('all');

    // Mistake Bank filters
    const [mistakeSearch, setMistakeSearch] = useState('');
    const [mistakeStatus, setMistakeStatus] = useState('pending');
    const [mistakeTopic, setMistakeTopic] = useState('all');

    const [copiedCode, setCopiedCode] = useState(null);

    const inProgressAttempts = useMemo(
        () => attempts.filter((a) => a.status === 'in_progress'),
        [attempts],
    );

    useEffect(() => {
        setActiveTab(initialTab);
    }, [initialTab]);

    const selectTab = (tabId) => {
        setActiveTab(tabId);
        if (typeof window !== 'undefined') {
            const nextPath = tabId === 'overview' ? '/student' : `/student/${tabId}`;
            window.history.replaceState({}, '', nextPath);
        }
    };

    const filteredAttempts = useMemo(() => {
        const q = attemptSearch.trim().toLowerCase();
        return attempts.filter((a) => {
            const matchesSearch =
                !q ||
                a.exam_title.toLowerCase().includes(q) ||
                (a.topic?.name ?? '').toLowerCase().includes(q);
            const matchesMode =
                attemptMode === 'all' ||
                (attemptMode === 'practice' && a.is_practice) ||
                (attemptMode === 'official' && !a.is_practice);
            const matchesOutcome =
                attemptOutcome === 'all' ||
                (attemptOutcome === 'in_progress' && a.status === 'in_progress') ||
                (attemptOutcome === 'passed' && !a.results_hidden && a.passed === true) ||
                (attemptOutcome === 'failed' && !a.results_hidden && a.status !== 'in_progress' && a.passed === false);
            const matchesTopic =
                attemptTopic === 'all' || String(a.topic?.id ?? '') === attemptTopic;
            return matchesSearch && matchesMode && matchesOutcome && matchesTopic;
        });
    }, [attempts, attemptSearch, attemptMode, attemptOutcome, attemptTopic]);

    const filteredMistakes = useMemo(() => {
        const q = mistakeSearch.trim().toLowerCase();
        return mistakes.filter((m) => {
            const matchesStatus =
                mistakeStatus === 'all' ||
                (mistakeStatus === 'due' && m.is_due_for_review) ||
                (mistakeStatus === 'pending' && !m.is_mastered) ||
                (mistakeStatus === 'mastered' && m.is_mastered);
            const matchesTopic =
                mistakeTopic === 'all' || String(m.topic?.id ?? '') === mistakeTopic;
            const matchesSearch =
                !q ||
                m.question.stem.toLowerCase().includes(q) ||
                (m.exam?.title ?? '').toLowerCase().includes(q) ||
                (m.topic?.name ?? '').toLowerCase().includes(q);
            return matchesStatus && matchesTopic && matchesSearch;
        });
    }, [mistakes, mistakeSearch, mistakeStatus, mistakeTopic]);

    const copyCertLink = async (cert) => {
        const ok = await copyTextToClipboard(cert?.verification_url);
        if (ok) {
            setCopiedCode(cert.certificate_code);
            setTimeout(() => setCopiedCode(null), 2000);
        }
    };

    const formatDuration = (secs) => {
        if (secs === null || secs === undefined) return '—';
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        return m > 0 ? `${m}m ${s}s` : `${s}s`;
    };

    const tabs = [
        { id: 'overview', label: t('student_hub.tab_overview'), icon: TrendingUp },
        {
            id: 'attempts',
            label: t('student_hub.tab_attempts'),
            icon: History,
            count: stats.total_attempts ?? 0,
        },
        {
            id: 'certificates',
            label: t('student_hub.tab_certificates'),
            icon: Award,
            count: stats.certificates_count ?? 0,
        },
        {
            id: 'mistakes',
            label: t('student_hub.tab_mistakes'),
            icon: HelpCircle,
            count: stats.pending_mistakes_count ?? 0,
            highlight: (stats.pending_mistakes_count ?? 0) > 0,
        },
        {
            id: 'planner',
            label: t('pro_student.tab_planner'),
            icon: Compass,
            count: studyGoals.length > 0 ? studyGoals.length : undefined,
        },
    ];

    return (
        <AppLayout>
            <Head title={t('student_hub.page_title')} />

            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
                {/* Header */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                        <div className="h-12 w-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                            <GraduationCap className="h-6 w-6" />
                        </div>
                        <div>
                            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                                {t('student_hub.heading')}
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                                {t('student_hub.sub')}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 print:hidden">
                        {sub.tier && (
                            <span
                                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold"
                                style={{
                                    borderColor: `${sub.tier.badge_color || '#4f46e5'}44`,
                                    color: sub.tier.badge_color || '#4f46e5',
                                }}
                            >
                                <Crown className="h-3.5 w-3.5" />
                                {locale === 'ar' ? sub.tier.name_ar || sub.tier.name_en : sub.tier.name_en}
                            </span>
                        )}
                        {canTranscriptPdf ? (
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                            >
                                <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                {t('pro_student.print_transcript_btn')}
                            </button>
                        ) : (
                            <Link
                                href="/subscription"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/35 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40"
                            >
                                <Lock className="h-3.5 w-3.5 text-amber-500" />
                                <span>{t('pro_student.print_transcript_btn')}</span>
                                <span className="rounded bg-amber-200 dark:bg-amber-900 px-1 text-[9px] font-bold">
                                    PRO
                                </span>
                            </Link>
                        )}
                        <Link
                            href="/verify"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                        >
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            {t('nav.verify')}
                        </Link>
                        <Link
                            href="/"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                            <BookOpen className="h-3.5 w-3.5" />
                            {t('student_hub.browse_exams')}
                        </Link>
                    </div>
                </div>

                {/* Active Session Resume Strip */}
                {inProgressAttempts.length > 0 && (
                    <section className="rounded-2xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/90 dark:bg-amber-950/35 p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-start sm:items-center gap-3">
                            <div className="h-10 w-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                                <RotateCcw className="h-5 w-5" />
                            </div>
                            <div>
                                <h2 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                                    {t('student_hub.resume_banner_title')}
                                </h2>
                                <p className="text-xs text-amber-800/90 dark:text-amber-300/90">
                                    {t('dash.resume_urgent_sub')}
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {inProgressAttempts.map((att) => (
                                <Link
                                    key={att.id}
                                    href={`/attempts/${att.id}`}
                                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors ${
                                        att.is_practice
                                            ? 'bg-violet-600 hover:bg-violet-700'
                                            : 'bg-amber-600 hover:bg-amber-700'
                                    }`}
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span>{att.exam_title}</span>
                                    <span className="opacity-85">
                                        ({att.is_practice ? t('practice.resume_btn') : t('dash.resume_exam')})
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </section>
                )}

                {/* KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                            <span>{t('student_hub.kpi_theta')}</span>
                            <Compass className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        </div>
                        <div className="flex items-baseline gap-2.5 mt-1.5 flex-wrap">
                            <div className="text-2xl font-extrabold font-mono text-indigo-600 dark:text-indigo-400" dir="ltr">
                                {stats.latest_theta !== null && stats.latest_theta !== undefined
                                    ? stats.latest_theta >= 0
                                        ? `+${stats.latest_theta}`
                                        : stats.latest_theta
                                    : '—'}
                            </div>
                            {stats.avg_score !== null && stats.avg_score !== undefined && (
                                <span
                                    className="rounded-lg bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-xs font-bold text-indigo-700 dark:text-indigo-300"
                                    dir="ltr"
                                >
                                    {stats.avg_score}%
                                </span>
                            )}
                        </div>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                            {stats.avg_score !== null && stats.avg_score !== undefined
                                ? t('student_hub.avg_score_sub', { score: stats.avg_score })
                                : t('student_hub.no_official_yet')}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                            <span>{t('student_hub.kpi_assessments')}</span>
                            <Activity className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5" dir="ltr">
                            {stats.passed_count ?? 0}/{stats.official_completed ?? 0}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('student_hub.practice_runs_sub', { count: stats.practice_completed ?? 0 })}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                            <span>{t('student_hub.kpi_certificates')}</span>
                            <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5" dir="ltr">
                            {stats.certificates_count ?? 0}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {stats.best_score !== null && stats.best_score !== undefined
                                ? t('student_hub.best_score_sub', { score: stats.best_score })
                                : t('student_hub.earn_by_passing')}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                            <span>{t('student_hub.kpi_mistakes')}</span>
                            <Target className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5" dir="ltr">
                            {stats.pending_mistakes_count ?? 0}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('student_hub.mastered_sub', { count: stats.mastered_mistakes_count ?? 0 })}
                        </p>
                    </div>
                </div>

                {/* Tab Bar */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                    {tabs.map((tabItem) => {
                        const Icon = tabItem.icon;
                        const active = activeTab === tabItem.id;
                        return (
                            <button
                                key={tabItem.id}
                                type="button"
                                onClick={() => selectTab(tabItem.id)}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                                    active
                                        ? 'bg-indigo-600 text-white shadow-sm'
                                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                            >
                                <Icon className="h-4 w-4 shrink-0" />
                                <span>{tabItem.label}</span>
                                {tabItem.count !== undefined && (
                                    <span
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                            active
                                                ? 'bg-white/20 text-white'
                                                : tabItem.highlight
                                                  ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                        }`}
                                    >
                                        {tabItem.count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Tab 1: Overview & Growth */}
                {activeTab === 'overview' && (
                    <div className="space-y-6">
                        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                            <div>
                                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                    {t('student_hub.progress_chart_title')}
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('student_hub.progress_chart_sub')}
                                </p>
                            </div>
                            <StudentProgressChart history={thetaHistory} />
                        </section>

                        <TopicMasteryHeatmap
                            topics={topicMastery}
                            title={t('mastery.student_title')}
                            subtitle={t('student_hub.mastery_sub')}
                        />

                        {/* Peer Percentile Benchmarks Card */}
                        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                        <Users className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                                        {t('pro_student.benchmarks_title')}
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {t('pro_student.benchmarks_sub')}
                                    </p>
                                </div>
                                {!peerBenchmarks?.locked &&
                                    peerBenchmarks?.overall_percentile !== null &&
                                    peerBenchmarks?.overall_percentile !== undefined && (
                                        <span
                                            className="rounded-full bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800 px-3.5 py-1 text-xs font-extrabold text-cyan-800 dark:text-cyan-300 font-mono"
                                            dir="ltr"
                                        >
                                            {t('pro_student.overall_percentile', {
                                                pct: peerBenchmarks.overall_percentile,
                                            })}
                                        </span>
                                    )}
                            </div>

                            <ProFeatureGate
                                allowed={!peerBenchmarks?.locked && subFeatures.student_peer_benchmarks !== false}
                                title={t('pro_student.benchmarks_title')}
                                description={t('pro_student.locked_benchmarks')}
                                planLabel="Student Pro"
                            >
                            {peerBenchmarks?.locked ? (
                                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {[1, 2, 3].map((i) => (
                                        <div
                                            key={i}
                                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 space-y-2"
                                        >
                                            <div className="font-bold text-xs text-slate-900 dark:text-white">
                                                Adaptive Cohort Exam #{i}
                                            </div>
                                            <div className="flex items-center justify-between text-xs font-mono" dir="ltr">
                                                <span className="text-indigo-600 font-extrabold">Top 15% (85th)</span>
                                                <span className="text-slate-500">n=42</span>
                                            </div>
                                            <div className="text-[11px] text-slate-500 font-mono" dir="ltr">
                                                You: θ=+1.12 · Avg: θ=+0.34
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (peerBenchmarks?.per_exam ?? []).length === 0 ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('pro_student.benchmarks_empty')}
                                </p>
                            ) : (
                                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {peerBenchmarks.per_exam.map((row) => (
                                        <div
                                            key={row.exam_id}
                                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 space-y-2"
                                        >
                                            <div className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                                {row.exam_title}
                                            </div>
                                            <div className="flex items-center justify-between text-xs font-mono" dir="ltr">
                                                <span className="text-indigo-600 dark:text-indigo-400 font-extrabold">
                                                    Top {Math.max(1, 100 - row.percentile)}% ({row.percentile}th)
                                                </span>
                                                <span className="text-slate-500 dark:text-slate-400">
                                                    n={row.cohort_size}
                                                </span>
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono" dir="ltr">
                                                You: θ={row.student_theta} · Cohort Avg: θ={row.cohort_avg_theta}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                            </ProFeatureGate>
                        </section>

                        {recommendedExams.length > 0 && (
                            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                                <div>
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                        <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                        {t('student_hub.recommended_title')}
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {t('student_hub.recommended_sub')}
                                    </p>
                                </div>

                                <div className="grid md:grid-cols-3 gap-4">
                                    {recommendedExams.map((rex) => (
                                        <div
                                            key={rex.id}
                                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col justify-between gap-3"
                                        >
                                            <div className="space-y-1.5">
                                                {rex.topic && (
                                                    <span
                                                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                                        style={{
                                                            backgroundColor: `${rex.topic.color}18`,
                                                            color: rex.topic.color,
                                                        }}
                                                    >
                                                        {rex.topic.name}
                                                    </span>
                                                )}
                                                <div className="font-bold text-sm text-slate-900 dark:text-white">
                                                    {rex.title}
                                                </div>
                                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                    {rex.min_questions}–{rex.max_questions} · {t('dash.minutes', { min: rex.time_limit_minutes })}
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                {rex.practice_enabled && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            router.post(`/exams/${rex.id}/start`, { practice: true })
                                                        }
                                                        className="flex-1 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer"
                                                    >
                                                        {t('practice.start_btn')}
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        rex.requires_pin || rex.requires_voucher
                                                            ? router.visit(`/exams/${rex.id}/take`)
                                                            : router.post(`/exams/${rex.id}/start`)
                                                    }
                                                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                                                >
                                                    {(rex.requires_pin || rex.requires_voucher) && (
                                                        <Lock className="h-3 w-3 shrink-0" />
                                                    )}
                                                    {t('dash.start_exam')}
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        )}
                    </div>
                )}

                {/* Tab 2: Full Attempt History */}
                {activeTab === 'attempts' && (
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                        <div className="p-5 border-b border-slate-100 dark:border-slate-800 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                    {t('student_hub.attempts_title')}
                                </h2>
                                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                                    {t('student_hub.showing_count', { count: filteredAttempts.length })}
                                </span>
                            </div>

                            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="relative">
                                    <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                                    <input
                                        type="text"
                                        value={attemptSearch}
                                        onChange={(e) => setAttemptSearch(e.target.value)}
                                        placeholder={t('student_hub.search_attempts')}
                                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 ps-9 pe-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                                    />
                                </div>

                                <select
                                    value={attemptMode}
                                    onChange={(e) => setAttemptMode(e.target.value)}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                                >
                                    <option value="all">{t('student_hub.filter_all_modes')}</option>
                                    <option value="official">{t('practice.official_badge')}</option>
                                    <option value="practice">{t('practice.badge')}</option>
                                </select>

                                <select
                                    value={attemptOutcome}
                                    onChange={(e) => setAttemptOutcome(e.target.value)}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                                >
                                    <option value="all">{t('student_hub.filter_all_outcomes')}</option>
                                    <option value="passed">{t('dash.passed_badge')}</option>
                                    <option value="failed">{t('results.failed')}</option>
                                    <option value="in_progress">{t('status.in_progress')}</option>
                                </select>

                                <select
                                    value={attemptTopic}
                                    onChange={(e) => setAttemptTopic(e.target.value)}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                                >
                                    <option value="all">{t('teacher.filter_all_topics')}</option>
                                    {topics.map((tp) => (
                                        <option key={tp.id} value={String(tp.id)}>
                                            {tp.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {filteredAttempts.length === 0 ? (
                            <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                                {t('student_hub.attempts_empty')}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-slate-50/70 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        <tr>
                                            <th className="text-start px-5 py-3 font-semibold">{t('dash.col_exam')}</th>
                                            <th className="text-start px-4 py-3 font-semibold">{t('student_hub.col_mode')}</th>
                                            <th className="text-start px-4 py-3 font-semibold">{t('dash.col_status')}</th>
                                            <th className="text-start px-4 py-3 font-semibold">{t('dash.col_score')}</th>
                                            <th className="text-start px-4 py-3 font-semibold">{t('dash.col_theta')}</th>
                                            <th className="text-start px-4 py-3 font-semibold">{t('dash.col_items')}</th>
                                            <th className="text-start px-4 py-3 font-semibold">{t('student_hub.col_date')}</th>
                                            <th className="text-end px-5 py-3 font-semibold">{t('dash.col_action')}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                                        {filteredAttempts.map((a) => (
                                            <tr key={a.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                                                <td className="px-5 py-3.5">
                                                    <div className="font-semibold text-slate-900 dark:text-white">
                                                        {a.exam_title}
                                                    </div>
                                                    {a.topic && (
                                                        <span
                                                            className="inline-block mt-0.5 text-[10px] font-semibold"
                                                            style={{ color: a.topic.color }}
                                                        >
                                                            {a.topic.name}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    {a.is_practice ? (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 dark:bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                                                            <Sparkles className="h-3 w-3" />
                                                            {t('practice.badge')}
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                                                            {t('practice.official_badge')}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    {a.status === 'in_progress' ? (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                                            <Clock className="h-3 w-3" /> {t('status.in_progress')}
                                                        </span>
                                                    ) : a.results_hidden ? (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 font-semibold text-slate-600 dark:text-slate-300">
                                                            <Lock className="h-3 w-3" /> {t('results_lock.badge_short')}
                                                        </span>
                                                    ) : a.passed ? (
                                                        <span className="inline-flex items-center rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                                            {t('dash.passed_badge')}
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                                                            {t('results.failed')}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3.5 font-bold text-slate-900 dark:text-white" dir="ltr">
                                                    {a.results_hidden || a.final_score === null ? '—' : `${a.final_score}/100`}
                                                </td>
                                                <td className="px-4 py-3.5 font-mono text-slate-700 dark:text-slate-300" dir="ltr">
                                                    {a.results_hidden || a.current_theta === null
                                                        ? '—'
                                                        : `${a.current_theta >= 0 ? `+${a.current_theta}` : a.current_theta} ± ${a.current_se}`}
                                                </td>
                                                <td className="px-4 py-3.5 font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                                                    {a.results_hidden
                                                        ? a.questions_answered
                                                        : `${a.correct_count ?? 0}/${a.questions_answered}`}
                                                </td>
                                                <td className="px-4 py-3.5 text-slate-500 dark:text-slate-400" dir="ltr">
                                                    <div>
                                                        {a.started_at
                                                            ? new Date(a.started_at).toLocaleDateString(
                                                                  locale === 'ar' ? 'ar-EG' : 'en-US'
                                                              )
                                                            : '—'}
                                                    </div>
                                                    {a.duration_seconds !== null && (
                                                        <div className="text-[10px] text-slate-400">
                                                            {formatDuration(a.duration_seconds)}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-5 py-3.5 text-end">
                                                    {a.status === 'in_progress' ? (
                                                        <Link
                                                            href={`/attempts/${a.id}`}
                                                            className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                                                        >
                                                            <RotateCcw className="h-3.5 w-3.5" />
                                                            {t('dash.continue')}
                                                        </Link>
                                                    ) : (
                                                        <div className="inline-flex items-center gap-3">
                                                            {a.certificate_code && (
                                                                <Link
                                                                    href={`/certificates/${a.certificate_code}`}
                                                                    className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                                                                >
                                                                    <Award className="h-3.5 w-3.5" />
                                                                    {t('cert.badge_short')}
                                                                </Link>
                                                            )}
                                                            <Link
                                                                href={`/attempts/${a.id}/results`}
                                                                className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                                            >
                                                                <Activity className="h-3.5 w-3.5" />
                                                                {t('dash.view_report')}
                                                            </Link>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                )}

                {/* Tab 3: My Certificates */}
                {activeTab === 'certificates' && (
                    <section className="space-y-4">
                        {certificates.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                                <Award className="h-8 w-8 text-slate-400 mx-auto" />
                                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    {t('student_hub.certs_empty_title')}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('student_hub.certs_empty_sub')}
                                </p>
                            </div>
                        ) : (
                            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                                {certificates.map((cert) =>
                                    cert.results_hidden ? (
                                        <div
                                            key={cert.id}
                                            className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-3"
                                        >
                                            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 text-xs font-bold">
                                                <Lock className="h-4 w-4" />
                                                {t('results_lock.badge_short')}
                                            </div>
                                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                                {cert.exam_title}
                                            </h3>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                {t('results_lock.body', {
                                                    date: cert.results_available_at
                                                        ? new Date(cert.results_available_at).toLocaleString(
                                                              locale === 'ar' ? 'ar-EG' : 'en-US'
                                                          )
                                                        : '—',
                                                })}
                                            </p>
                                        </div>
                                    ) : (
                                        <article
                                            key={cert.id}
                                            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm flex flex-col justify-between gap-4"
                                        >
                                            <div className="space-y-3">
                                                <div className="flex items-center justify-between gap-2">
                                                    {cert.topic ? (
                                                        <span
                                                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                                                            style={{
                                                                backgroundColor: `${cert.topic.color}18`,
                                                                color: cert.topic.color,
                                                            }}
                                                        >
                                                            {cert.topic.name}
                                                        </span>
                                                    ) : (
                                                        <span />
                                                    )}
                                                    {cert.is_valid ? (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                                            <ShieldCheck className="h-3 w-3" />
                                                            {t('cert.status_valid')}
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                                                            <ShieldAlert className="h-3 w-3" />
                                                            {t('cert.status_revoked')}
                                                        </span>
                                                    )}
                                                </div>

                                                <div>
                                                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                                                        {cert.exam_title}
                                                    </h3>
                                                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1" dir="ltr">
                                                        {cert.certificate_code}
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 text-center text-xs">
                                                    <div>
                                                        <div className="text-[10px] text-slate-400 uppercase font-semibold">
                                                            {t('cert.score')}
                                                        </div>
                                                        <div className="font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                                                            {cert.final_score}%
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <div className="text-[10px] text-slate-400 uppercase font-semibold">
                                                            θ
                                                        </div>
                                                        <div className="font-extrabold text-slate-900 dark:text-white font-mono" dir="ltr">
                                                            {cert.theta >= 0 ? `+${cert.theta}` : cert.theta}
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <div className="text-[10px] text-slate-400 uppercase font-semibold">
                                                            {t('cert.band')}
                                                        </div>
                                                        <div className="font-bold text-indigo-600 dark:text-indigo-400 truncate">
                                                            {t(`band.${cert.proficiency_band}`) || cert.proficiency_band}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                {cert.issued_at && (
                                                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                                        <Calendar className="h-3.5 w-3.5" />
                                                        {new Date(cert.issued_at).toLocaleDateString(
                                                            locale === 'ar' ? 'ar-EG' : 'en-US'
                                                        )}
                                                    </div>
                                                )}
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => copyCertLink(cert)}
                                                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                                                    >
                                                        {copiedCode === cert.certificate_code ? (
                                                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                                                        ) : (
                                                            <Copy className="h-3.5 w-3.5" />
                                                        )}
                                                        {copiedCode === cert.certificate_code
                                                            ? t('cert.link_copied')
                                                            : t('cert.copy_link')}
                                                    </button>
                                                    <Link
                                                        href={`/certificates/${cert.certificate_code}`}
                                                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                                                    >
                                                        <Award className="h-3.5 w-3.5" />
                                                        {t('cert.view_btn')}
                                                    </Link>
                                                </div>
                                            </div>
                                        </article>
                                    )
                                )}
                            </div>
                        )}
                    </section>
                )}

                {/* Tab 4: Mistake Bank */}
                {activeTab === 'mistakes' && (
                    <section className="space-y-4">
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                        <Filter className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                        {t('mistakes.heading')}
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {t('mistakes.sub')}
                                    </p>
                                </div>
                                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                                    {t('student_hub.showing_count', { count: filteredMistakes.length })}
                                </span>
                            </div>

                            <div className="grid sm:grid-cols-3 gap-3">
                                <div className="relative">
                                    <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                                    <input
                                        type="text"
                                        value={mistakeSearch}
                                        onChange={(e) => setMistakeSearch(e.target.value)}
                                        placeholder={t('mistakes.search_placeholder')}
                                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 ps-9 pe-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                                    />
                                </div>

                                <select
                                    value={mistakeStatus}
                                    onChange={(e) => setMistakeStatus(e.target.value)}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                                >
                                    <option value="pending">{t('mistakes.filter_needs_review')}</option>
                                    <option value="due">
                                        {t('pro_student.filter_due_today')} ({stats.due_mistakes_count ?? 0})
                                    </option>
                                    <option value="mastered">{t('mistakes.filter_mastered')}</option>
                                    <option value="all">{t('mistakes.filter_all')}</option>
                                </select>

                                <select
                                    value={mistakeTopic}
                                    onChange={(e) => setMistakeTopic(e.target.value)}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                                >
                                    <option value="all">{t('teacher.filter_all_topics')}</option>
                                    {topics.map((tp) => (
                                        <option key={tp.id} value={String(tp.id)}>
                                            {tp.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {filteredMistakes.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
                                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    {t('mistakes.empty_title')}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('mistakes.empty_sub')}
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {filteredMistakes.map((mistake) => (
                                    <MistakeCard
                                        key={mistake.question_id}
                                        mistake={mistake}
                                        t={t}
                                        locale={locale}
                                        canAiTutor={canAiTutor}
                                        canSpacedRepetition={canSpacedRepetition}
                                    />
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* Tab 5: Pro Study Planner & Targeted Practice */}
                {activeTab === 'planner' && (
                    <StudentProPlannerTab
                        stats={stats}
                        topicMastery={topicMastery}
                        studyGoals={studyGoals}
                        practiceExams={practiceExams}
                        topics={topics}
                        practiceQuota={practiceQuota}
                    />
                )}
            </div>

            {/* Official Student Academic Transcript Print Sheet */}
            {canTranscriptPdf && (
                <PrintReportShell
                    reportType={t('pro_student.transcript_report_type')}
                    title={auth?.user?.name || t('student_hub.heading')}
                    subtitle={t('student_hub.sub')}
                    meta={[
                        { label: t('auth.email'), value: auth?.user?.email || '—', ltr: true },
                        {
                            label: t('student_hub.kpi_theta'),
                            value:
                                stats.latest_theta !== null && stats.latest_theta !== undefined
                                    ? stats.latest_theta >= 0
                                        ? `+${stats.latest_theta}`
                                        : stats.latest_theta
                                    : '—',
                            ltr: true,
                        },
                        {
                            label: t('pro_student.overall_percentile_short'),
                            value:
                                !peerBenchmarks?.locked && peerBenchmarks?.overall_percentile
                                    ? `${peerBenchmarks.overall_percentile}th`
                                    : '—',
                            ltr: true,
                        },
                    ]}
                >
                    <PrintKpiGrid
                        items={[
                            { label: t('student_hub.kpi_assessments'), value: `${stats.passed_count ?? 0}/${stats.official_completed ?? 0}`, ltr: true },
                            { label: t('teacher.avg_score'), value: stats.avg_score !== null && stats.avg_score !== undefined ? `${stats.avg_score}/100` : '—', ltr: true },
                            { label: t('student_hub.kpi_certificates'), value: stats.certificates_count ?? 0, ltr: true },
                            { label: t('student_hub.kpi_mistakes'), value: `${stats.mastered_mistakes_count ?? 0}/${stats.total_mistakes_count ?? 0}`, ltr: true },
                        ]}
                    />

                    {attempts.filter((a) => !a.is_practice && !a.results_hidden && a.status !== 'in_progress').length > 0 && (
                        <section>
                            <PrintSectionHeading title={t('student_hub.attempts_title')} />
                            <table className="w-full border-collapse border border-slate-300 text-[11px]">
                                <thead className="bg-slate-100 text-slate-700 font-bold">
                                    <tr>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('teacher.title')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('dash.col_status')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('dash.col_score')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('dash.col_theta')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('cert.verification_code')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {attempts
                                        .filter((a) => !a.is_practice && !a.results_hidden && a.status !== 'in_progress')
                                        .map((a) => (
                                            <tr key={a.id}>
                                                <td className="border border-slate-300 px-3 py-1.5 font-semibold">{a.exam_title}</td>
                                                <td className="border border-slate-300 px-3 py-1.5">
                                                    <PrintStatusBadge
                                                        tone={a.passed ? 'pass' : 'fail'}
                                                        label={a.passed ? t('results.passed') : t('results.failed')}
                                                    />
                                                </td>
                                                <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold" dir="ltr">
                                                    {a.final_score !== null ? `${a.final_score}/100` : '—'}
                                                </td>
                                                <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                                    {a.current_theta} ± {a.current_se}
                                                </td>
                                                <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                                    {a.certificate_code || '—'}
                                                </td>
                                            </tr>
                                        ))}
                                </tbody>
                            </table>
                        </section>
                    )}
                </PrintReportShell>
            )}
        </AppLayout>
    );
}
