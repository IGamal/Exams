import {
    Calculator,
    Contrast,
    Delete,
    Eraser,
    Keyboard,
    NotebookPen,
    Type,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';

/**
 * Pure recursive-descent mathematical expression evaluator (no eval/Function).
 */
export function evaluateSafeMath(rawExpression, isDegree = true, ansValue = 0) {
    const cleaned = String(rawExpression ?? '')
        .replace(/π/g, 'pi')
        .replace(/√/g, 'sqrt')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/\s+/g, '');

    if (!cleaned) {
        return { ok: false, value: null };
    }

    const tokens = [];
    let i = 0;

    while (i < cleaned.length) {
        const ch = cleaned[i];
        if (/[0-9.]/.test(ch)) {
            let numStr = '';
            let dotCount = 0;
            while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
                if (cleaned[i] === '.') dotCount++;
                if (dotCount > 1) return { ok: false, value: null };
                numStr += cleaned[i++];
            }
            const parsed = Number(numStr);
            if (!Number.isFinite(parsed)) return { ok: false, value: null };
            tokens.push({ type: 'num', val: parsed });
            continue;
        }

        if (/[a-zA-Z]/.test(ch)) {
            let ident = '';
            while (i < cleaned.length && /[a-zA-Z]/.test(cleaned[i])) {
                ident += cleaned[i++];
            }
            const lower = ident.toLowerCase();
            if (lower === 'pi') {
                tokens.push({ type: 'num', val: Math.PI });
            } else if (lower === 'e') {
                tokens.push({ type: 'num', val: Math.E });
            } else if (lower === 'ans') {
                tokens.push({ type: 'num', val: Number(ansValue) || 0 });
            } else if (['sin', 'cos', 'tan', 'sqrt', 'ln', 'log', 'abs'].includes(lower)) {
                tokens.push({ type: 'fn', val: lower });
            } else {
                return { ok: false, value: null };
            }
            continue;
        }

        if ('+-*/^()%'.includes(ch)) {
            tokens.push({ type: 'op', val: ch });
            i++;
            continue;
        }

        return { ok: false, value: null };
    }

    let pos = 0;
    const peek = () => tokens[pos] ?? null;
    const consume = () => tokens[pos++];

    const parseExpr = () => {
        let left = parseTerm();
        while (peek()?.type === 'op' && (peek().val === '+' || peek().val === '-')) {
            const op = consume().val;
            const right = parseTerm();
            left = op === '+' ? left + right : left - right;
        }
        return left;
    };

    const parseTerm = () => {
        let left = parsePower();
        while (peek()?.type === 'op' && ['*', '/', '%'].includes(peek().val)) {
            const op = consume().val;
            const right = parsePower();
            if (op === '*') left *= right;
            else if (op === '/') {
                if (right === 0) throw new Error('Division by zero');
                left /= right;
            } else {
                if (right === 0) throw new Error('Modulo by zero');
                left %= right;
            }
        }
        return left;
    };

    const parsePower = () => {
        const base = parseUnary();
        if (peek()?.type === 'op' && peek().val === '^') {
            consume();
            const exp = parsePower();
            return Math.pow(base, exp);
        }
        return base;
    };

    const parseUnary = () => {
        if (peek()?.type === 'op' && peek().val === '-') {
            consume();
            return -parseUnary();
        }
        if (peek()?.type === 'op' && peek().val === '+') {
            consume();
            return parseUnary();
        }
        return parsePrimary();
    };

    const parsePrimary = () => {
        const tok = peek();
        if (!tok) throw new Error('Unexpected end');

        if (tok.type === 'num') {
            consume();
            return tok.val;
        }

        if (tok.type === 'fn') {
            const fnName = consume().val;
            if (peek()?.type !== 'op' || peek().val !== '(') {
                throw new Error('Expected (');
            }
            consume();
            const arg = parseExpr();
            if (peek()?.type !== 'op' || peek().val !== ')') {
                throw new Error('Expected )');
            }
            consume();

            const angle = isDegree ? (arg * Math.PI) / 180 : arg;
            switch (fnName) {
                case 'sin':
                    return Math.sin(angle);
                case 'cos':
                    return Math.cos(angle);
                case 'tan':
                    return Math.tan(angle);
                case 'sqrt':
                    if (arg < 0) throw new Error('Negative sqrt');
                    return Math.sqrt(arg);
                case 'ln':
                    if (arg <= 0) throw new Error('Non-positive ln');
                    return Math.log(arg);
                case 'log':
                    if (arg <= 0) throw new Error('Non-positive log');
                    return Math.log10(arg);
                case 'abs':
                    return Math.abs(arg);
                default:
                    throw new Error('Unknown fn');
            }
        }

        if (tok.type === 'op' && tok.val === '(') {
            consume();
            const inner = parseExpr();
            if (peek()?.type !== 'op' || peek().val !== ')') {
                throw new Error('Expected )');
            }
            consume();
            return inner;
        }

        throw new Error('Unexpected token');
    };

    try {
        const result = parseExpr();
        if (pos !== tokens.length || !Number.isFinite(result)) {
            return { ok: false, value: null };
        }
        const rounded = Math.abs(result) < 1e-12 ? 0 : Number(result.toPrecision(12));
        return { ok: true, value: rounded };
    } catch {
        return { ok: false, value: null };
    }
}

export function ScientificCalculatorPanel({
    onClose,
    canInsertNumeric = false,
    onInsertValue = null,
}) {
    const { t } = usePreferences();
    const [expr, setExpr] = useState('');
    const [display, setDisplay] = useState('0');
    const [lastAns, setLastAns] = useState(0);
    const [isDeg, setIsDeg] = useState(true);
    const [hasError, setHasError] = useState(false);

    const appendToken = (token) => {
        setHasError(false);
        setExpr((prev) => prev + token);
    };

    const handleClear = () => {
        setExpr('');
        setDisplay('0');
        setHasError(false);
    };

    const handleBackspace = () => {
        setHasError(false);
        setExpr((prev) => prev.slice(0, -1));
    };

    const handleEvaluate = () => {
        if (!expr.trim()) return;
        const res = evaluateSafeMath(expr, isDeg, lastAns);
        if (!res.ok) {
            setHasError(true);
            setDisplay(t('tools.calc_error'));
            return;
        }
        setHasError(false);
        setDisplay(String(res.value));
        setLastAns(res.value);
    };

    const buttons = [
        { label: 'sin(', token: 'sin(', tone: 'fn' },
        { label: 'cos(', token: 'cos(', tone: 'fn' },
        { label: 'tan(', token: 'tan(', tone: 'fn' },
        { label: '√(', token: 'sqrt(', tone: 'fn' },
        { label: 'ln(', token: 'ln(', tone: 'fn' },
        { label: 'log(', token: 'log(', tone: 'fn' },
        { label: '(', token: '(', tone: 'fn' },
        { label: ')', token: ')', tone: 'fn' },
        { label: 'π', token: 'pi', tone: 'fn' },
        { label: 'e', token: 'e', tone: 'fn' },
        { label: '^', token: '^', tone: 'op' },
        { label: '%', token: '%', tone: 'op' },
        { label: '7', token: '7', tone: 'num' },
        { label: '8', token: '8', tone: 'num' },
        { label: '9', token: '9', tone: 'num' },
        { label: '÷', token: '/', tone: 'op' },
        { label: '4', token: '4', tone: 'num' },
        { label: '5', token: '5', tone: 'num' },
        { label: '6', token: '6', tone: 'num' },
        { label: '×', token: '*', tone: 'op' },
        { label: '1', token: '1', tone: 'num' },
        { label: '2', token: '2', tone: 'num' },
        { label: '3', token: '3', tone: 'num' },
        { label: '-', token: '-', tone: 'op' },
        { label: '0', token: '0', tone: 'num' },
        { label: '.', token: '.', tone: 'num' },
        { label: 'Ans', token: 'Ans', tone: 'fn' },
        { label: '+', token: '+', tone: 'op' },
    ];

    return (
        <div
            data-runner-tool="calculator"
            className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-md space-y-3"
        >
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Calculator className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>{t('tools.calculator')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setIsDeg((d) => !d)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-400 cursor-pointer"
                    >
                        {isDeg ? 'DEG' : 'RAD'}
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t('teacher.close_form')}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-end space-y-1" dir="ltr">
                <input
                    type="text"
                    value={expr}
                    onChange={(e) => {
                        setHasError(false);
                        setExpr(e.target.value);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            handleEvaluate();
                        }
                    }}
                    placeholder="0"
                    className="w-full bg-transparent text-end font-mono text-xs text-slate-500 dark:text-slate-400 focus:outline-none"
                />
                <div
                    className={`font-mono text-xl font-extrabold truncate ${
                        hasError ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                    }`}
                >
                    {display}
                </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5" dir="ltr">
                {buttons.map((btn) => (
                    <button
                        key={btn.label}
                        type="button"
                        onClick={() => appendToken(btn.token)}
                        className={`rounded-lg py-2 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                            btn.tone === 'op'
                                ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/30'
                                : btn.tone === 'fn'
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                    >
                        {btn.label}
                    </button>
                ))}
                <button
                    type="button"
                    onClick={handleClear}
                    className="rounded-lg bg-rose-50 dark:bg-rose-500/15 py-2 font-mono text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/25 cursor-pointer"
                >
                    AC
                </button>
                <button
                    type="button"
                    onClick={handleBackspace}
                    aria-label="Backspace"
                    className="rounded-lg bg-slate-100 dark:bg-slate-800 py-2 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                    <Delete className="h-3.5 w-3.5" />
                </button>
                <button
                    type="button"
                    onClick={handleEvaluate}
                    className="col-span-2 rounded-lg bg-indigo-600 py-2 font-mono text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
                >
                    =
                </button>
            </div>

            {canInsertNumeric && onInsertValue && !hasError && display !== '0' && (
                <button
                    type="button"
                    onClick={() => onInsertValue(display)}
                    className="w-full rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
                >
                    {t('tools.insert_result', { val: display })}
                </button>
            )}
        </div>
    );
}

export function ScratchpadPanel({ value, onChange, onClear, onClose }) {
    const { t } = usePreferences();
    const confirm = useConfirm();

    return (
        <div
            data-runner-tool="scratchpad"
            className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-md space-y-2.5"
        >
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <NotebookPen className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span>{t('tools.scratchpad')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                    {value && (
                        <button
                            type="button"
                            onClick={async () => {
                                const ok = await confirm({
                                    title: t('confirm.delete_title'),
                                    message: t('tools.clear_scratchpad_confirm'),
                                    confirmText: t('tools.clear'),
                                    tone: 'danger',
                                });
                                if (ok) {
                                    onClear();
                                }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                            <Eraser className="h-3 w-3" />
                            {t('tools.clear')}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t('teacher.close_form')}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>

            <textarea
                rows={6}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={t('tools.scratchpad_placeholder')}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-amber-50/40 dark:bg-slate-950 px-3 py-2.5 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>{t('tools.scratchpad_saved')}</span>
                <span dir="ltr">{value.length} chars</span>
            </div>
        </div>
    );
}

export function RunnerToolbarStrip({
    showCalculator,
    onToggleCalculator,
    showScratchpad,
    onToggleScratchpad,
    fontScale,
    onChangeFontScale,
    highContrast,
    onToggleHighContrast,
    onOpenShortcuts,
}) {
    const { t } = usePreferences();

    const scales = [
        { id: 'sm', label: 'A-' },
        { id: 'base', label: 'A' },
        { id: 'lg', label: 'A+' },
        { id: 'xl', label: 'A++' },
    ];

    return (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={onToggleCalculator}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        showCalculator
                            ? 'bg-indigo-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                >
                    <Calculator className="h-3.5 w-3.5" />
                    <span>{t('tools.calculator')}</span>
                </button>

                <button
                    type="button"
                    onClick={onToggleScratchpad}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        showScratchpad
                            ? 'bg-amber-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                >
                    <NotebookPen className="h-3.5 w-3.5" />
                    <span>{t('tools.scratchpad')}</span>
                </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <div
                    className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5"
                    role="group"
                    aria-label={t('tools.font_size')}
                >
                    <Type className="h-3.5 w-3.5 text-slate-400 mx-1.5" />
                    {scales.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            onClick={() => onChangeFontScale(s.id)}
                            className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                                fontScale === s.id
                                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    onClick={onToggleHighContrast}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        highContrast
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                            : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                >
                    <Contrast className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t('tools.high_contrast')}</span>
                </button>

                <button
                    type="button"
                    onClick={onOpenShortcuts}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                    <Keyboard className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t('tools.shortcuts_btn')}</span>
                </button>
            </div>
        </div>
    );
}

export function ShortcutsModal({ isPractice = false, onClose }) {
    const { t } = usePreferences();

    useEffect(() => {
        const onEsc = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onEsc);
        return () => window.removeEventListener('keydown', onEsc);
    }, [onClose]);

    const rows = [
        { keys: '1–4 / A–D', desc: t('tools.sc_select_option') },
        { keys: 'Enter', desc: t('tools.sc_submit') },
        { keys: 'Alt + C', desc: t('tools.sc_calc') },
        { keys: 'Alt + S', desc: t('tools.sc_scratchpad') },
        ...(isPractice ? [{ keys: 'Alt + H', desc: t('tools.sc_hint') }] : []),
        { keys: '?', desc: t('tools.sc_help') },
    ];

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={t('tools.shortcuts_title')}
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
            <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Keyboard className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        {t('tools.shortcuts_title')}
                    </h3>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t('teacher.close_form')}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {rows.map((r) => (
                        <div key={r.keys} className="py-2.5 flex items-center justify-between gap-3">
                            <span className="text-slate-700 dark:text-slate-200">{r.desc}</span>
                            <kbd
                                dir="ltr"
                                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2 py-1 font-mono text-[11px] font-bold text-slate-800 dark:text-slate-100"
                            >
                                {r.keys}
                            </kbd>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
