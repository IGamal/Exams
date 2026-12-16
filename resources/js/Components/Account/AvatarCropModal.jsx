import { Check, Maximize2, Minimize2, RotateCw, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';

const FRAME_SIZE = 280;
const OUTPUT_SIZE = 512;

export default function AvatarCropModal({ src, fileName = 'avatar.webp', onCancel, onApply }) {
    const { t } = usePreferences();

    const imgRef = useRef(null);
    const dragState = useRef({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

    const [natural, setNatural] = useState({ width: 0, height: 0 });
    const [zoom, setZoom] = useState(1);
    const [rotation, setRotation] = useState(0);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [saving, setSaving] = useState(false);

    const effectiveW = rotation % 180 === 0 ? natural.width : natural.height;
    const effectiveH = rotation % 180 === 0 ? natural.height : natural.width;

    const coverScale =
        effectiveW > 0 && effectiveH > 0 ? Math.max(FRAME_SIZE / effectiveW, FRAME_SIZE / effectiveH) : 1;
    const containScale =
        effectiveW > 0 && effectiveH > 0 ? Math.min(FRAME_SIZE / effectiveW, FRAME_SIZE / effectiveH) : 1;

    const minZoom = Math.min(1, Math.max(0.25, containScale / coverScale));
    const maxZoom = 3;
    const displayScale = coverScale * zoom;

    const clampOffset = useCallback(
        (nextX, nextY, nextZoom = zoom, nextRotation = rotation) => {
            if (!natural.width || !natural.height) {
                return { x: 0, y: 0 };
            }
            const effW = nextRotation % 180 === 0 ? natural.width : natural.height;
            const effH = nextRotation % 180 === 0 ? natural.height : natural.width;
            const cScale = Math.max(FRAME_SIZE / effW, FRAME_SIZE / effH);
            const scale = cScale * nextZoom;
            const maxX = Math.max(0, (effW * scale - FRAME_SIZE) / 2);
            const maxY = Math.max(0, (effH * scale - FRAME_SIZE) / 2);

            return {
                x: Math.min(maxX, Math.max(-maxX, nextX)),
                y: Math.min(maxY, Math.max(-maxY, nextY)),
            };
        },
        [natural.height, natural.width, rotation, zoom]
    );

    useEffect(() => {
        setOffset((prev) => clampOffset(prev.x, prev.y, zoom, rotation));
    }, [zoom, rotation, clampOffset]);

    const handleImageLoad = (e) => {
        const img = e.currentTarget;
        setNatural({ width: img.naturalWidth, height: img.naturalHeight });
        setZoom(1);
        setRotation(0);
        setOffset({ x: 0, y: 0 });
    };

    const handlePointerDown = (e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragState.current = {
            dragging: true,
            startX: e.clientX,
            startY: e.clientY,
            origX: offset.x,
            origY: offset.y,
        };
    };

    const handlePointerMove = (e) => {
        if (!dragState.current.dragging) return;
        const dx = e.clientX - dragState.current.startX;
        const dy = e.clientY - dragState.current.startY;
        setOffset(clampOffset(dragState.current.origX + dx, dragState.current.origY + dy));
    };

    const handlePointerUp = (e) => {
        if (dragState.current.dragging) {
            dragState.current.dragging = false;
            try {
                e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
                // ignore if pointer already released
            }
        }
    };

    const handleWheel = (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.08 : -0.08;
        setZoom((prev) => Number(Math.min(maxZoom, Math.max(minZoom, prev + delta)).toFixed(3)));
    };

    const handleFillFrame = () => {
        setZoom(1);
        setOffset({ x: 0, y: 0 });
    };

    const handleFitFrame = () => {
        setZoom(Number(minZoom.toFixed(3)));
        setOffset({ x: 0, y: 0 });
    };

    const handleRotate = () => {
        setRotation((r) => (r + 90) % 360);
    };

    const handleReset = () => {
        setZoom(1);
        setRotation(0);
        setOffset({ x: 0, y: 0 });
    };

    const applyCrop = () => {
        const img = imgRef.current;
        if (!img || !natural.width || !natural.height || saving) return;

        setSaving(true);
        const canvas = document.createElement('canvas');
        canvas.width = OUTPUT_SIZE;
        canvas.height = OUTPUT_SIZE;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
            setSaving(false);
            return;
        }

        const ratio = OUTPUT_SIZE / FRAME_SIZE;
        ctx.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        ctx.save();
        ctx.translate(OUTPUT_SIZE / 2 + offset.x * ratio, OUTPUT_SIZE / 2 + offset.y * ratio);
        ctx.rotate((rotation * Math.PI) / 180);
        const drawW = natural.width * displayScale * ratio;
        const drawH = natural.height * displayScale * ratio;
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        const baseName = fileName.replace(/\.[^.]+$/, '') || 'avatar';

        const finishWithBlob = (blob, mime, ext) => {
            setSaving(false);
            if (!blob) return;
            const croppedFile = new File([blob], `${baseName}-cropped.${ext}`, { type: mime });
            onApply(croppedFile);
        };

        canvas.toBlob(
            (blob) => {
                if (blob) {
                    finishWithBlob(blob, 'image/webp', 'webp');
                } else {
                    canvas.toBlob(
                        (pngBlob) => finishWithBlob(pngBlob, 'image/png', 'png'),
                        'image/png'
                    );
                }
            },
            'image/webp',
            0.92
        );
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {t('account.crop_title')}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t('account.crop_sub')}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onCancel}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Crop Frame Stage */}
                <div className="p-5 space-y-5">
                    <div className="flex justify-center">
                        <div
                            dir="ltr"
                            onPointerDown={handlePointerDown}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerCancel={handlePointerUp}
                            onWheel={handleWheel}
                            style={{ width: FRAME_SIZE, height: FRAME_SIZE }}
                            className="relative overflow-hidden rounded-2xl border-2 border-indigo-500/80 dark:border-indigo-400/80 bg-slate-100 dark:bg-slate-950 select-none touch-none cursor-grab active:cursor-grabbing shadow-inner"
                        >
                            {src && (
                                <img
                                    ref={imgRef}
                                    src={src}
                                    alt="Crop preview"
                                    onLoad={handleImageLoad}
                                    draggable={false}
                                    style={{
                                        position: 'absolute',
                                        left: '50%',
                                        top: '50%',
                                        width: natural.width ? `${natural.width * displayScale}px` : 'auto',
                                        height: natural.height ? `${natural.height * displayScale}px` : 'auto',
                                        maxWidth: 'none',
                                        transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) rotate(${rotation}deg)`,
                                    }}
                                    className="pointer-events-none"
                                />
                            )}

                            {/* Rule-of-thirds & avatar safe-frame overlay */}
                            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                                <div className="border-e border-b border-white/25" />
                                <div className="border-e border-b border-white/25" />
                                <div className="border-b border-white/25" />
                                <div className="border-e border-b border-white/25" />
                                <div className="border-e border-b border-white/25" />
                                <div className="border-b border-white/25" />
                                <div className="border-e border-white/25" />
                                <div className="border-e border-white/25" />
                                <div />
                            </div>
                        </div>
                    </div>

                    {/* Zoom Control */}
                    <div className="space-y-2" dir="ltr">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <span>{t('account.crop_zoom')}</span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {Math.round(zoom * 100)}%
                            </span>
                        </div>
                        <div className="flex items-center gap-3">
                            <ZoomOut className="h-4 w-4 text-slate-400 shrink-0" />
                            <input
                                type="range"
                                min={minZoom}
                                max={maxZoom}
                                step={0.01}
                                value={zoom}
                                onChange={(e) => setZoom(parseFloat(e.target.value))}
                                className="flex-1 accent-indigo-600 cursor-pointer"
                            />
                            <ZoomIn className="h-4 w-4 text-slate-400 shrink-0" />
                        </div>
                    </div>

                    {/* Fit / Fill / Rotate / Reset Actions */}
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                            type="button"
                            onClick={handleFillFrame}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                            <Maximize2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            {t('account.crop_fill')}
                        </button>
                        <button
                            type="button"
                            onClick={handleFitFrame}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                            <Minimize2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            {t('account.crop_fit')}
                        </button>
                        <button
                            type="button"
                            onClick={handleRotate}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                            <RotateCw className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            {t('account.crop_rotate')}
                        </button>
                        <button
                            type="button"
                            onClick={handleReset}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                            <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                            {t('account.crop_reset')}
                        </button>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        {t('teacher.cancel')}
                    </button>
                    <button
                        type="button"
                        onClick={applyCrop}
                        disabled={saving || !natural.width}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                    >
                        <Check className="h-3.5 w-3.5" />
                        {t('account.crop_apply')}
                    </button>
                </div>
            </div>
        </div>
    );
}
