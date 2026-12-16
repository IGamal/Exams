import { Image as ImageIcon, Plus, Trash2, Volume2 } from 'lucide-react';
import { usePreferences } from '../Contexts/PreferencesContext';
import RichTextRenderer from './RichTextRenderer';

export function buildEmptyQuestionData(defaultTopicId = '', adaptiveMode = 'irt_3pl') {
    return {
        topic_id: defaultTopicId,
        question_type: 'mcq',
        stem: '',
        code_snippet: '',
        image: null,
        remove_image: false,
        audio: null,
        remove_audio: false,
        option_a: '',
        option_b: '',
        option_c: '',
        option_d: '',
        correct_option: 'a',
        correct_options: ['a'],
        expected_number: '',
        numeric_tolerance: 0,
        numeric_unit: '',
        accepted_answers: '',
        case_sensitive: false,
        ordering_items: ['', '', ''],
        matching_pairs: [
            { left: '', right: '' },
            { left: '', right: '' },
            { left: '', right: '' },
        ],
        essay_rubric: '',
        essay_max_points: 10,
        essay_pass_threshold: 60,
        essay_sample_answer: '',
        explanation: '',
        hint: '',
        difficulty: 0.0,
        discrimination: 1.4,
        guessing: adaptiveMode === 'irt_2pl' ? 0.0 : 0.25,
        is_active: true,
    };
}

export function mapQuestionToFormData(q) {
    const type = q.question_type ?? 'mcq';
    const byId = Object.fromEntries((q.options || []).map((o) => [o.id, o.text]));
    const parsedCorrect = String(q.correct_option || 'a')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    const config = q.answer_config || {};

    return {
        topic_id: q.topic_id ?? '',
        question_type: type,
        stem: q.stem ?? '',
        code_snippet: q.code_snippet ?? '',
        image: null,
        remove_image: false,
        audio: null,
        remove_audio: false,
        option_a: byId.a ?? '',
        option_b: byId.b ?? '',
        option_c: byId.c ?? '',
        option_d: byId.d ?? '',
        correct_option: q.correct_option ?? 'a',
        correct_options: parsedCorrect.length > 0 ? parsedCorrect : ['a'],
        expected_number: config.expected_number !== undefined ? String(config.expected_number) : (type === 'numeric' ? String(q.correct_option ?? '') : ''),
        numeric_tolerance: config.tolerance ?? 0,
        numeric_unit: config.unit ?? '',
        accepted_answers: Array.isArray(config.accepted_answers)
            ? config.accepted_answers.join(' | ')
            : (type === 'short_answer' ? String(q.correct_option ?? '') : ''),
        case_sensitive: Boolean(config.case_sensitive ?? false),
        ordering_items:
            type === 'ordering' && Array.isArray(q.options) && q.options.length > 0
                ? q.options.map((o) => o.text)
                : ['', '', ''],
        matching_pairs:
            type === 'matching' && Array.isArray(config.pairs) && config.pairs.length > 0
                ? config.pairs.map((p) => ({ left: p.left ?? '', right: p.right ?? '' }))
                : [
                      { left: '', right: '' },
                      { left: '', right: '' },
                      { left: '', right: '' },
                  ],
        essay_rubric: config.rubric ?? '',
        essay_max_points: config.max_points ?? 10,
        essay_pass_threshold: config.pass_threshold_percent ?? 60,
        essay_sample_answer: config.sample_answer ?? '',
        explanation: q.explanation ?? '',
        hint: q.hint ?? '',
        difficulty: q.difficulty ?? 0.0,
        discrimination: q.discrimination ?? 1.4,
        guessing: q.guessing ?? 0.25,
        is_active: Boolean(q.is_active ?? true),
    };
}

export default function QuestionAuthorFields({
    data,
    onChange,
    topics = [],
    adaptiveMode = 'irt_3pl',
    imagePreview = null,
    onImagePreviewChange = null,
    audioPreview = null,
    onAudioPreviewChange = null,
    showMediaUploads = true,
    errors = {},
    idPrefix = 'q',
}) {
    const { t } = usePreferences();
    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none';

    const updateField = (key, value) => {
        onChange((prev) => ({ ...prev, [key]: value }));
    };

    const handleTypeChange = (nextType) => {
        onChange((prev) => {
            const updates = { ...prev, question_type: nextType };
            if (nextType === 'true_false') {
                if (!prev.option_a) updates.option_a = 'True';
                if (!prev.option_b) updates.option_b = 'False';
                const single = String(prev.correct_option || 'a').startsWith('b') ? 'b' : 'a';
                updates.correct_option = single;
                updates.correct_options = [single];
                updates.guessing = adaptiveMode === 'irt_2pl' ? 0.0 : 0.5;
            } else if (nextType === 'multi_select') {
                const list = String(prev.correct_option || 'a')
                    .split(',')
                    .map((s) => s.trim())
                    .filter((s) => ['a', 'b', 'c', 'd'].includes(s));
                updates.correct_options = list.length > 0 ? list : ['a'];
                updates.correct_option = updates.correct_options.join(',');
            } else if (nextType === 'mcq') {
                const first = String(prev.correct_option || 'a').split(',')[0]?.trim();
                const valid = ['a', 'b', 'c', 'd'].includes(first) ? first : 'a';
                updates.correct_option = valid;
                updates.correct_options = [valid];
                updates.guessing = adaptiveMode === 'irt_2pl' ? 0.0 : 0.25;
            } else {
                updates.guessing = 0.0;
            }
            return updates;
        });
    };

    const toggleMultiOption = (optId) => {
        onChange((prev) => {
            const current = Array.isArray(prev.correct_options) ? prev.correct_options : [];
            const next = current.includes(optId)
                ? current.filter((id) => id !== optId)
                : [...current, optId];
            const normalized = next.length > 0 ? [...next].sort() : [optId];
            return {
                ...prev,
                correct_options: normalized,
                correct_option: normalized.join(','),
            };
        });
    };

    const type = data.question_type || 'mcq';

    return (
        <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
                <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        {t('detail.topic')}
                    </label>
                    <select
                        value={data.topic_id}
                        onChange={(e) => updateField('topic_id', e.target.value)}
                        className={inputClass}
                    >
                        <option value="">{t('dash.general')}</option>
                        {topics.map((topic) => (
                            <option key={topic.id} value={topic.id}>
                                {topic.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        {t('qtype.label')}
                    </label>
                    <select
                        value={type}
                        onChange={(e) => handleTypeChange(e.target.value)}
                        className={inputClass}
                    >
                        <option value="mcq">{t('qtype.mcq')}</option>
                        <option value="true_false">{t('qtype.true_false')}</option>
                        <option value="multi_select">{t('qtype.multi_select')}</option>
                        <option value="numeric">{t('qtype.numeric')}</option>
                        <option value="short_answer">{t('qtype.short_answer')}</option>
                        <option value="ordering">{t('qtype.ordering')}</option>
                        <option value="matching">{t('qtype.matching')}</option>
                        <option value="essay">{t('qtype.essay')}</option>
                    </select>
                </div>
            </div>

            <div>
                <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {t('detail.stem')}
                    </label>
                    <span className="text-[10px] font-mono text-slate-400">
                        {t('question.latex_hint')}
                    </span>
                </div>
                <textarea
                    rows={3}
                    value={data.stem}
                    onChange={(e) => updateField('stem', e.target.value)}
                    className={inputClass}
                    placeholder={t('detail.stem_placeholder')}
                    required
                />
                {data.stem && data.stem.includes('$') && (
                    <div className="mt-2 rounded-xl border border-indigo-200/70 dark:border-indigo-800/50 bg-indigo-50/40 dark:bg-indigo-950/30 px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100">
                        <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400 block mb-0.5">
                            {t('question.math_preview')}
                        </span>
                        <RichTextRenderer text={data.stem} />
                    </div>
                )}
                {errors.stem && <p className="text-xs text-rose-600 mt-1">{errors.stem}</p>}
            </div>

            <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t('question.code_snippet')} ({t('question.optional')})
                </label>
                <textarea
                    rows={3}
                    dir="ltr"
                    value={data.code_snippet ?? ''}
                    onChange={(e) => updateField('code_snippet', e.target.value)}
                    className={`${inputClass} font-mono text-xs`}
                    placeholder="// Optional code block, SQL query, or algorithm snippet..."
                />
            </div>

            {showMediaUploads && (
                <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('question.image_label')}
                        </label>
                        <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer">
                                <ImageIcon className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                <span>{t('question.choose_image')}</span>
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0] ?? null;
                                        onChange((prev) => ({
                                            ...prev,
                                            image: file,
                                            remove_image: false,
                                        }));
                                        if (file && onImagePreviewChange) {
                                            onImagePreviewChange(URL.createObjectURL(file));
                                        }
                                    }}
                                />
                            </label>
                            {imagePreview && (
                                <div className="flex items-center gap-2">
                                    <img
                                        src={imagePreview}
                                        alt="Preview"
                                        className="h-11 w-11 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onImagePreviewChange?.(null);
                                            onChange((prev) => ({
                                                ...prev,
                                                image: null,
                                                remove_image: true,
                                            }));
                                        }}
                                        className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                                    >
                                        {t('question.remove_image')}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('question.audio_label')}
                        </label>
                        <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer">
                                <Volume2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                <span>{t('question.choose_audio')}</span>
                                <input
                                    type="file"
                                    accept="audio/*"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0] ?? null;
                                        onChange((prev) => ({
                                            ...prev,
                                            audio: file,
                                            remove_audio: false,
                                        }));
                                        if (file && onAudioPreviewChange) {
                                            onAudioPreviewChange(URL.createObjectURL(file));
                                        }
                                    }}
                                />
                            </label>
                            {audioPreview && (
                                <div className="flex items-center gap-2">
                                    <audio controls src={audioPreview} className="h-8 max-w-[170px]" />
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onAudioPreviewChange?.(null);
                                            onChange((prev) => ({
                                                ...prev,
                                                audio: null,
                                                remove_audio: true,
                                            }));
                                        }}
                                        className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                                    >
                                        {t('question.remove_audio')}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Answer Editor by Question Type */}
            {type === 'numeric' ? (
                <div className="grid sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 p-4">
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('qtype.expected_number')}
                        </label>
                        <input
                            type="number"
                            step="any"
                            dir="ltr"
                            value={data.expected_number ?? ''}
                            onChange={(e) => updateField('expected_number', e.target.value)}
                            className={inputClass}
                            placeholder="42.5"
                            required
                        />
                        {errors.expected_number && (
                            <p className="text-xs text-rose-600 mt-1">{errors.expected_number}</p>
                        )}
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('qtype.tolerance')}
                        </label>
                        <input
                            type="number"
                            step="any"
                            min="0"
                            dir="ltr"
                            value={data.numeric_tolerance ?? 0}
                            onChange={(e) => updateField('numeric_tolerance', e.target.value)}
                            className={inputClass}
                            placeholder="0.01"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('qtype.unit_optional')}
                        </label>
                        <input
                            type="text"
                            value={data.numeric_unit ?? ''}
                            onChange={(e) => updateField('numeric_unit', e.target.value)}
                            className={inputClass}
                            placeholder="ms / m/s / %"
                        />
                    </div>
                </div>
            ) : type === 'short_answer' ? (
                <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 p-4">
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('qtype.accepted_answers_label')}
                        </label>
                        <input
                            type="text"
                            value={data.accepted_answers ?? ''}
                            onChange={(e) => updateField('accepted_answers', e.target.value)}
                            className={inputClass}
                            placeholder={t('qtype.accepted_answers_placeholder')}
                            required
                        />
                        {errors.accepted_answers && (
                            <p className="text-xs text-rose-600 mt-1">{errors.accepted_answers}</p>
                        )}
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={Boolean(data.case_sensitive)}
                            onChange={(e) => updateField('case_sensitive', e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                        />
                        {t('qtype.case_sensitive')}
                    </label>
                </div>
            ) : type === 'ordering' ? (
                <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {t('qtype.ordering_author_hint')}
                        </span>
                        {(data.ordering_items ?? []).length < 8 && (
                            <button
                                type="button"
                                onClick={() =>
                                    updateField('ordering_items', [...(data.ordering_items ?? []), ''])
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-700 px-2.5 py-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                            >
                                <Plus className="h-3 w-3" />
                                {t('qtype.add_step')}
                            </button>
                        )}
                    </div>
                    <div className="space-y-2">
                        {(data.ordering_items ?? []).map((itemText, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                                <span className="h-7 w-7 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                    {idx + 1}
                                </span>
                                <input
                                    type="text"
                                    value={itemText}
                                    onChange={(e) => {
                                        const next = [...(data.ordering_items ?? [])];
                                        next[idx] = e.target.value;
                                        updateField('ordering_items', next);
                                    }}
                                    className={inputClass}
                                    placeholder={t('qtype.step_placeholder', { n: idx + 1 })}
                                    required
                                />
                                {(data.ordering_items ?? []).length > 2 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const next = (data.ordering_items ?? []).filter((_, i) => i !== idx);
                                            updateField('ordering_items', next);
                                        }}
                                        className="rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                    {errors.ordering_items && (
                        <p className="text-xs text-rose-600">{errors.ordering_items}</p>
                    )}
                </div>
            ) : type === 'matching' ? (
                <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {t('qtype.matching_author_hint')}
                        </span>
                        {(data.matching_pairs ?? []).length < 8 && (
                            <button
                                type="button"
                                onClick={() =>
                                    updateField('matching_pairs', [
                                        ...(data.matching_pairs ?? []),
                                        { left: '', right: '' },
                                    ])
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-700 px-2.5 py-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                            >
                                <Plus className="h-3 w-3" />
                                {t('qtype.add_pair')}
                            </button>
                        )}
                    </div>
                    <div className="space-y-2">
                        {(data.matching_pairs ?? []).map((pair, idx) => (
                            <div key={idx} className="grid sm:grid-cols-12 gap-2 items-center">
                                <div className="sm:col-span-5">
                                    <input
                                        type="text"
                                        value={pair.left}
                                        onChange={(e) => {
                                            const next = [...(data.matching_pairs ?? [])];
                                            next[idx] = { ...next[idx], left: e.target.value };
                                            updateField('matching_pairs', next);
                                        }}
                                        className={inputClass}
                                        placeholder={t('qtype.left_prompt', { n: idx + 1 })}
                                        required
                                    />
                                </div>
                                <div className="sm:col-span-6">
                                    <input
                                        type="text"
                                        value={pair.right}
                                        onChange={(e) => {
                                            const next = [...(data.matching_pairs ?? [])];
                                            next[idx] = { ...next[idx], right: e.target.value };
                                            updateField('matching_pairs', next);
                                        }}
                                        className={inputClass}
                                        placeholder={t('qtype.right_match', { n: idx + 1 })}
                                        required
                                    />
                                </div>
                                <div className="sm:col-span-1 flex justify-end">
                                    {(data.matching_pairs ?? []).length > 2 && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const next = (data.matching_pairs ?? []).filter((_, i) => i !== idx);
                                                updateField('matching_pairs', next);
                                            }}
                                            className="rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                    {errors.matching_pairs && (
                        <p className="text-xs text-rose-600">{errors.matching_pairs}</p>
                    )}
                </div>
            ) : type === 'essay' ? (
                <div className="space-y-3 rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4">
                    <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                        {t('qtype.essay_author_hint')}
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('qtype.essay_max_points')}
                            </label>
                            <input
                                type="number"
                                min="1"
                                max="100"
                                step="0.5"
                                dir="ltr"
                                value={data.essay_max_points ?? 10}
                                onChange={(e) => updateField('essay_max_points', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('qtype.essay_pass_threshold')} (%)
                            </label>
                            <input
                                type="number"
                                min="1"
                                max="100"
                                dir="ltr"
                                value={data.essay_pass_threshold ?? 60}
                                onChange={(e) => updateField('essay_pass_threshold', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('qtype.essay_rubric_label')}
                        </label>
                        <textarea
                            rows={3}
                            value={data.essay_rubric ?? ''}
                            onChange={(e) => updateField('essay_rubric', e.target.value)}
                            className={inputClass}
                            placeholder={t('qtype.essay_rubric_placeholder')}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('qtype.essay_sample_answer')} ({t('question.optional')})
                        </label>
                        <textarea
                            rows={2}
                            value={data.essay_sample_answer ?? ''}
                            onChange={(e) => updateField('essay_sample_answer', e.target.value)}
                            className={inputClass}
                            placeholder={t('qtype.essay_sample_placeholder')}
                        />
                    </div>
                </div>
            ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                    {(type === 'true_false' ? ['a', 'b'] : ['a', 'b', 'c', 'd']).map((optId) => {
                        const isMulti = type === 'multi_select';
                        const checked = isMulti
                            ? (data.correct_options || []).includes(optId)
                            : data.correct_option === optId;

                        return (
                            <div key={optId}>
                                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    <label htmlFor={`${idPrefix}_opt_${optId}`}>
                                        {t('detail.option', { letter: optId.toUpperCase() })}
                                    </label>
                                    <label className="inline-flex items-center gap-1 font-normal cursor-pointer">
                                        <input
                                            type={isMulti ? 'checkbox' : 'radio'}
                                            name={isMulti ? `${idPrefix}_multi_${optId}` : `${idPrefix}_correct`}
                                            checked={checked}
                                            onChange={() => {
                                                if (isMulti) {
                                                    toggleMultiOption(optId);
                                                } else {
                                                    onChange((prev) => ({
                                                        ...prev,
                                                        correct_option: optId,
                                                        correct_options: [optId],
                                                    }));
                                                }
                                            }}
                                            className="text-indigo-600"
                                        />
                                        {t('results.correct')}
                                    </label>
                                </div>
                                <input
                                    id={`${idPrefix}_opt_${optId}`}
                                    type="text"
                                    value={data[`option_${optId}`] ?? ''}
                                    onChange={(e) => updateField(`option_${optId}`, e.target.value)}
                                    className={inputClass}
                                    required
                                />
                            </div>
                        );
                    })}
                </div>
            )}

            <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t('detail.explanation_label')}
                </label>
                <textarea
                    rows={2}
                    value={data.explanation ?? ''}
                    onChange={(e) => updateField('explanation', e.target.value)}
                    className={inputClass}
                    placeholder={t('detail.explanation_placeholder')}
                />
            </div>

            <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t('question.hint_label')} ({t('question.optional')})
                </label>
                <input
                    type="text"
                    value={data.hint ?? ''}
                    onChange={(e) => updateField('hint', e.target.value)}
                    className={inputClass}
                    placeholder={t('question.hint_placeholder')}
                />
            </div>
        </div>
    );
}
