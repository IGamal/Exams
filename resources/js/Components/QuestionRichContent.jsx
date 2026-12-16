import { Image as ImageIcon, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { usePreferences } from '../Contexts/PreferencesContext';
import CodeHighlighter from './CodeHighlighter';

export default function QuestionRichContent({
    imageUrl = null,
    audioUrl = null,
    codeSnippet = null,
    disableCopy = false,
}) {
    const { t } = usePreferences();
    const audioRef = useRef(null);
    const [playbackRate, setPlaybackRate] = useState(1);

    if (!imageUrl && !audioUrl && !codeSnippet) {
        return null;
    }

    const changeRate = (rate) => {
        setPlaybackRate(rate);
        if (audioRef.current) {
            audioRef.current.playbackRate = rate;
        }
    };

    useEffect(() => {
        if (audioRef.current) {
            audioRef.current.playbackRate = playbackRate;
        }
    }, [audioUrl, playbackRate]);

    return (
        <div className="space-y-3">
            {imageUrl && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-2.5 inline-block max-w-full">
                    <a href={imageUrl} target="_blank" rel="noreferrer" className="block group">
                        <img
                            src={imageUrl}
                            alt={t('question.view_full_image')}
                            className="max-h-72 rounded-lg object-contain mx-auto"
                        />
                        <span className="mt-1.5 flex items-center justify-center gap-1 text-[10px] font-medium text-slate-400 group-hover:text-indigo-500">
                            <ImageIcon className="h-3 w-3" />
                            <span>{t('question.view_full_image')}</span>
                        </span>
                    </a>
                </div>
            )}

            {audioUrl && (
                <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/30 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                            <Volume2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                            {t('question.audio_clip')}
                        </span>
                        <div className="flex items-center gap-1" dir="ltr">
                            {[0.75, 1, 1.25, 1.5].map((rate) => (
                                <button
                                    key={rate}
                                    type="button"
                                    onClick={() => changeRate(rate)}
                                    className={`rounded-md px-2 py-0.5 text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                                        playbackRate === rate
                                            ? 'bg-indigo-600 text-white'
                                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                    }`}
                                >
                                    {rate}x
                                </button>
                            ))}
                        </div>
                    </div>
                    <audio
                        key={audioUrl}
                        ref={audioRef}
                        controls
                        preload="metadata"
                        src={audioUrl}
                        className="w-full h-10"
                    />
                </div>
            )}

            {codeSnippet && <CodeHighlighter code={codeSnippet} disableCopy={disableCopy} />}
        </div>
    );
}
