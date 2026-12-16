import { Link, router, useForm } from '@inertiajs/react';
import { AlertTriangle, Edit3, Plus, Save, Search, Share2, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';
import IccCurvePreview from '../IccCurvePreview';
import QuestionAuthorFields, {
    buildEmptyQuestionData,
    mapQuestionToFormData,
} from '../QuestionAuthorFields';
import RichTextRenderer from '../RichTextRenderer';
import AiQuestionGeneratorModal from './AiQuestionGeneratorModal';
import QuestionImportModal from './QuestionImportModal';

export default function QuestionBankTab({ exams = [], topics = [], questionBank = [] }) {
    const { t } = usePreferences();
    const confirm = useConfirm();

    const [searchQuery, setSearchQuery] = useState('');
    const [examFilter, setExamFilter] = useState('all');
    const [topicFilter, setTopicFilter] = useState('all');
    const [difficultyFilter, setDifficultyFilter] = useState('all');
    const [activeFilter, setActiveFilter] = useState('all');
    const [sharedOnly, setSharedOnly] = useState(false);

    const [showAuthorForm, setShowAuthorForm] = useState(false);
    const [showImport, setShowImport] = useState(false);
    const [showAiModal, setShowAiModal] = useState(false);
    const [editingQuestion, setEditingQuestion] = useState(null);
    const [targetExamId, setTargetExamId] = useState(String(exams[0]?.id ?? ''));
    const [imagePreview, setImagePreview] = useState(null);
    const [audioPreview, setAudioPreview] = useState(null);

    const qForm = useForm(
        buildEmptyQuestionData('', exams[0]?.adaptive_mode ?? 'irt_3pl')
    );

    const selectedExamObj = exams.find((ex) => String(ex.id) === String(targetExamId));

    const filteredQuestions = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return questionBank.filter((item) => {
            const matchesExam = examFilter === 'all' || String(item.exam_id) === examFilter;
            const matchesTopic = topicFilter === 'all' || String(item.topic_id ?? '') === topicFilter;
            const matchesDiff = difficultyFilter === 'all' || item.difficulty_label === difficultyFilter;
            const matchesActive =
                activeFilter === 'all' ||
                (activeFilter === 'active' ? item.is_active : !item.is_active);
            const matchesShared = !sharedOnly || Boolean(item.is_shared);
            const matchesSearch =
                !q ||
                item.stem.toLowerCase().includes(q) ||
                (item.exam?.title ?? '').toLowerCase().includes(q) ||
                (item.topic?.name ?? '').toLowerCase().includes(q);
            return matchesExam && matchesTopic && matchesDiff && matchesActive && matchesShared && matchesSearch;
        });
    }, [questionBank, searchQuery, examFilter, topicFilter, difficultyFilter, activeFilter, sharedOnly]);

    const openNewQuestion = () => {
        const defaultExam = exams[0];
        setEditingQuestion(null);
        setTargetExamId(String(defaultExam?.id ?? ''));
        setImagePreview(null);
        setAudioPreview(null);
        qForm.setData(
            buildEmptyQuestionData(defaultExam?.topic_id ?? '', defaultExam?.adaptive_mode ?? 'irt_3pl')
        );
        setShowImport(false);
        setShowAuthorForm(true);
    };

    const openEditQuestion = (item) => {
        setEditingQuestion(item);
        setTargetExamId(String(item.exam_id));
        setImagePreview(item.image_url ?? null);
        setAudioPreview(item.audio_url ?? null);
        qForm.setData(mapQuestionToFormData(item));
        setShowImport(false);
        setShowAuthorForm(true);
    };

    const submitQuestion = (e) => {
        e.preventDefault();
        if (!targetExamId) return;

        if (editingQuestion) {
            qForm.transform((formData) => ({
                ...formData,
                _method: 'put',
            }));
            qForm.post(`/studio/exams/${editingQuestion.exam_id}/questions/${editingQuestion.id}`, {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setShowAuthorForm(false);
                    setEditingQuestion(null);
                },
            });
        } else {
            qForm.transform((formData) => formData);
            qForm.post(`/studio/exams/${targetExamId}/questions`, {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setShowAuthorForm(false);
                },
            });
        }
    };

    const deleteQuestion = async (item) => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('detail.delete_q_confirm'),
            tone: 'danger',
        });
        if (ok) {
            router.delete(`/studio/exams/${item.exam_id}/questions/${item.id}`, {
                preserveScroll: true,
            });
        }
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none';

    return (
        <div className="space-y-5">
            {/* Action & Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                    <div className="relative flex-1 min-w-[200px] max-w-xs">
                        <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={t('teacher.qbank_search')}
                            className={`${inputClass} ps-9`}
                        />
                    </div>
                    <select
                        value={examFilter}
                        onChange={(e) => setExamFilter(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                        <option value="all">{t('teacher.filter_all_exams')}</option>
                        {exams.map((ex) => (
                            <option key={ex.id} value={String(ex.id)}>
                                {ex.title}
                            </option>
                        ))}
                    </select>
                    <select
                        value={topicFilter}
                        onChange={(e) => setTopicFilter(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                        <option value="all">{t('teacher.filter_all_topics')}</option>
                        {topics.map((topic) => (
                            <option key={topic.id} value={String(topic.id)}>
                                {topic.name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={difficultyFilter}
                        onChange={(e) => setDifficultyFilter(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                        <option value="all">{t('teacher.filter_all_difficulties')}</option>
                        {['Foundational', 'Intermediate', 'Advanced', 'Expert'].map((lvl) => (
                            <option key={lvl} value={lvl}>
                                {t(`difficulty.${lvl}`)}
                            </option>
                        ))}
                    </select>
                    <select
                        value={activeFilter}
                        onChange={(e) => setActiveFilter(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                        <option value="all">{t('teacher.filter_all')}</option>
                        <option value="active">{t('detail.active')}</option>
                        <option value="inactive">{t('detail.inactive')}</option>
                    </select>
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={sharedOnly}
                            onChange={(e) => setSharedOnly(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                        />
                        <span>{t('collab.shared_only')}</span>
                    </label>
                </div>

                {exams.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setShowAiModal(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 dark:border-violet-700/60 bg-violet-50/80 dark:bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25 cursor-pointer"
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            {t('ai.trigger_btn')}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setShowAuthorForm(false);
                                setShowImport((prev) => !prev);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                            <Upload className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            {t('teacher.bulk_import_btn')}
                        </button>
                        <button
                            type="button"
                            onClick={openNewQuestion}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            {t('detail.add_item')}
                        </button>
                    </div>
                )}
            </div>

            {showImport && (
                <QuestionImportModal
                    exams={exams}
                    initialExamId={examFilter !== 'all' ? examFilter : exams[0]?.id}
                    onClose={() => setShowImport(false)}
                />
            )}

            {showAuthorForm && (
                <form
                    onSubmit={submitQuestion}
                    className="grid lg:grid-cols-12 gap-6 rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm"
                >
                    <div className="lg:col-span-7 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                {editingQuestion ? t('detail.tab_author_edit') : t('detail.tab_author_new')}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowAuthorForm(false)}
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('dash.col_exam')}
                            </label>
                            <select
                                value={targetExamId}
                                disabled={Boolean(editingQuestion)}
                                onChange={(e) => setTargetExamId(e.target.value)}
                                className={inputClass}
                            >
                                {exams.map((ex) => (
                                    <option key={ex.id} value={ex.id}>
                                        {ex.title}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <QuestionAuthorFields
                            data={qForm.data}
                            onChange={(updater) =>
                                qForm.setData(
                                    typeof updater === 'function' ? updater(qForm.data) : updater
                                )
                            }
                            topics={topics}
                            adaptiveMode={selectedExamObj?.adaptive_mode ?? 'irt_3pl'}
                            imagePreview={imagePreview}
                            onImagePreviewChange={setImagePreview}
                            audioPreview={audioPreview}
                            onAudioPreviewChange={setAudioPreview}
                            showMediaUploads={true}
                            errors={qForm.errors}
                            idPrefix="qbank_author"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={qForm.data.is_active}
                                    onChange={(e) => qForm.setData('is_active', e.target.checked)}
                                    className="rounded border-slate-300 text-indigo-600"
                                />
                                {t('detail.is_active')}
                            </label>

                            <button
                                type="submit"
                                disabled={qForm.processing}
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                            >
                                <Save className="h-4 w-4" />
                                {editingQuestion ? t('detail.save_question') : t('detail.create_question')}
                            </button>
                        </div>
                    </div>

                    <div className="lg:col-span-5 space-y-4">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-4">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                                {t('detail.irt_calibration')}
                            </h4>

                            <div>
                                <div className="flex justify-between text-xs mb-1">
                                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                                        {t('detail.difficulty_b')}
                                    </span>
                                    <span className="font-mono text-indigo-700 dark:text-indigo-300">
                                        {Number(qForm.data.difficulty).toFixed(2)}
                                    </span>
                                </div>
                                <input
                                    type="range"
                                    min="-3"
                                    max="3"
                                    step="0.05"
                                    value={qForm.data.difficulty}
                                    onChange={(e) => qForm.setData('difficulty', parseFloat(e.target.value))}
                                    className="w-full accent-indigo-600"
                                />
                            </div>

                            <div>
                                <div className="flex justify-between text-xs mb-1">
                                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                                        {t('detail.discrimination_a')}
                                    </span>
                                    <span className="font-mono text-indigo-700 dark:text-indigo-300">
                                        {Number(qForm.data.discrimination).toFixed(2)}
                                    </span>
                                </div>
                                <input
                                    type="range"
                                    min="0.4"
                                    max="2.5"
                                    step="0.05"
                                    value={qForm.data.discrimination}
                                    onChange={(e) => qForm.setData('discrimination', parseFloat(e.target.value))}
                                    className="w-full accent-indigo-600"
                                />
                            </div>

                            <div>
                                <div className="flex justify-between text-xs mb-1">
                                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                                        {t('detail.guessing_c')}
                                    </span>
                                    <span className="font-mono text-indigo-700 dark:text-indigo-300">
                                        {selectedExamObj?.adaptive_mode === 'irt_2pl'
                                            ? '0.00 (2PL)'
                                            : Number(qForm.data.guessing).toFixed(2)}
                                    </span>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max="0.35"
                                    step="0.01"
                                    disabled={selectedExamObj?.adaptive_mode === 'irt_2pl'}
                                    value={qForm.data.guessing}
                                    onChange={(e) => qForm.setData('guessing', parseFloat(e.target.value))}
                                    className="w-full accent-indigo-600 disabled:opacity-40"
                                />
                            </div>
                        </div>

                        <IccCurvePreview
                            difficulty={qForm.data.difficulty}
                            discrimination={qForm.data.discrimination}
                            guessing={qForm.data.guessing}
                            mode={selectedExamObj?.adaptive_mode ?? 'irt_3pl'}
                        />
                    </div>
                </form>
            )}

            {/* Question List */}
            {filteredQuestions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    {t('teacher.qbank_empty')}
                </div>
            ) : (
                <div className="space-y-3">
                    {filteredQuestions.map((item) => (
                        <div
                            key={item.id}
                            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                            <div className="space-y-2 flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                        {item.exam?.title}
                                    </span>
                                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                        {t(`qtype.${item.question_type ?? 'mcq'}`)}
                                    </span>
                                    <span className="rounded-md bg-indigo-50 dark:bg-indigo-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                                        b = {item.difficulty >= 0 ? `+${item.difficulty}` : item.difficulty} ·{' '}
                                        {t(`difficulty.${item.difficulty_label}`)}
                                    </span>
                                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                        a = {item.discrimination} · c = {item.guessing}
                                    </span>
                                    {item.topic && (
                                        <span
                                            className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                                            style={{
                                                backgroundColor: `${item.topic.color}18`,
                                                color: item.topic.color,
                                            }}
                                        >
                                            {item.topic.name}
                                        </span>
                                    )}
                                    {item.is_shared && (
                                        <span className="rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-700/60 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                            {t('collab.shared_badge')}
                                        </span>
                                    )}
                                    {!item.is_active && (
                                        <span className="rounded bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 uppercase">
                                            {t('detail.inactive')}
                                        </span>
                                    )}
                                    {(item.open_reports_count ?? 0) > 0 && (
                                        <Link
                                            href="/teacher/reports"
                                            className="inline-flex items-center gap-1 rounded bg-rose-100 dark:bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300"
                                        >
                                            <AlertTriangle className="h-3 w-3" />
                                            {t('reports.open_badge', { count: item.open_reports_count })}
                                        </Link>
                                    )}
                                </div>
                                <RichTextRenderer
                                    text={item.stem}
                                    className="text-sm font-semibold text-slate-900 dark:text-white"
                                />
                                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                                    <span>
                                        {t('detail.correct_option')}:{' '}
                                        <strong>{item.correct_display || String(item.correct_option ?? '').toUpperCase()}</strong>
                                    </span>
                                    <span>
                                        {t('detail.empirical_p', {
                                            p: item.empirical_p !== null ? item.empirical_p : '—',
                                        })}{' '}
                                        ({t('detail.responses', { count: item.responses_count })})
                                    </span>
                                    <span>
                                        {t('teacher.exposure_count', { count: item.exposure_count })}
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {item.can_edit !== false && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                router.patch(
                                                    `/studio/questions/${item.id}/toggle-shared`,
                                                    {},
                                                    { preserveScroll: true }
                                                )
                                            }
                                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                                item.is_shared
                                                    ? 'border-emerald-200 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                            }`}
                                        >
                                            <Share2 className="h-3.5 w-3.5" />
                                            {item.is_shared ? t('collab.shared_badge') : t('collab.share_btn')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => openEditQuestion(item)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                        >
                                            <Edit3 className="h-3.5 w-3.5" />
                                            {t('teacher.edit_question')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => deleteQuestion(item)}
                                            title={t('detail.delete_q_confirm')}
                                            aria-label={t('detail.delete_q_confirm')}
                                            className="inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-800/60 min-h-[34px] min-w-[34px] px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {showAiModal && exams[0] && (
                <AiQuestionGeneratorModal
                    examId={Number(examFilter !== 'all' ? examFilter : exams[0].id)}
                    examTitle={
                        exams.find((ex) => String(ex.id) === String(examFilter !== 'all' ? examFilter : exams[0].id))
                            ?.title ?? ''
                    }
                    onClose={() => setShowAiModal(false)}
                />
            )}
        </div>
    );
}
