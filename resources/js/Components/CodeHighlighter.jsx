import { Check, Code2, Copy } from 'lucide-react';
import { useState } from 'react';
import { usePreferences } from '../Contexts/PreferencesContext';
import { copyTextToClipboard } from '../utils/clipboard';

const KEYWORDS = new Set([
    'function', 'return', 'const', 'let', 'var', 'if', 'else', 'elseif', 'for', 'foreach',
    'while', 'do', 'switch', 'case', 'break', 'continue', 'class', 'interface', 'trait',
    'extends', 'implements', 'public', 'private', 'protected', 'static', 'readonly', 'final',
    'abstract', 'new', 'try', 'catch', 'finally', 'throw', 'async', 'await', 'import',
    'export', 'from', 'default', 'use', 'namespace', 'def', 'elif', 'lambda', 'pass',
    'yield', 'in', 'is', 'not', 'and', 'or', 'true', 'false', 'null', 'nil', 'None',
    'True', 'False', 'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT', 'RIGHT', 'INNER',
    'ON', 'GROUP', 'BY', 'ORDER', 'LIMIT', 'OFFSET', 'INSERT', 'INTO', 'VALUES',
    'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'INDEX', 'ALTER', 'DROP', 'AS',
    'AND', 'OR', 'NOT', 'NULL', 'DESC', 'ASC', 'COUNT', 'AVG', 'SUM', 'EXPLAIN',
    'int', 'string', 'bool', 'float', 'void', 'array', 'mixed', 'self', 'fn', 'match',
]);

function highlightLine(line) {
    const tokens = [];
    const tokenRegex =
        /(\/\/.*$|#.*$|--.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\$[a-zA-Z_]\w*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/gm;
    let last = 0;
    let match;

    while ((match = tokenRegex.exec(line)) !== null) {
        if (match.index > last) {
            tokens.push({ type: 'plain', text: line.slice(last, match.index) });
        }

        const val = match[0];
        if (val.startsWith('//') || val.startsWith('#') || val.startsWith('--')) {
            tokens.push({ type: 'comment', text: val });
        } else if (val.startsWith('"') || val.startsWith("'") || val.startsWith('`')) {
            tokens.push({ type: 'string', text: val });
        } else if (val.startsWith('$')) {
            tokens.push({ type: 'variable', text: val });
        } else if (/^\d/.test(val)) {
            tokens.push({ type: 'number', text: val });
        } else if (KEYWORDS.has(val)) {
            tokens.push({ type: 'keyword', text: val });
        } else if (/^[A-Z][A-Za-z0-9_]*$/.test(val)) {
            tokens.push({ type: 'type', text: val });
        } else {
            tokens.push({ type: 'plain', text: val });
        }

        last = tokenRegex.lastIndex;
    }

    if (last < line.length) {
        tokens.push({ type: 'plain', text: line.slice(last) });
    }

    return tokens;
}

const TOKEN_CLASSES = {
    plain: 'text-slate-100',
    comment: 'text-slate-400 italic',
    string: 'text-emerald-300',
    variable: 'text-cyan-300',
    number: 'text-amber-300',
    keyword: 'text-indigo-300 font-semibold',
    type: 'text-sky-300',
};

export default function CodeHighlighter({ code, disableCopy = false }) {
    const { t } = usePreferences();
    const [copied, setCopied] = useState(false);

    if (!code) return null;

    const lines = String(code).split(/\r?\n/);

    const copyCode = async () => {
        if (disableCopy) return;
        const ok = await copyTextToClipboard(code);
        if (ok) {
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        }
    };

    return (
        <div
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-slate-950 text-slate-100 overflow-hidden shadow-xs"
            dir="ltr"
        >
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                    <Code2 className="h-3 w-3 text-indigo-400" />
                    <span>{t('question.code_snippet')}</span>
                </span>
                {!disableCopy && (
                    <button
                        type="button"
                        onClick={copyCode}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                    >
                        {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        <span>{copied ? t('question.copied') : t('question.copy')}</span>
                    </button>
                )}
            </div>
            <div className="p-3.5 text-xs sm:text-sm font-mono overflow-x-auto leading-relaxed">
                <table className="w-full border-collapse">
                    <tbody>
                        {lines.map((line, lineIdx) => (
                            <tr key={lineIdx}>
                                <td className="select-none pe-3 text-end text-[11px] text-slate-500 align-top w-7">
                                    {lineIdx + 1}
                                </td>
                                <td className="whitespace-pre">
                                    {line === ''
                                        ? ' '
                                        : highlightLine(line).map((tok, tokIdx) => (
                                              <span key={tokIdx} className={TOKEN_CLASSES[tok.type] || TOKEN_CLASSES.plain}>
                                                  {tok.text}
                                              </span>
                                          ))}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
