import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ALERT_DISMISS_MS } from '../hooks/useAutoDismiss';
import { usePreferences } from './PreferencesContext';

const FeedbackContext = createContext(null);

export function FeedbackProvider({ children }) {
    const { t } = usePreferences();

    // Confirmation dialog state
    const [dialog, setDialog] = useState(null);
    const resolverRef = useRef(null);
    const previousFocusRef = useRef(null);
    const cancelBtnRef = useRef(null);

    // Client-side floating toast queue (rendered alongside flash alerts in AppLayout)
    const [toasts, setToasts] = useState([]);
    const toastSeqRef = useRef(1);
    const toastTimersRef = useRef(new Map());

    const dismissToast = useCallback((id) => {
        const timer = toastTimersRef.current.get(id);
        if (timer) {
            clearTimeout(timer);
            toastTimersRef.current.delete(id);
        }
        setToasts((prev) => prev.filter((item) => item.id !== id));
    }, []);

    const pushToast = useCallback(
        ({ type = 'info', message, duration = ALERT_DISMISS_MS }) => {
            if (!message) {
                return null;
            }
            const id = `toast-${toastSeqRef.current++}`;
            setToasts((prev) => [...prev.slice(-3), { id, type, message }]);

            if (duration > 0) {
                const timer = setTimeout(() => {
                    toastTimersRef.current.delete(id);
                    setToasts((prev) => prev.filter((item) => item.id !== id));
                }, duration);
                toastTimersRef.current.set(id, timer);
            }

            return id;
        },
        []
    );

    useEffect(() => {
        return () => {
            toastTimersRef.current.forEach((timer) => clearTimeout(timer));
            toastTimersRef.current.clear();
        };
    }, []);

    const closeDialog = useCallback((result) => {
        const resolve = resolverRef.current;
        resolverRef.current = null;
        setDialog(null);
        if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
            try {
                previousFocusRef.current.focus();
            } catch {}
        }
        previousFocusRef.current = null;
        if (resolve) {
            resolve(Boolean(result));
        }
    }, []);

    const confirm = useCallback((input = {}) => {
        const opts = typeof input === 'string' ? { message: input } : input;

        if (resolverRef.current) {
            resolverRef.current(false);
            resolverRef.current = null;
        }

        if (typeof document !== 'undefined') {
            previousFocusRef.current = document.activeElement;
        }

        return new Promise((resolve) => {
            resolverRef.current = resolve;
            setDialog({
                title: opts.title ?? null,
                message: opts.message ?? '',
                confirmText: opts.confirmText ?? null,
                cancelText: opts.cancelText ?? null,
                tone: opts.tone ?? 'danger', // 'danger' | 'warning' | 'primary'
            });
        });
    }, []);

    useEffect(() => {
        if (!dialog) {
            return undefined;
        }
        const focusTimer = setTimeout(() => {
            cancelBtnRef.current?.focus();
        }, 10);

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeDialog(false);
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            clearTimeout(focusTimer);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [dialog, closeDialog]);

    const toastApi = useMemo(
        () => ({
            toasts,
            dismissToast,
            push: pushToast,
            success: (message, duration) => pushToast({ type: 'success', message, duration }),
            error: (message, duration) => pushToast({ type: 'error', message, duration }),
            info: (message, duration) => pushToast({ type: 'info', message, duration }),
        }),
        [toasts, dismissToast, pushToast]
    );

    const value = useMemo(
        () => ({
            confirm,
            toast: toastApi,
        }),
        [confirm, toastApi]
    );

    const toneStyles = {
        danger: {
            iconWrap: 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-200/70 dark:border-rose-800/60',
            confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white focus:ring-rose-500/30',
            Icon: ShieldAlert,
        },
        warning: {
            iconWrap: 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border-amber-200/70 dark:border-amber-800/60',
            confirmBtn: 'bg-amber-600 hover:bg-amber-700 text-white focus:ring-amber-500/30',
            Icon: AlertTriangle,
        },
        primary: {
            iconWrap: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border-indigo-200/70 dark:border-indigo-800/60',
            confirmBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white focus:ring-indigo-500/30',
            Icon: Info,
        },
    };

    const currentTone = toneStyles[dialog?.tone] ?? toneStyles.danger;
    const ToneIcon = currentTone.Icon;

    return (
        <FeedbackContext.Provider value={value}>
            {children}

            {dialog && (
                <div
                    className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
                    onPointerDown={(e) => {
                        if (e.target === e.currentTarget) {
                            closeDialog(false);
                        }
                    }}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="confirm-dialog-title"
                        aria-describedby="confirm-dialog-message"
                        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
                    >
                        <div className="flex items-start gap-3">
                            <span
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border shrink-0 ${currentTone.iconWrap}`}
                            >
                                <ToneIcon className="h-5 w-5" />
                            </span>
                            <div className="min-w-0 flex-1 space-y-1">
                                <h2
                                    id="confirm-dialog-title"
                                    className="text-base font-bold text-slate-900 dark:text-white leading-snug"
                                >
                                    {dialog.title ||
                                        (dialog.tone === 'danger'
                                            ? t('confirm.delete_title')
                                            : dialog.tone === 'warning'
                                              ? t('confirm.action_title')
                                              : t('confirm.title_default'))}
                                </h2>
                                <p
                                    id="confirm-dialog-message"
                                    className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line"
                                >
                                    {dialog.message}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => closeDialog(false)}
                                aria-label={t('confirm.close')}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <button
                                ref={cancelBtnRef}
                                type="button"
                                onClick={() => closeDialog(false)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400/30 cursor-pointer"
                            >
                                {dialog.cancelText || t('confirm.cancel')}
                            </button>
                            <button
                                type="button"
                                onClick={() => closeDialog(true)}
                                className={`rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition-colors focus:outline-none focus:ring-2 cursor-pointer ${currentTone.confirmBtn}`}
                            >
                                {dialog.confirmText || t('confirm.proceed')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </FeedbackContext.Provider>
    );
}

export function useConfirm() {
    const ctx = useContext(FeedbackContext);
    if (!ctx) {
        throw new Error('useConfirm must be used within FeedbackProvider');
    }
    return ctx.confirm;
}

export function useToast() {
    const ctx = useContext(FeedbackContext);
    if (!ctx) {
        throw new Error('useToast must be used within FeedbackProvider');
    }
    return ctx.toast;
}
