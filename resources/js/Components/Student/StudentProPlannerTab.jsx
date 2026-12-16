import { router, useForm, usePage } from '@inertiajs/react';
import {
    Bot,
    Calendar,
    Compass,
    Crown,
    Dumbbell,
    Flame,
    Lock,
    Plus,
    Rocket,
    Sliders,
    Sparkles,
    Target,
    Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';
import ProFeatureGate from '../ProFeatureGate';

function thetaToScaled(theta) {
    return Math.min(99.9, Math.max(1.0, Number((50 + Number(theta) * 15).toFixed(1))));
}

export default function StudentProPlannerTab({
    stats = {},
    topicMastery = [],
    studyGoals = [],
    practiceExams = [],
    topics = [],
    practiceQuota = {},
}) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();
    const { auth } = usePage().props;
    const sub = auth?.user?.subscription ?? {};
    const features = sub.features ?? {};
    const canPlanner = features.student_study_planner !== false;
    const canCustomPractice = features.unlimited_practice_mistake_bank !== false;

    const currentTheta = Number(stats.latest_theta ?? 0);
    const [simTheta, setSimTheta] = useState(() => Number(Math.max(0.5, currentTheta + 0.5).toFixed(2)));
    const [showGoalForm, setShowGoalForm] = useState(studyGoals.length === 0);
    const [generatingGoalId, setGeneratingGoalId] = useState(null);

    const goalForm = useForm({
        title: '',
        topic_id: '',
        target_theta: 1.0,
        weekly_hours: 6,
        daily_question_goal: 15,
        target_exam_date: '',
        notes: '',
    });

    const drillForm = useForm({
        exam_id: practiceExams[0]?.id ? String(practiceExams[0].id) : '',
        topic_ids: [],
        focus_mistakes_only: false,
        difficulty_band: 'adaptive',
        question_count: 8,
    });

    const simMetrics = useMemo(() => {
        const delta = Number((simTheta - currentTheta).toFixed(2));
        const prob = Math.round((1 / (1 + Math.exp(-(currentTheta - simTheta) * 1.4))) * 100);
        const estimatedSessions = delta <= 0 ? 1 : Math.ceil(delta * 6);
        return {
            scaled: thetaToScaled(simTheta),
            delta,
            readinessPct: prob,
            estimatedSessions,
        };
    }, [simTheta, currentTheta]);

    const weakTopics = useMemo(
        () => [...topicMastery].sort((a, b) => Number(a.accuracy) - Number(b.accuracy)).slice(0, 3),
        [topicMastery]
    );

    const submitGoal = (e) => {
        e.preventDefault();
        if (!canPlanner) return;
        goalForm.post('/student/study-goals', {
            preserveScroll: true,
            onSuccess: () => {
                goalForm.reset();
                setShowGoalForm(false);
            },
        });
    };

    const generateRoadmap = (goalId) => {
        if (!canPlanner || generatingGoalId) return;
        setGeneratingGoalId(goalId);
        router.post(
            `/student/study-goals/${goalId}/generate-roadmap`,
            { locale },
            {
                preserveScroll: true,
                onFinish: () => setGeneratingGoalId(null),
            }
        );
    };

    const toggleDrillTopic = (id) => {
        const num = Number(id);
        const curr = drillForm.data.topic_ids || [];
        drillForm.setData(
            'topic_ids',
            curr.includes(num) ? curr.filter((x) => x !== num) : [...curr, num]
        );
    };

    const startCustomDrill = (e) => {
        e.preventDefault();
        if (!canCustomPractice || !drillForm.data.exam_id) return;
        drillForm.post('/student/practice/custom');
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none';

    return (
        <div className="space-y-6">
            {/* Target Theta Readiness Simulator */}
            <section className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-gradient-to-br from-indigo-50/70 via-white to-violet-50/50 dark:from-indigo-950/35 dark:via-slate-900 dark:to-violet-950/25 p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <Sliders className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                            {t('pro_student.sim_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('pro_student.sim_sub')}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {[
                            { label: t('pro_student.preset_pass'), val: 0.25 },
                            { label: t('pro_student.preset_proficient'), val: 0.85 },
                            { label: t('pro_student.preset_master'), val: 1.5 },
                        ].map((preset) => (
                            <button
                                key={preset.val}
                                type="button"
                                onClick={() => setSimTheta(preset.val)}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                    Math.abs(simTheta - preset.val) < 0.01
                                        ? 'border-indigo-600 bg-indigo-600 text-white'
                                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                }`}
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>
                </div>

                <ProFeatureGate
                    allowed={canPlanner}
                    title={t('pro_student.sim_title')}
                    description={t('pro_student.locked_simulator')}
                    planLabel="Student Pro"
                >
                <div className="grid lg:grid-cols-12 gap-5 items-center">
                    <div className="lg:col-span-6 space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                            <span>{t('pro_student.sim_target_theta')}</span>
                            <span className="font-mono text-sm font-extrabold text-indigo-600 dark:text-indigo-400" dir="ltr">
                                θ = {simTheta >= 0 ? `+${simTheta}` : simTheta} ({simMetrics.scaled}%)
                            </span>
                        </div>
                        <input
                            type="range"
                            min={-1.5}
                            max={2.5}
                            step={0.05}
                            value={simTheta}
                            onChange={(e) => setSimTheta(Number(e.target.value))}
                            className="w-full accent-indigo-600 cursor-pointer"
                        />
                        <div className="flex justify-between text-[10px] font-mono text-slate-400" dir="ltr">
                            <span>-1.5</span>
                            <span>0.0</span>
                            <span>+1.0</span>
                            <span>+2.5</span>
                        </div>
                    </div>

                    <div className="lg:col-span-6 grid grid-cols-3 gap-3 text-center">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                            <div className="text-[10px] font-semibold uppercase text-slate-400">
                                {t('pro_student.sim_gap')}
                            </div>
                            <div
                                className={`text-lg font-extrabold font-mono mt-0.5 ${
                                    simMetrics.delta <= 0
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                }`}
                                dir="ltr"
                            >
                                {simMetrics.delta >= 0 ? `+${simMetrics.delta}` : simMetrics.delta}
                            </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                            <div className="text-[10px] font-semibold uppercase text-slate-400">
                                {t('pro_student.sim_readiness')}
                            </div>
                            <div className="text-lg font-extrabold font-mono text-indigo-600 dark:text-indigo-400 mt-0.5" dir="ltr">
                                {simMetrics.readinessPct}%
                            </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                            <div className="text-[10px] font-semibold uppercase text-slate-400">
                                {t('pro_student.sim_drills')}
                            </div>
                            <div className="text-lg font-extrabold font-mono text-slate-900 dark:text-white mt-0.5" dir="ltr">
                                ~{simMetrics.estimatedSessions}
                            </div>
                        </div>
                    </div>
                </div>

                {weakTopics.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-xs pt-3">
                        <span className="font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <Flame className="h-3.5 w-3.5 text-amber-500" />
                            {t('pro_student.priority_focus')}:
                        </span>
                        {weakTopics.map((wt) => (
                            <span
                                key={wt.topic}
                                className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300"
                            >
                                <span>{wt.topic}</span>
                                <span className="font-mono" dir="ltr">({wt.accuracy}%)</span>
                            </span>
                        ))}
                    </div>
                )}
                </ProFeatureGate>
            </section>

            {/* Custom Targeted Adaptive Practice Builder */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <Dumbbell className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            {t('pro_student.custom_drill_title')}
                            {!canCustomPractice && (
                                <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                    PRO
                                </span>
                            )}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('pro_student.custom_drill_sub')}
                        </p>
                    </div>
                    {!practiceQuota.unlimited && (
                        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200" dir="ltr">
                            {t('pro_student.practice_quota_label', {
                                used: practiceQuota.used ?? 0,
                                limit: practiceQuota.limit ?? 3,
                            })}
                        </span>
                    )}
                </div>

                <ProFeatureGate
                    allowed={canCustomPractice}
                    title={t('pro_student.custom_drill_title')}
                    description={t('pro_student.locked_custom_drill')}
                    planLabel="Student Pro"
                >
                {practiceExams.length === 0 && canCustomPractice ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('pro_student.no_practice_exams')}</p>
                ) : (
                    <form onSubmit={startCustomDrill} className="space-y-4">
                        <div className="grid sm:grid-cols-3 gap-3 items-end">
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('pro_student.select_exam')}
                                </label>
                                <select
                                    value={drillForm.data.exam_id}
                                    onChange={(e) => drillForm.setData('exam_id', e.target.value)}
                                    className={inputClass}
                                    required
                                >
                                    {practiceExams.length === 0 ? (
                                        <option value="">Adaptive Mock Assessment</option>
                                    ) : (
                                        practiceExams.map((ex) => (
                                            <option key={ex.id} value={ex.id}>
                                                {ex.title}
                                            </option>
                                        ))
                                    )}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('pro_student.difficulty_band')}
                                </label>
                                <select
                                    value={drillForm.data.difficulty_band}
                                    onChange={(e) => drillForm.setData('difficulty_band', e.target.value)}
                                    className={inputClass}
                                >
                                    <option value="adaptive">{t('pro_student.band_adaptive')}</option>
                                    <option value="easy">{t('difficulty.easy')}</option>
                                    <option value="medium">{t('difficulty.medium')}</option>
                                    <option value="hard">{t('difficulty.hard')}</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('pro_student.item_count')}
                                </label>
                                <input
                                    type="number"
                                    min={2}
                                    max={20}
                                    dir="ltr"
                                    value={drillForm.data.question_count}
                                    onChange={(e) => drillForm.setData('question_count', Number(e.target.value))}
                                    className={inputClass}
                                />
                            </div>
                        </div>

                        {topics.length > 0 && (
                            <div className="space-y-1.5">
                                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    {t('pro_student.focus_topics_optional')}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {topics.map((tp) => {
                                        const selected = (drillForm.data.topic_ids || []).includes(Number(tp.id));
                                        return (
                                            <button
                                                key={tp.id}
                                                type="button"
                                                onClick={() => toggleDrillTopic(tp.id)}
                                                className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
                                                    selected
                                                        ? 'bg-indigo-600 border-indigo-600 text-white'
                                                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                                }`}
                                            >
                                                {tp.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {Object.keys(drillForm.errors).length > 0 && (
                            <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                                {Object.values(drillForm.errors).map((err, idx) => (
                                    <div key={idx}>{err}</div>
                                ))}
                            </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={Boolean(drillForm.data.focus_mistakes_only)}
                                    onChange={(e) => drillForm.setData('focus_mistakes_only', e.target.checked)}
                                    className="rounded border-slate-300 text-indigo-600"
                                />
                                <span>{t('pro_student.focus_mistakes_only')}</span>
                            </label>

                            <button
                                type="submit"
                                disabled={drillForm.processing || !drillForm.data.exam_id}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                                <Rocket className="h-3.5 w-3.5" />
                                {t('pro_student.launch_drill_btn')}
                            </button>
                        </div>
                    </form>
                )}
                </ProFeatureGate>
            </section>

            {/* Study Goals & Personalized AI Roadmap Builder */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <Target className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                            {t('pro_student.goals_title')}
                            {!canPlanner && (
                                <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                    PRO
                                </span>
                            )}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('pro_student.goals_sub')}
                        </p>
                    </div>
                    {canPlanner && (
                        <button
                            type="button"
                            onClick={() => setShowGoalForm((v) => !v)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            {t('pro_student.new_goal_btn')}
                        </button>
                    )}
                </div>

                <ProFeatureGate
                    allowed={canPlanner}
                    title={t('pro_student.goals_title')}
                    description={t('pro_student.locked_planner')}
                    planLabel="Student Pro"
                >
                    <div className="space-y-4">
                        {(showGoalForm || !canPlanner) && (
                            <form
                                onSubmit={submitGoal}
                                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-4 space-y-3"
                            >
                                <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                                    <div className="sm:col-span-2">
                                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('pro_student.goal_title_label')}
                                        </label>
                                        <input
                                            type="text"
                                            value={goalForm.data.title}
                                            onChange={(e) => goalForm.setData('title', e.target.value)}
                                            placeholder={t('pro_student.goal_title_ph')}
                                            className={inputClass}
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('detail.topic')}
                                        </label>
                                        <select
                                            value={goalForm.data.topic_id}
                                            onChange={(e) => goalForm.setData('topic_id', e.target.value)}
                                            className={inputClass}
                                        >
                                            <option value="">{t('teacher.filter_all_topics')}</option>
                                            {topics.map((tp) => (
                                                <option key={tp.id} value={tp.id}>
                                                    {tp.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('pro_student.sim_target_theta')}
                                        </label>
                                        <input
                                            type="number"
                                            step="0.05"
                                            min={-2.5}
                                            max={3.0}
                                            dir="ltr"
                                            value={goalForm.data.target_theta}
                                            onChange={(e) => goalForm.setData('target_theta', Number(e.target.value))}
                                            className={inputClass}
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('pro_student.target_date')}
                                        </label>
                                        <input
                                            type="date"
                                            dir="ltr"
                                            value={goalForm.data.target_exam_date}
                                            onChange={(e) => goalForm.setData('target_exam_date', e.target.value)}
                                            className={inputClass}
                                        />
                                    </div>
                                </div>
                                <div className="grid sm:grid-cols-4 gap-3 items-end">
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('pro_student.weekly_hours')}
                                        </label>
                                        <input
                                            type="number"
                                            min={1}
                                            max={80}
                                            dir="ltr"
                                            value={goalForm.data.weekly_hours}
                                            onChange={(e) => goalForm.setData('weekly_hours', Number(e.target.value))}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('pro_student.daily_questions')}
                                        </label>
                                        <input
                                            type="number"
                                            min={1}
                                            max={200}
                                            dir="ltr"
                                            value={goalForm.data.daily_question_goal}
                                            onChange={(e) => goalForm.setData('daily_question_goal', Number(e.target.value))}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div className="sm:col-span-2 flex justify-end gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setShowGoalForm(false)}
                                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                        >
                                            {t('teacher.cancel')}
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={goalForm.processing}
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            {t('pro_student.save_goal_btn')}
                                        </button>
                                    </div>
                                </div>
                                {Object.keys(goalForm.errors).length > 0 && (
                                    <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                                        {Object.values(goalForm.errors).map((err, idx) => (
                                            <div key={idx}>{err}</div>
                                        ))}
                                    </div>
                                )}
                            </form>
                        )}

                        {studyGoals.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400">{t('pro_student.no_goals')}</p>
                        ) : (
                            <div className="space-y-4">
                                {studyGoals.map((goal) => (
                                    <article
                                        key={goal.id}
                                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-5 space-y-4"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                                                        {goal.title}
                                                    </h3>
                                                    {goal.topic && (
                                                        <span
                                                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                                            style={{
                                                                backgroundColor: `${goal.topic.color}18`,
                                                                color: goal.topic.color,
                                                            }}
                                                        >
                                                            {goal.topic.name}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                                                    <span
                                                        className="inline-flex items-center gap-1 font-mono font-bold text-indigo-600 dark:text-indigo-400"
                                                        dir="ltr"
                                                    >
                                                        <Compass className="h-3.5 w-3.5" />
                                                        Target θ={goal.target_theta} ({goal.target_score}%)
                                                    </span>
                                                    <span>· {goal.weekly_hours}h/wk</span>
                                                    <span>· {goal.daily_question_goal} Q/day</span>
                                                    {goal.target_exam_date && (
                                                        <span className="inline-flex items-center gap-1">
                                                            <Calendar className="h-3.5 w-3.5" />
                                                            {goal.target_exam_date}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    disabled={generatingGoalId === goal.id}
                                                    onClick={() => generateRoadmap(goal.id)}
                                                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-50 cursor-pointer"
                                                >
                                                    <Sparkles className="h-3.5 w-3.5" />
                                                    {generatingGoalId === goal.id
                                                        ? t('ai_summary.generating')
                                                        : t('pro_student.generate_roadmap_btn')}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        const ok = await confirm({
                                                            title: t('confirm.delete_title'),
                                                            message: t('pro_student.delete_goal_confirm', {
                                                                title: goal.title,
                                                            }),
                                                            tone: 'danger',
                                                        });
                                                        if (ok) {
                                                            router.delete(`/student/study-goals/${goal.id}`, {
                                                                preserveScroll: true,
                                                            });
                                                        }
                                                    }}
                                                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        </div>

                                        {goal.ai_roadmap && (
                                            <div className="rounded-xl border border-violet-200 dark:border-violet-800/60 bg-white dark:bg-slate-900 p-4 space-y-3">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2 text-xs font-bold text-violet-700 dark:text-violet-300">
                                                        <Bot className="h-4 w-4" />
                                                        <span>{goal.ai_roadmap.summary}</span>
                                                    </div>
                                                    {goal.ai_roadmap.provider && (
                                                        <span className="rounded-full bg-violet-100 dark:bg-violet-900/50 px-2 py-0.5 text-[10px] font-mono text-violet-700 dark:text-violet-300">
                                                            {goal.ai_roadmap.provider}
                                                        </span>
                                                    )}
                                                </div>

                                                {goal.ai_roadmap.readiness_note && (
                                                    <p className="text-xs text-slate-600 dark:text-slate-300">
                                                        {goal.ai_roadmap.readiness_note}
                                                    </p>
                                                )}

                                                {Array.isArray(goal.ai_roadmap.weekly_plan) &&
                                                    goal.ai_roadmap.weekly_plan.length > 0 && (
                                                        <div className="grid md:grid-cols-3 gap-3 pt-1">
                                                            {goal.ai_roadmap.weekly_plan.map((wk, idx) => (
                                                                <div
                                                                    key={idx}
                                                                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3 space-y-1.5"
                                                                >
                                                                    <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                                                                        {t('pro_student.week_n', { n: wk.week ?? idx + 1 })}
                                                                        {wk.focus ? ` — ${wk.focus}` : ''}
                                                                    </div>
                                                                    <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-200 list-disc ps-4">
                                                                        {(wk.tasks || []).map((task, ti) => (
                                                                            <li key={ti}>{task}</li>
                                                                        ))}
                                                                    </ul>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                            </div>
                                        )}
                                    </article>
                                ))}
                            </div>
                        )}
                    </div>
                </ProFeatureGate>
            </section>
        </div>
    );
}
