import { Compass, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { useToast } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';

const PRESETS = [
    {
        id: 'quiz',
        titleKey: 'studio.preset_quiz',
        descKey: 'studio.preset_quiz_desc',
        icon: Zap,
        tone: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15',
        values: {
            adaptive_mode: 'irt_3pl',
            selection_strategy: 'deterministic',
            min_questions: 5,
            max_questions: 10,
            target_se: 0.55,
            time_limit_minutes: 15,
            show_feedback_immediately: true,
            practice_enabled: true,
            proctoring_enabled: false,
            require_fullscreen: false,
            shuffle_options: false,
        },
    },
    {
        id: 'placement',
        titleKey: 'studio.preset_placement',
        descKey: 'studio.preset_placement_desc',
        icon: Compass,
        tone: 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-500/15',
        values: {
            adaptive_mode: 'irt_3pl',
            selection_strategy: 'randomesque',
            randomesque_k: 3,
            min_questions: 10,
            max_questions: 25,
            target_se: 0.35,
            time_limit_minutes: 45,
            show_feedback_immediately: false,
            practice_enabled: false,
            proctoring_enabled: false,
            require_fullscreen: false,
            shuffle_options: true,
        },
    },
    {
        id: 'proctored',
        titleKey: 'studio.preset_proctored',
        descKey: 'studio.preset_proctored_desc',
        icon: ShieldCheck,
        tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15',
        values: {
            adaptive_mode: 'irt_3pl',
            selection_strategy: 'randomesque',
            randomesque_k: 3,
            min_questions: 8,
            max_questions: 20,
            target_se: 0.4,
            time_limit_minutes: 30,
            show_feedback_immediately: false,
            practice_enabled: false,
            proctoring_enabled: true,
            require_fullscreen: true,
            max_violations: 3,
            shuffle_options: true,
        },
    },
];

export default function ExamPresetsBar({ onApply }) {
    const { t } = usePreferences();
    const toast = useToast();

    const applyPreset = (preset) => {
        onApply(preset.values);
        toast.info(t('studio.preset_applied_toast', { preset: t(preset.titleKey) }));
    };

    return (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>{t('studio.presets_label')}</span>
            </div>

            <div className="grid sm:grid-cols-3 gap-2.5">
                {PRESETS.map((preset) => {
                    const Icon = preset.icon;
                    return (
                        <button
                            key={preset.id}
                            type="button"
                            onClick={() => applyPreset(preset)}
                            className="text-start rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-xs transition-all cursor-pointer flex items-start gap-2.5"
                        >
                            <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg shrink-0 ${preset.tone}`}>
                                <Icon className="h-4 w-4" />
                            </span>
                            <span className="min-w-0">
                                <span className="block text-xs font-bold text-slate-900 dark:text-white">
                                    {t(preset.titleKey)}
                                </span>
                                <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                    {t(preset.descKey)}
                                </span>
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
