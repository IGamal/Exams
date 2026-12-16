import { Fragment, useEffect, useState } from 'react';

const LATEX_SYMBOLS = {
    '\\alpha': 'α',
    '\\beta': 'β',
    '\\gamma': 'γ',
    '\\delta': 'δ',
    '\\epsilon': 'ε',
    '\\varepsilon': 'ε',
    '\\theta': 'θ',
    '\\lambda': 'λ',
    '\\mu': 'μ',
    '\\pi': 'π',
    '\\rho': 'ρ',
    '\\sigma': 'σ',
    '\\phi': 'φ',
    '\\omega': 'ω',
    '\\Delta': 'Δ',
    '\\Theta': 'Θ',
    '\\Sigma': 'Σ',
    '\\Omega': 'Ω',
    '\\sum': '∑',
    '\\prod': '∏',
    '\\int': '∫',
    '\\infty': '∞',
    '\\pm': '±',
    '\\times': '×',
    '\\cdot': '·',
    '\\div': '÷',
    '\\le': '≤',
    '\\leq': '≤',
    '\\ge': '≥',
    '\\geq': '≥',
    '\\neq': '≠',
    '\\ne': '≠',
    '\\approx': '≈',
    '\\equiv': '≡',
    '\\to': '→',
    '\\rightarrow': '→',
    '\\leftarrow': '←',
    '\\Rightarrow': '⇒',
    '\\in': '∈',
    '\\notin': '∉',
    '\\subset': '⊂',
    '\\subseteq': '⊆',
    '\\cup': '∪',
    '\\cap': '∩',
    '\\forall': '∀',
    '\\exists': '∃',
    '\\partial': '∂',
    '\\nabla': '∇',
    '\\degree': '°',
};

function escapeHtml(str) {
    return str
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function fallbackLatexToHtml(expr) {
    let out = escapeHtml(expr.trim());

    out = out.replace(/\\text\{([^{}]+)\}/g, '<span class="font-sans not-italic">$1</span>');
    out = out.replace(/\\mathbf\{([^{}]+)\}/g, '<strong class="font-bold">$1</strong>');
    out = out.replace(
        /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
        '<span class="inline-flex flex-col items-center align-middle mx-0.5 leading-none text-[0.88em]"><span class="border-b border-current px-1 pb-0.5">$1</span><span class="px-1 pt-0.5">$2</span></span>'
    );
    out = out.replace(
        /\\sqrt\{([^{}]+)\}/g,
        '<span class="inline-flex items-baseline">√<span class="border-t border-current px-0.5">$1</span></span>'
    );

    Object.entries(LATEX_SYMBOLS).forEach(([cmd, symbol]) => {
        out = out.replaceAll(cmd, symbol);
    });

    out = out.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>');
    out = out.replace(/\^([a-zA-Z0-9+-])/g, '<sup>$1</sup>');
    out = out.replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>');
    out = out.replace(/_([a-zA-Z0-9+-])/g, '<sub>$1</sub>');

    return out;
}

function renderLatexToHtml(expr, displayMode) {
    if (typeof window !== 'undefined' && window.katex && typeof window.katex.renderToString === 'function') {
        try {
            return window.katex.renderToString(expr, {
                displayMode,
                throwOnError: false,
                strict: false,
            });
        } catch {
            // Fall back to lightweight formatter
        }
    }

    const html = fallbackLatexToHtml(expr);
    return `<span class="font-serif italic tracking-wide">${html}</span>`;
}

function tokenizeMath(text) {
    if (!text || typeof text !== 'string') {
        return [{ type: 'text', value: String(text ?? '') }];
    }

    // Matches: $$...$$, \[...\], \(...\), or $...$ (non-empty without leading/trailing whitespace)
    const regex = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)([^\$\n]+?)(?<!\s)\$)/g;
    const segments = [];
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
        if (match.index > lastIndex) {
            segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
        }

        const raw = match[0];
        if (raw.startsWith('$$') && raw.endsWith('$$')) {
            segments.push({ type: 'math', display: true, value: raw.slice(2, -2) });
        } else if (raw.startsWith('\\[') && raw.endsWith('\\]')) {
            segments.push({ type: 'math', display: true, value: raw.slice(2, -2) });
        } else if (raw.startsWith('\\(') && raw.endsWith('\\)')) {
            segments.push({ type: 'math', display: false, value: raw.slice(2, -2) });
        } else {
            segments.push({ type: 'math', display: false, value: raw.slice(1, -1) });
        }

        lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
        segments.push({ type: 'text', value: text.slice(lastIndex) });
    }

    return segments;
}

export default function RichTextRenderer({ text, className = '', inline = false }) {
    const [katexReady, setKatexReady] = useState(
        () => typeof window !== 'undefined' && Boolean(window.katex)
    );

    useEffect(() => {
        if (katexReady || typeof window === 'undefined') return undefined;
        const timer = setInterval(() => {
            if (window.katex) {
                setKatexReady(true);
                clearInterval(timer);
            }
        }, 250);
        const stopTimer = setTimeout(() => clearInterval(timer), 4000);
        return () => {
            clearInterval(timer);
            clearTimeout(stopTimer);
        };
    }, [katexReady]);

    const segments = tokenizeMath(text);
    const Wrapper = inline ? 'span' : 'div';

    return (
        <Wrapper className={className}>
            {segments.map((seg, idx) => {
                if (seg.type === 'text') {
                    return <Fragment key={idx}>{seg.value}</Fragment>;
                }

                const html = renderLatexToHtml(seg.value, seg.display);
                if (seg.display && !inline) {
                    return (
                        <div
                            key={idx}
                            dir="ltr"
                            className="my-2 overflow-x-auto text-center py-1"
                            dangerouslySetInnerHTML={{ __html: html }}
                        />
                    );
                }

                return (
                    <span
                        key={idx}
                        dir="ltr"
                        className="inline-block align-baseline mx-0.5"
                        dangerouslySetInnerHTML={{ __html: html }}
                    />
                );
            })}
        </Wrapper>
    );
}
