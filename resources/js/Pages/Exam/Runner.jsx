import { Head, router } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    ArrowRight,
    Camera,
    CheckCircle2,
    Clock,
    Flag,
    Gauge,
    Lightbulb,
    Maximize2,
    RefreshCw,
    ShieldAlert,
    Sparkles,
    WifiOff,
    X,
    XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    RunnerToolbarStrip,
    ScientificCalculatorPanel,
    ScratchpadPanel,
    ShortcutsModal,
} from '../../Components/Exam/RunnerTools';
import QuestionResponseInput, {
    buildAnswerSubmission,
    getInitialAnswerValue,
    isQuestionAnswerComplete,
} from '../../Components/QuestionResponseInput';
import QuestionRichContent from '../../Components/QuestionRichContent';
import RichTextRenderer from '../../Components/RichTextRenderer';
import { usePreferences } from '../../Contexts/PreferencesContext';
import { useConfirm, useToast } from '../../Contexts/FeedbackContext';
import { ALERT_DISMISS_MS, useAutoDismiss } from '../../hooks/useAutoDismiss';
import AppLayout from '../../Layouts/AppLayout';
import { getCsrfHeaders } from '../../utils/csrf';

export default function Runner({ attempt, exam, question, history = [], lastFeedback = null }) {
    const { t } = usePreferences();
    const confirm = useConfirm();
    const toast = useToast();
    const draftKey = `exam_draft_${attempt.id}_${question.id}`;
    const pendingKey = `exam_pending_${attempt.id}`;

    const [answerValue, setAnswerValue] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                const saved = window.localStorage.getItem(draftKey);
                if (saved !== null) {
                    return saved;
                }
            } catch {}
        }
        return getInitialAnswerValue(question);
    });
    const [submitting, setSubmitting] = useState(false);
    const [remaining, setRemaining] = useState(attempt.remaining_seconds);
    const [isOnline, setIsOnline] = useState(
        () => (typeof navigator !== 'undefined' ? navigator.onLine : true)
    );
    const [pendingSync, setPendingSync] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                const raw = window.localStorage.getItem(pendingKey);
                return raw ? JSON.parse(raw) : null;
            } catch {}
        }
        return null;
    });
    const [violationsCount, setViolationsCount] = useState(attempt.violations_count ?? 0);
    const [proctorWarning, setProctorWarning] = useState(null);
    const [proctorWarningTick, setProctorWarningTick] = useState(0);
    const [isFullscreen, setIsFullscreen] = useState(
        () => (typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : true)
    );
    const [wasEverFullscreen, setWasEverFullscreen] = useState(false);
    const [webcamStatus, setWebcamStatus] = useState('idle');
    const videoRef = useRef(null);
    const streamRef = useRef(null);
    const preExamShotTakenRef = useRef(false);

    // Question issue report modal state
    const [showReportModal, setShowReportModal] = useState(false);
    const [reportReason, setReportReason] = useState('typo');
    const [reportNotes, setReportNotes] = useState('');
    const [reportSending, setReportSending] = useState(false);
    const [reportSavedMsg, setReportSavedMsg] = useState(false);

    // Helper tools & accessibility state
    const scratchpadKey = `exam_scratchpad_${attempt.id}`;
    const [showCalculator, setShowCalculator] = useState(false);
    const [showScratchpad, setShowScratchpad] = useState(false);
    const [showShortcutsModal, setShowShortcutsModal] = useState(false);
    const [showHint, setShowHint] = useState(false);
    const [scratchpadText, setScratchpadText] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                return window.localStorage.getItem(scratchpadKey) ?? '';
            } catch {}
        }
        return '';
    });
    const [fontScale, setFontScale] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                return window.localStorage.getItem('runner_font_scale') || 'base';
            } catch {}
        }
        return 'base';
    });
    const [highContrast, setHighContrast] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                return window.localStorage.getItem('runner_high_contrast') === '1';
            } catch {}
        }
        return false;
    });

    const questionStartRef = useRef(Date.now());
    const autoSubmittedRef = useRef(false);
    const lastPayloadRef = useRef(null);
    const lastViolationAtRef = useRef({});
    const submittingRef = useRef(false);

    useAutoDismiss(
        Boolean(proctorWarning),
        () => setProctorWarning(null),
        ALERT_DISMISS_MS,
        proctorWarningTick
    );

    useAutoDismiss(reportSavedMsg, () => setReportSavedMsg(false));

    // Load draft on question change
    useEffect(() => {
        let initial = getInitialAnswerValue(question);
        if (typeof window !== 'undefined') {
            try {
                const saved = window.localStorage.getItem(draftKey);
                if (saved !== null) {
                    initial = saved;
                }
            } catch {}
        }
        setAnswerValue(initial);
        setSubmitting(false);
        submittingRef.current = false;
        setReportSavedMsg(false);
        setShowHint(false);
        questionStartRef.current = Date.now();
    }, [question.id, draftKey]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            window.localStorage.setItem(scratchpadKey, scratchpadText);
        } catch {}
    }, [scratchpadText, scratchpadKey]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            window.localStorage.setItem('runner_font_scale', fontScale);
            window.localStorage.setItem('runner_high_contrast', highContrast ? '1' : '0');
        } catch {}
    }, [fontScale, highContrast]);

    // Persist draft to localStorage as candidate works
    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            window.localStorage.setItem(draftKey, String(answerValue ?? ''));
        } catch {}
    }, [answerValue, draftKey]);

    // Countdown timer
    useEffect(() => {
        if (remaining === null || remaining === undefined) return undefined;
        const timer = setInterval(() => {
            setRemaining((prev) => {
                if (prev === null || prev <= 1) {
                    clearInterval(timer);
                    if (!autoSubmittedRef.current) {
                        autoSubmittedRef.current = true;
                        router.post(`/attempts/${attempt.id}/finish`);
                    }
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, [attempt.id]);

    // Server heartbeat & timer resync
    const syncHeartbeat = useCallback(async () => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        try {
            const res = await fetch(`/attempts/${attempt.id}/heartbeat`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: getCsrfHeaders(),
                body: JSON.stringify({}),
            });
            if (!res.ok) {
                if (res.status === 409) {
                    router.visit('/');
                }
                return;
            }
            const data = await res.json();
            if (data.status !== 'in_progress' && data.redirect_url) {
                router.visit(data.redirect_url);
                return;
            }
            if (data.remaining_seconds !== undefined && data.remaining_seconds !== null) {
                setRemaining(data.remaining_seconds);
            }
            if (typeof data.violations_count === 'number') {
                setViolationsCount(data.violations_count);
            }
        } catch {}
    }, [attempt.id]);

    useEffect(() => {
        const hbTimer = setInterval(syncHeartbeat, 30000);
        return () => clearInterval(hbTimer);
    }, [syncHeartbeat]);

    // Submit pending queued answer when back online
    const dispatchAnswerPayload = useCallback(
        (payload) => {
            lastPayloadRef.current = payload;
            setSubmitting(true);
            submittingRef.current = true;

            router.post(`/attempts/${attempt.id}/answer`, payload, {
                preserveScroll: true,
                onSuccess: () => {
                    try {
                        window.localStorage.removeItem(draftKey);
                        window.localStorage.removeItem(pendingKey);
                    } catch {}
                    setPendingSync(null);
                    lastPayloadRef.current = null;
                },
                onFinish: () => {
                    setSubmitting(false);
                    submittingRef.current = false;
                },
            });
        },
        [attempt.id, draftKey, pendingKey]
    );

    const retryPendingSync = useCallback(() => {
        if (!pendingSync || submittingRef.current) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        dispatchAnswerPayload(pendingSync);
    }, [pendingSync, dispatchAnswerPayload]);

    // Network online/offline + Inertia networkError resilience
    useEffect(() => {
        if (typeof window === 'undefined') return undefined;

        const handleOnline = () => {
            setIsOnline(true);
            syncHeartbeat();
            retryPendingSync();
        };
        const handleOffline = () => {
            setIsOnline(false);
        };

        const unbindNetworkError = router.on('networkError', () => {
            if (lastPayloadRef.current) {
                try {
                    window.localStorage.setItem(pendingKey, JSON.stringify(lastPayloadRef.current));
                } catch {}
                setPendingSync(lastPayloadRef.current);
            }
            setIsOnline(false);
            setSubmitting(false);
            submittingRef.current = false;
        });

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            unbindNetworkError();
        };
    }, [pendingKey, retryPendingSync, syncHeartbeat]);

    // Periodic auto-retry when a pending submission exists
    useEffect(() => {
        if (!pendingSync) return undefined;
        const retryTimer = setInterval(() => {
            if (typeof navigator === 'undefined' || navigator.onLine) {
                retryPendingSync();
            }
        }, 5000);
        return () => clearInterval(retryTimer);
    }, [pendingSync, retryPendingSync]);

    // Proctoring event recorder
    const sendViolation = useCallback(
        async (type, details = null) => {
            if (!exam.proctoring_enabled) return;
            const nowMs = Date.now();
            const lastMs = lastViolationAtRef.current[type] ?? 0;
            if (nowMs - lastMs < 1800) return;
            lastViolationAtRef.current[type] = nowMs;

            setProctorWarning(t(`proctor.warn_${type}`));
            setProctorWarningTick((n) => n + 1);

            try {
                const res = await fetch(`/attempts/${attempt.id}/violation`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: getCsrfHeaders(),
                    body: JSON.stringify({ type, details }),
                });
                if (res.ok) {
                    const data = await res.json();
                    setViolationsCount(data.violations_count ?? 0);
                    if (data.terminated && data.redirect_url) {
                        router.visit(data.redirect_url);
                    }
                }
            } catch {}
        },
        [attempt.id, exam.proctoring_enabled, t]
    );

    useEffect(() => {
        if (!exam.proctoring_enabled) return undefined;

        const onVisibility = () => {
            if (document.hidden) {
                sendViolation('tab_switch', 'Candidate switched away from exam tab.');
            }
        };
        const onBlur = () => {
            if (!document.hidden) {
                sendViolation('window_blur', 'Exam window lost focus.');
            }
        };
        const isEditableTarget = (target) =>
            Boolean(target?.closest?.('input, textarea, [contenteditable="true"], [data-runner-tool]'));
        const onCopyPaste = (e) => {
            if (isEditableTarget(e.target)) return;
            e.preventDefault();
            sendViolation('copy_paste', `Blocked ${e.type} action.`);
        };
        const onContextMenu = (e) => {
            if (isEditableTarget(e.target)) return;
            e.preventDefault();
            sendViolation('context_menu', 'Blocked context menu open.');
        };
        const onKeyDown = (e) => {
            const key = e.key?.toLowerCase();
            const isDevShortcut =
                e.key === 'F12' ||
                ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(key)) ||
                ((e.ctrlKey || e.metaKey) && key === 'u');
            if (isDevShortcut) {
                e.preventDefault();
                sendViolation('devtools_shortcut', `Blocked shortcut ${e.key}.`);
            }
        };
        const onFullscreenChange = () => {
            const fsActive = Boolean(document.fullscreenElement);
            setIsFullscreen(fsActive);
            if (fsActive) {
                setWasEverFullscreen(true);
            } else if (exam.require_fullscreen && wasEverFullscreen) {
                sendViolation('fullscreen_exit', 'Candidate exited required fullscreen mode.');
            }
        };

        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('blur', onBlur);
        document.addEventListener('copy', onCopyPaste);
        document.addEventListener('cut', onCopyPaste);
        document.addEventListener('paste', onCopyPaste);
        document.addEventListener('contextmenu', onContextMenu);
        window.addEventListener('keydown', onKeyDown);
        document.addEventListener('fullscreenchange', onFullscreenChange);

        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('blur', onBlur);
            document.removeEventListener('copy', onCopyPaste);
            document.removeEventListener('cut', onCopyPaste);
            document.removeEventListener('paste', onCopyPaste);
            document.removeEventListener('contextmenu', onContextMenu);
            window.removeEventListener('keydown', onKeyDown);
            document.removeEventListener('fullscreenchange', onFullscreenChange);
        };
    }, [exam.proctoring_enabled, exam.require_fullscreen, sendViolation, wasEverFullscreen]);

    const enterFullscreen = async () => {
        if (typeof document === 'undefined' || !document.documentElement.requestFullscreen) return;
        try {
            await document.documentElement.requestFullscreen();
            setIsFullscreen(true);
            setWasEverFullscreen(true);
        } catch {}
    };

    const captureAndUploadSnapshot = useCallback(
        async (captureType = 'periodic') => {
            const videoEl = videoRef.current;
            if (!videoEl || videoEl.readyState < 2 || typeof document === 'undefined') return;
            const width = 480;
            const ratio = videoEl.videoHeight && videoEl.videoWidth ? videoEl.videoHeight / videoEl.videoWidth : 0.75;
            const height = Math.max(120, Math.round(width * ratio));
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.drawImage(videoEl, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
            try {
                await fetch(`/attempts/${attempt.id}/proctor-snapshot`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: getCsrfHeaders(),
                    body: JSON.stringify({
                        capture_type: captureType,
                        image_data: dataUrl,
                        face_detected: true,
                    }),
                });
            } catch {}
        },
        [attempt.id]
    );

    useEffect(() => {
        if (!exam.require_webcam || attempt.is_practice) return undefined;
        if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
            setWebcamStatus('unsupported');
            return undefined;
        }

        let cancelled = false;
        let preTimer = null;
        let intervalTimer = null;

        navigator.mediaDevices
            .getUserMedia({
                video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
                audio: false,
            })
            .then((stream) => {
                if (cancelled) {
                    stream.getTracks().forEach((tr) => tr.stop());
                    return;
                }
                streamRef.current = stream;
                setWebcamStatus('active');
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
                const intervalMs = Math.max(15, Number(exam.webcam_interval_seconds || 60)) * 1000;
                if (!preExamShotTakenRef.current) {
                    preTimer = setTimeout(() => {
                        preExamShotTakenRef.current = true;
                        captureAndUploadSnapshot('pre_exam');
                    }, 1500);
                }
                intervalTimer = setInterval(() => {
                    captureAndUploadSnapshot('periodic');
                }, intervalMs);
            })
            .catch(() => {
                if (!cancelled) {
                    setWebcamStatus('denied');
                    if (exam.proctoring_enabled) {
                        sendViolation('webcam_denied', 'Candidate denied or disconnected webcam access.');
                    }
                }
            });

        return () => {
            cancelled = true;
            if (preTimer) clearTimeout(preTimer);
            if (intervalTimer) clearInterval(intervalTimer);
            if (streamRef.current) {
                streamRef.current.getTracks().forEach((tr) => tr.stop());
                streamRef.current = null;
            }
        };
    }, [
        attempt.is_practice,
        captureAndUploadSnapshot,
        exam.proctoring_enabled,
        exam.require_webcam,
        exam.webcam_interval_seconds,
        sendViolation,
    ]);

    const isComplete = isQuestionAnswerComplete(question, answerValue);

    const handleSubmit = (e) => {
        if (e) e.preventDefault();
        if (!isComplete || submitting || pendingSync) return;

        const elapsedSeconds = Math.max(1, Math.round((Date.now() - questionStartRef.current) / 1000));
        const payload = {
            question_id: question.id,
            ...buildAnswerSubmission(question, answerValue),
            response_time_seconds: elapsedSeconds,
        };

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            try {
                window.localStorage.setItem(pendingKey, JSON.stringify(payload));
                window.localStorage.removeItem(draftKey);
            } catch {}
            setPendingSync(payload);
            return;
        }

        dispatchAnswerPayload(payload);
    };

    // Keyboard shortcuts (tools + choice selection + submit)
    useEffect(() => {
        const type = question.question_type || 'mcq';
        const isChoiceType = ['mcq', 'true_false', 'multi_select'].includes(type);
        const opts = question.options ?? [];

        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                setShowShortcutsModal(false);
                if (!reportSending) {
                    setShowReportModal(false);
                }
                return;
            }

            if (e.altKey && e.key.toLowerCase() === 'c') {
                e.preventDefault();
                setShowCalculator((prev) => !prev);
                return;
            }
            if (e.altKey && e.key.toLowerCase() === 's') {
                e.preventDefault();
                setShowScratchpad((prev) => !prev);
                return;
            }
            if (e.altKey && e.key.toLowerCase() === 'h' && attempt.is_practice) {
                e.preventDefault();
                setShowHint((prev) => !prev);
                return;
            }

            if (
                showReportModal ||
                showShortcutsModal ||
                e.target.closest?.('[data-runner-tool]') ||
                e.target.tagName === 'INPUT' ||
                e.target.tagName === 'TEXTAREA' ||
                e.target.tagName === 'SELECT'
            ) {
                return;
            }

            if (e.key === '?') {
                e.preventDefault();
                setShowShortcutsModal((prev) => !prev);
                return;
            }

            if (!isChoiceType) return;

            const lower = e.key.toLowerCase();
            const posIndexMap = { 1: 0, 2: 1, 3: 2, 4: 3, a: 0, b: 1, c: 2, d: 3 };
            if (lower in posIndexMap && opts[posIndexMap[lower]]) {
                const pickedId = opts[posIndexMap[lower]].id;
                if (type === 'multi_select') {
                    const current = String(answerValue || '')
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                    const next = current.includes(pickedId)
                        ? current.filter((id) => id !== pickedId)
                        : [...current, pickedId];
                    setAnswerValue([...next].sort().join(','));
                } else {
                    setAnswerValue(pickedId);
                }
            } else if (e.key === 'Enter' && isComplete && !submitting && !pendingSync) {
                handleSubmit();
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [question, answerValue, isComplete, submitting, pendingSync, showReportModal, showShortcutsModal, attempt.is_practice]);

    const submitReport = async (e) => {
        e.preventDefault();
        if (reportSending) return;
        setReportSending(true);
        try {
            const res = await fetch(`/attempts/${attempt.id}/report-question`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: getCsrfHeaders(),
                body: JSON.stringify({
                    question_id: question.id,
                    reason: reportReason,
                    notes: reportNotes,
                }),
            });
            if (res.ok) {
                setShowReportModal(false);
                setReportNotes('');
                setReportSavedMsg(true);
            } else {
                toast.error(t('runner.report_failed_toast'));
            }
        } catch {
            toast.error(t('runner.report_failed_toast'));
        } finally {
            setReportSending(false);
        }
    };

    const formatTime = (secs) => {
        if (secs === null || secs === undefined) return t('runner.untimed');
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    const precisionProgress = Math.min(
        100,
        Math.max(5, Math.round(((1.0 - attempt.current_se) / Math.max(0.15, 1.0 - exam.target_se)) * 100))
    );

    const stepNumber = attempt.questions_answered + 1;

    useEffect(() => {
        if (!showReportModal) return undefined;
        const onEsc = (e) => {
            if (e.key === 'Escape') setShowReportModal(false);
        };
        window.addEventListener('keydown', onEsc);
        return () => window.removeEventListener('keydown', onEsc);
    }, [showReportModal]);

    const stemSizeClass =
        fontScale === 'sm'
            ? 'text-base sm:text-lg'
            : fontScale === 'lg'
              ? 'text-xl sm:text-2xl'
              : fontScale === 'xl'
                ? 'text-2xl sm:text-3xl'
                : 'text-lg sm:text-xl';

    const optionSizeClass =
        fontScale === 'sm'
            ? 'text-xs sm:text-sm'
            : fontScale === 'lg'
              ? 'text-base sm:text-lg'
              : fontScale === 'xl'
                ? 'text-lg sm:text-xl'
                : 'text-sm sm:text-base';

    const calmProgressPct = Math.min(
        100,
        Math.max(4, Math.round((history.length / Math.max(1, exam.max_questions || 1)) * 100))
    );

    return (
        <AppLayout>
            <Head title={`${t('runner.step_label', { step: stepNumber })} · ${exam.title}`} />

            <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 space-y-5">
                {/* Offline / Pending Sync Banner */}
                {(!isOnline || pendingSync) && (
                    <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 p-4 flex flex-wrap items-center justify-between gap-3 text-amber-950 dark:text-amber-100 shadow-sm">
                        <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold">
                            <WifiOff className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <div>
                                <div>
                                    {pendingSync ? t('offline.pending_title') : t('offline.disconnected_title')}
                                </div>
                                <div className="text-xs font-normal opacity-85">
                                    {pendingSync ? t('offline.pending_sub') : t('offline.disconnected_sub')}
                                </div>
                            </div>
                        </div>
                        {pendingSync && (
                            <button
                                type="button"
                                onClick={retryPendingSync}
                                disabled={submitting}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                            >
                                <RefreshCw className={`h-3.5 w-3.5 ${submitting ? 'animate-spin' : ''}`} />
                                {t('offline.retry_now')}
                            </button>
                        )}
                    </div>
                )}

                {/* Webcam Access Required Alert */}
                {exam.require_webcam && !attempt.is_practice && (webcamStatus === 'denied' || webcamStatus === 'unsupported') && (
                    <div className="rounded-2xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 px-5 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-100">
                        <Camera className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>{t('proctor.warn_webcam_denied')}</span>
                    </div>
                )}

                {/* Proctoring Fullscreen Prompt */}
                {exam.proctoring_enabled && exam.require_fullscreen && !isFullscreen && (
                    <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/80 dark:bg-indigo-950/40 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-indigo-950 dark:text-indigo-100">
                            <Maximize2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span>{t('proctor.fullscreen_required_banner')}</span>
                        </div>
                        <button
                            type="button"
                            onClick={enterFullscreen}
                            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                            {t('proctor.enter_fullscreen')}
                        </button>
                    </div>
                )}

                {/* Proctoring Warning Banner */}
                {proctorWarning && (
                    <div className="rounded-2xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/50 px-5 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-rose-900 dark:text-rose-100">
                        <div className="flex items-center gap-2.5 font-semibold">
                            <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                            <span>{proctorWarning}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setProctorWarning(null)}
                            className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                )}

                {/* Top Assessment Telemetry Bar */}
                <div className="sticky top-16 z-20 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs p-4 sm:px-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            {attempt.is_practice ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 dark:bg-violet-500/20 px-2.5 py-0.5 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                                    <Sparkles className="h-3 w-3" />
                                    {t('practice.session_badge')}
                                </span>
                            ) : (
                                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                                    {t('runner.session_badge')}
                                </span>
                            )}
                            {exam.topic && <span className="text-xs text-slate-400">· {exam.topic.name}</span>}
                            {exam.proctoring_enabled && (
                                <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        violationsCount > 0
                                            ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                            : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    }`}
                                >
                                    <ShieldAlert className="h-3 w-3" />
                                    {exam.max_violations
                                        ? t('proctor.badge_limit', {
                                              count: violationsCount,
                                              max: exam.max_violations,
                                          })
                                        : t('proctor.badge_active', { count: violationsCount })}
                                </span>
                            )}
                            {exam.require_webcam && !attempt.is_practice && (
                                <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        webcamStatus === 'active'
                                            ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                                            : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                    }`}
                                >
                                    <Camera className="h-3 w-3" />
                                    {webcamStatus === 'active' ? t('pro.webcam_active_badge') : t('pro.webcam_pending_badge')}
                                </span>
                            )}
                        </div>
                        <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                            {exam.title}
                        </h1>
                    </div>

                    <div className="flex items-center gap-4 sm:gap-6">
                        {exam.require_webcam && !attempt.is_practice && (
                            <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                muted
                                className="h-11 w-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-slate-900 shrink-0"
                            />
                        )}
                        <div className="text-end">
                            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                                {t('runner.item_progress')}
                            </div>
                            <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                {t('runner.step_label', { step: stepNumber })}{' '}
                                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                                    {t('runner.min_max', { min: exam.min_questions, max: exam.max_questions })}
                                </span>
                            </div>
                        </div>

                        {remaining !== null && (
                            <div
                                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm font-bold ${
                                    remaining < 120
                                        ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                                }`}
                            >
                                <Clock className="h-4 w-4" />
                                {formatTime(remaining)}
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={async () => {
                                const ok = await confirm({
                                    title: t('confirm.action_title'),
                                    message: t('runner.finish_confirm'),
                                    confirmText: t('runner.finish_btn'),
                                    tone: 'warning',
                                });
                                if (ok) {
                                    router.post(`/attempts/${attempt.id}/finish`);
                                }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                            <Flag className="h-3.5 w-3.5" />
                            {t('runner.finish_btn')}
                        </button>
                    </div>
                </div>

                {/* Runner Helper Tools & Accessibility Bar */}
                <RunnerToolbarStrip
                    showCalculator={showCalculator}
                    onToggleCalculator={() => setShowCalculator((p) => !p)}
                    showScratchpad={showScratchpad}
                    onToggleScratchpad={() => setShowScratchpad((p) => !p)}
                    fontScale={fontScale}
                    onChangeFontScale={setFontScale}
                    highContrast={highContrast}
                    onToggleHighContrast={() => setHighContrast((p) => !p)}
                    onOpenShortcuts={() => setShowShortcutsModal(true)}
                />

                {/* Immediate Diagnostic Feedback Banner */}
                {lastFeedback && (
                    <div
                        className={`rounded-2xl border p-4 flex items-start gap-3 ${
                            lastFeedback.grading_status === 'pending'
                                ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100'
                                : lastFeedback.is_correct
                                  ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100'
                                  : 'border-rose-200 dark:border-rose-800/60 bg-rose-50/80 dark:bg-rose-950/50 text-rose-950 dark:text-rose-100'
                        }`}
                    >
                        {lastFeedback.grading_status === 'pending' ? (
                            <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        ) : lastFeedback.is_correct ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                            <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <div className="flex-1 text-sm space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold">
                                    {lastFeedback.grading_status === 'pending'
                                        ? t('grading.runner_saved_pending')
                                        : lastFeedback.is_correct
                                          ? t('runner.prev_correct')
                                          : t('runner.prev_incorrect', {
                                                opt:
                                                    lastFeedback.correct_answer_display ||
                                                    String(lastFeedback.correct_option || '').toUpperCase(),
                                            })}
                                </span>
                                {attempt.is_practice && (
                                    <span
                                        className="font-mono text-xs px-2 py-0.5 rounded bg-white/70 dark:bg-slate-900/70 border border-black/5 dark:border-white/10"
                                        dir="ltr"
                                    >
                                        θ: {lastFeedback.theta_before} → {lastFeedback.theta_after}
                                    </span>
                                )}
                            </div>
                            {lastFeedback.explanation && (
                                <RichTextRenderer
                                    text={lastFeedback.explanation}
                                    className="text-xs opacity-90 leading-relaxed"
                                />
                            )}
                        </div>
                    </div>
                )}

                {reportSavedMsg && (
                    <div
                        role="alert"
                        className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2"
                    >
                        <div className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>{t('reports.submitted_toast')}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setReportSavedMsg(false)}
                            aria-label={t('teacher.close_form')}
                            className="text-emerald-600/80 hover:text-emerald-800 dark:text-emerald-400/80 dark:hover:text-emerald-200 cursor-pointer"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                )}

                {/* Responsive Mobile Tools Drawer (rendered above question on < lg screens) */}
                {(showCalculator || showScratchpad) && (
                    <div className="lg:hidden space-y-4">
                        {showCalculator && (
                            <ScientificCalculatorPanel
                                onClose={() => setShowCalculator(false)}
                                canInsertNumeric={(question.question_type || 'mcq') === 'numeric'}
                                onInsertValue={(val) => setAnswerValue(String(val))}
                            />
                        )}
                        {showScratchpad && (
                            <ScratchpadPanel
                                value={scratchpadText}
                                onChange={setScratchpadText}
                                onClear={() => setScratchpadText('')}
                                onClose={() => setShowScratchpad(false)}
                            />
                        )}
                    </div>
                )}

                <div className="grid lg:grid-cols-12 gap-6 items-start">
                    {/* Question Card */}
                    <form
                        onSubmit={handleSubmit}
                        className={`lg:col-span-8 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6 ${
                            highContrast
                                ? 'border-2 border-slate-900 dark:border-white bg-white dark:bg-black text-black dark:text-white'
                                : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                        } ${exam.proctoring_enabled ? 'select-none' : ''}`}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white">
                                    {t('runner.question_n', { n: stepNumber })}
                                </span>
                                {question.question_type && question.question_type !== 'mcq' && (
                                    <span className="rounded-lg bg-amber-50 dark:bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
                                        {t(`qtype.${question.question_type}`)}
                                    </span>
                                )}
                                {question.topic && (
                                    <span
                                        className="rounded-lg px-2.5 py-1 text-xs font-semibold"
                                        style={{
                                            backgroundColor: `${question.topic.color}18`,
                                            color: question.topic.color,
                                        }}
                                    >
                                        {question.topic.name}
                                    </span>
                                )}
                            </div>

                            <div className="flex items-center gap-2">
                                {attempt.is_practice && (
                                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                        <Sparkles className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
                                        {t(`difficulty.${question.difficulty_label}`)} (b ={' '}
                                        {question.difficulty >= 0 ? `+${question.difficulty}` : question.difficulty})
                                    </span>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setShowReportModal(true)}
                                    title={t('reports.flag_btn')}
                                    aria-label={t('reports.flag_btn')}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 min-h-[34px] px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer"
                                >
                                    <AlertTriangle className="h-3 w-3" />
                                    <span className="hidden sm:inline">{t('reports.flag_btn')}</span>
                                </button>
                            </div>
                        </div>

                        <RichTextRenderer
                            text={question.stem}
                            className={`${stemSizeClass} font-semibold ${
                                highContrast
                                    ? 'text-black dark:text-white'
                                    : 'text-slate-900 dark:text-white'
                            } leading-relaxed whitespace-pre-wrap`}
                        />

                        {attempt.is_practice && (
                            <div className="space-y-2">
                                <button
                                    type="button"
                                    onClick={() => setShowHint((prev) => !prev)}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/35 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
                                >
                                    <Lightbulb className="h-3.5 w-3.5" />
                                    {showHint ? t('practice.hide_hint') : t('practice.show_hint')}
                                </button>
                                {showHint && (
                                    <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-950 dark:text-amber-100">
                                        {question.hint ? (
                                            <RichTextRenderer text={question.hint} inline />
                                        ) : (
                                            <span>
                                                {t('practice.fallback_hint', {
                                                    topic: question.topic?.name ?? t('dash.general'),
                                                    level: t(`difficulty.${question.difficulty_label}`),
                                                })}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        <QuestionRichContent
                            imageUrl={question.image_url}
                            audioUrl={question.audio_url}
                            codeSnippet={question.code_snippet}
                            disableCopy={exam.proctoring_enabled}
                        />

                        <QuestionResponseInput
                            question={question}
                            value={answerValue}
                            onChange={setAnswerValue}
                            disabled={submitting || Boolean(pendingSync)}
                            textSizeClass={optionSizeClass}
                            highContrast={highContrast}
                        />

                        <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800">
                            <span className="text-xs text-slate-400">
                                {['mcq', 'true_false', 'multi_select'].includes(question.question_type || 'mcq')
                                    ? t('runner.keyboard_hint')
                                    : t('offline.draft_saved_auto')}
                            </span>

                            <button
                                type="submit"
                                disabled={!isComplete || submitting || Boolean(pendingSync)}
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            >
                                {submitting ? t('runner.submitting') : t('runner.submit_next')}
                                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                            </button>
                        </div>
                    </form>

                    {/* Live Adaptive Telemetry Sidebar + Tools */}
                    <aside className="lg:col-span-4 space-y-4">
                        <div className="hidden lg:block space-y-4">
                            {showCalculator && (
                                <ScientificCalculatorPanel
                                    onClose={() => setShowCalculator(false)}
                                    canInsertNumeric={(question.question_type || 'mcq') === 'numeric'}
                                    onInsertValue={(val) => setAnswerValue(String(val))}
                                />
                            )}

                            {showScratchpad && (
                                <ScratchpadPanel
                                    value={scratchpadText}
                                    onChange={setScratchpadText}
                                    onClear={() => setScratchpadText('')}
                                    onClose={() => setShowScratchpad(false)}
                                />
                            )}
                        </div>

                        {attempt.is_practice ? (
                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Activity className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                            {t('runner.live_telemetry')}
                                        </h2>
                                    </div>
                                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 uppercase">
                                        {exam.adaptive_mode === 'irt_2pl' ? '2PL' : '3PL'} EAP
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 border border-slate-100 dark:border-slate-800">
                                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                                            {t('runner.est_theta')}
                                        </div>
                                        <div className="text-xl font-extrabold font-mono text-indigo-700 dark:text-indigo-300 mt-0.5">
                                            {attempt.current_theta >= 0
                                                ? `+${attempt.current_theta}`
                                                : attempt.current_theta}
                                        </div>
                                    </div>
                                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 border border-slate-100 dark:border-slate-800">
                                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                                            {t('runner.precision_se')}
                                        </div>
                                        <div className="text-xl font-extrabold font-mono text-slate-800 dark:text-slate-100 mt-0.5">
                                            ±{attempt.current_se}
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between text-xs mb-1.5">
                                        <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                                            <Gauge className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                            {t('runner.target_se', { se: exam.target_se })}
                                        </span>
                                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                                            {precisionProgress}%
                                        </span>
                                    </div>
                                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-500"
                                            style={{ width: `${precisionProgress}%` }}
                                        />
                                    </div>
                                </div>

                                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                                        {t('runner.session_history', { count: history.length })}
                                    </div>
                                    {history.length === 0 ? (
                                        <p className="text-xs text-slate-400">{t('runner.calm_no_items_yet')}</p>
                                    ) : (
                                        <div className="space-y-1.5 max-h-56 overflow-y-auto pe-1">
                                            {history.map((h) => (
                                                <div
                                                    key={h.step}
                                                    className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5 text-xs"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <span
                                                            className={`h-2 w-2 rounded-full ${
                                                                h.is_correct ? 'bg-emerald-500' : 'bg-rose-500'
                                                            }`}
                                                        />
                                                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                                                            {t('runner.step_label', { step: h.step })}
                                                        </span>
                                                        <span className="font-mono text-[11px] text-slate-400">
                                                            b={h.difficulty >= 0 ? `+${h.difficulty}` : h.difficulty}
                                                        </span>
                                                    </div>
                                                    <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                                        θ={h.theta >= 0 ? `+${h.theta}` : h.theta}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <CheckCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                            {t('runner.calm_progress_title')}
                                        </h2>
                                    </div>
                                    <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400" dir="ltr">
                                        {stepNumber} / {exam.max_questions}
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 border border-slate-100 dark:border-slate-800">
                                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                                            {t('runner.calm_answered')}
                                        </div>
                                        <div className="text-xl font-extrabold font-mono text-indigo-700 dark:text-indigo-300 mt-0.5">
                                            {history.length}
                                        </div>
                                    </div>
                                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 border border-slate-100 dark:border-slate-800">
                                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                                            {t('runner.calm_target')}
                                        </div>
                                        <div className="text-base font-extrabold font-mono text-slate-800 dark:text-slate-100 mt-1" dir="ltr">
                                            {exam.min_questions}–{exam.max_questions}
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between text-xs mb-1.5">
                                        <span className="font-medium text-slate-600 dark:text-slate-300">
                                            {t('runner.item_progress')}
                                        </span>
                                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                                            {calmProgressPct}%
                                        </span>
                                    </div>
                                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-500"
                                            style={{ width: `${calmProgressPct}%` }}
                                        />
                                    </div>
                                </div>

                                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                    {t('runner.calm_mode_hint')}
                                </p>

                                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                                        {t('runner.session_history', { count: history.length })}
                                    </div>
                                    {history.length === 0 ? (
                                        <p className="text-xs text-slate-400">{t('runner.calm_no_items_yet')}</p>
                                    ) : (
                                        <div className="space-y-1.5 max-h-56 overflow-y-auto pe-1">
                                            {history.map((h) => (
                                                <div
                                                    key={h.step}
                                                    className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5 text-xs"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <span className="h-2 w-2 rounded-full bg-indigo-500/70" />
                                                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                                                            {t('runner.step_label', { step: h.step })}
                                                        </span>
                                                    </div>
                                                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                                        {t('runner.answered_neutral')}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </aside>
                </div>
            </div>

            {/* Keyboard Shortcuts Modal */}
            {showShortcutsModal && (
                <ShortcutsModal
                    isPractice={Boolean(attempt.is_practice)}
                    onClose={() => setShowShortcutsModal(false)}
                />
            )}

            {/* Report Issue Modal */}
            {showReportModal && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={t('reports.modal_title')}
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setShowReportModal(false);
                    }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
                >
                    <form
                        onSubmit={submitReport}
                        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <AlertTriangle className="h-4 w-4 text-amber-500" />
                                {t('reports.modal_title')}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowReportModal(false)}
                                aria-label={t('teacher.close_form')}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('reports.reason_label')}
                            </label>
                            <select
                                value={reportReason}
                                onChange={(e) => setReportReason(e.target.value)}
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                            >
                                <option value="typo">{t('reports.reason_typo')}</option>
                                <option value="wrong_answer">{t('reports.reason_wrong_answer')}</option>
                                <option value="unclear">{t('reports.reason_unclear')}</option>
                                <option value="technical_media">{t('reports.reason_technical_media')}</option>
                                <option value="other">{t('reports.reason_other')}</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('reports.notes_label')}
                            </label>
                            <textarea
                                rows={3}
                                value={reportNotes}
                                onChange={(e) => setReportNotes(e.target.value)}
                                placeholder={t('reports.notes_placeholder')}
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                            />
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setShowReportModal(false)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                                {t('teacher.cancel')}
                            </button>
                            <button
                                type="submit"
                                disabled={reportSending}
                                className="rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                            >
                                {t('reports.submit_btn')}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
