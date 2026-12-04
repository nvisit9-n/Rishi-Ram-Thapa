import { ChangeEvent, PointerEvent, WheelEvent, useEffect, useRef, useState } from 'react';
import {
  Check,
  FlipHorizontal2,
  ImagePlus,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { readFileAsDataUrl, validateImageFile } from '../utils/fileHelpers';

export type CropShape = 'circle' | 'rect';

interface ImageEditorModalProps {
  isOpen: boolean;
  initialImageUrl: string | null;
  title?: string;
  aspectRatio?: number; // width / height, e.g. 1 for square/circle, 4/3 for portfolio, 16/9 for banner
  shape?: CropShape;
  onSave: (croppedDataUrl: string) => void;
  onRemove?: () => void;
  onClose: () => void;
}

export function ImageEditorModal({
  isOpen,
  initialImageUrl,
  title = 'Adjust, Zoom & Crop Image',
  aspectRatio = 1,
  shape = 'rect',
  onSave,
  onRemove,
  onClose,
}: ImageEditorModalProps) {
  const [sourceUrl, setSourceUrl] = useState<string>(initialImageUrl || '');
  const [zoom, setZoom] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [rotation, setRotation] = useState<number>(0);
  const [flipX, setFlipX] = useState<boolean>(false);
  const [selectedAspect, setSelectedAspect] = useState<number>(aspectRatio);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dragStartRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSourceUrl(initialImageUrl || '');
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setRotation(0);
    setFlipX(false);
    setSelectedAspect(aspectRatio);
    setErrorMsg(null);
  }, [isOpen, initialImageUrl, aspectRatio]);

  useEffect(() => {
    if (!sourceUrl) {
      setNaturalSize(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
      setErrorMsg(null);
    };
    img.onerror = () => {
      setNaturalSize(null);
      setErrorMsg('Could not load image for editing. Try uploading a local image file.');
    };
    img.src = sourceUrl;
  }, [sourceUrl]);

  useEffect(() => {
    if (!isOpen || !sourceUrl || !frameRef.current) return;
    const el = frameRef.current;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setFrameSize({ w: rect.width, h: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, [isOpen, sourceUrl, selectedAspect, shape]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const check = await validateImageFile(file);
      if (!check.valid) {
        setErrorMsg(check.error || 'Unsupported image file.');
        return;
      }
      const dataUrl = await readFileAsDataUrl(file);
      setSourceUrl(dataUrl);
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setRotation(0);
      setFlipX(false);
      setErrorMsg(null);
    } catch {
      setErrorMsg('Failed to read selected file.');
    } finally {
      event.target.value = '';
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!sourceUrl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startX: offsetX,
      startY: offsetY,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffsetX(Math.max(-280, Math.min(280, dragStartRef.current.startX + dx)));
    setOffsetY(Math.max(-280, Math.min(280, dragStartRef.current.startY + dy)));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleWheelZoom = (e: WheelEvent<HTMLDivElement>) => {
    if (!sourceUrl) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    setZoom((z) => Math.min(3, Math.max(1, Number((z + delta).toFixed(2)))));
  };

  const handleResetTransforms = () => {
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setRotation(0);
    setFlipX(false);
  };

  const handleApplyCrop = () => {
    if (!sourceUrl || !naturalSize || !frameRef.current) return;

    const img = new Image();
    img.onload = () => {
      const frameRect = frameRef.current!.getBoundingClientRect();
      const frameW = Math.max(1, frameRect.width);
      const frameH = Math.max(1, frameRect.height);

      // Output sharp high-DPI web resolution without over-compressing natural facial detail
      const outW = shape === 'circle' ? 960 : 1200;
      const outH = Math.round(outW / selectedAspect);

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outW, outH);

      // Compute base cover scale inside the preview frame
      const isQuarterTurn = rotation % 180 !== 0;
      const effW = isQuarterTurn ? img.naturalHeight : img.naturalWidth;
      const effH = isQuarterTurn ? img.naturalWidth : img.naturalHeight;

      const coverScaleFrame = Math.max(frameW / effW, frameH / effH);
      const scaleRatioToOutput = outW / frameW;

      ctx.save();
      ctx.translate(
        outW / 2 + offsetX * scaleRatioToOutput,
        outH / 2 + offsetY * scaleRatioToOutput
      );
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipX ? -1 : 1, 1);

      const drawScale = coverScaleFrame * zoom * scaleRatioToOutput;
      const drawW = img.naturalWidth * drawScale;
      const drawH = img.naturalHeight * drawScale;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      let resultDataUrl = canvas.toDataURL('image/webp', 0.92);
      if (!resultDataUrl.startsWith('data:image/webp')) {
        resultDataUrl = canvas.toDataURL('image/jpeg', 0.92);
      }
      if (resultDataUrl.length > 550000) {
        const lighter = canvas.toDataURL('image/webp', 0.84);
        resultDataUrl = lighter.startsWith('data:image/webp')
          ? lighter
          : canvas.toDataURL('image/jpeg', 0.84);
      }
      onSave(resultDataUrl);
      onClose();
    };
    img.onerror = () => {
      setErrorMsg('Unable to export cropped image.');
    };
    img.src = sourceUrl;
  };

  // Compute exact CSS dimensions so rotated/cropped preview matches canvas export 1:1
  const getPreviewImageStyle = () => {
    const baseTransform = `translate(-50%, -50%) translate(${offsetX}px, ${offsetY}px) scale(${zoom}) rotate(${rotation}deg) scaleX(${
      flipX ? -1 : 1
    })`;

    if (!naturalSize || !frameSize) {
      return {
        position: 'absolute' as const,
        top: '50%',
        left: '50%',
        width: '100%',
        height: '100%',
        objectFit: 'cover' as const,
        transform: baseTransform,
      };
    }

    const frameW = Math.max(1, frameSize.w);
    const frameH = Math.max(1, frameSize.h);
    const isQuarterTurn = rotation % 180 !== 0;
    const effW = isQuarterTurn ? naturalSize.h : naturalSize.w;
    const effH = isQuarterTurn ? naturalSize.w : naturalSize.h;
    const coverScale = Math.max(frameW / effW, frameH / effH);

    return {
      position: 'absolute' as const,
      top: '50%',
      left: '50%',
      width: `${naturalSize.w * coverScale}px`,
      height: `${naturalSize.h * coverScale}px`,
      maxWidth: 'none',
      maxHeight: 'none',
      transform: baseTransform,
    };
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-editor-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-[#0B1933] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="image-editor-title"
              className="text-base font-bold text-[var(--brand-primary)] dark:text-white"
            >
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Drag image to reposition · Use slider to zoom in or out
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image editor"
            className="inline-flex items-center justify-center w-9 h-9 text-slate-500 hover:text-[var(--brand-primary)] dark:text-slate-400 dark:hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Interactive Crop Viewport */}
          <div className="flex flex-col items-center justify-center bg-slate-100 dark:bg-[#060E1F] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6">
            {sourceUrl ? (
              <div
                ref={frameRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onWheel={handleWheelZoom}
                style={{
                  aspectRatio: String(selectedAspect),
                  maxWidth:
                    shape === 'circle'
                      ? '280px'
                      : selectedAspect < 1
                        ? '320px'
                        : '460px',
                }}
                className={`relative w-full overflow-hidden border-2 border-[var(--brand-accent)] bg-slate-900 select-none touch-none ${
                  shape === 'circle' ? 'rounded-full' : 'rounded-lg'
                } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
              >
                <img
                  src={sourceUrl}
                  alt="Editable preview"
                  draggable={false}
                  style={getPreviewImageStyle()}
                  className="pointer-events-none select-none transition-transform duration-75 ease-out"
                />

                {/* Subtle Rule-of-Thirds Alignment Guides */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-30"
                >
                  <div className="border-r border-b border-white/50" />
                  <div className="border-r border-b border-white/50" />
                  <div className="border-b border-white/50" />
                  <div className="border-r border-b border-white/50" />
                  <div className="border-r border-b border-white/50" />
                  <div className="border-b border-white/50" />
                  <div className="border-r border-white/50" />
                  <div className="border-r border-white/50" />
                  <div />
                </div>
              </div>
            ) : (
              <div className="py-12 text-center space-y-3">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  Select an image to zoom, position, and save
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-lg"
                >
                  <ImagePlus className="w-4 h-4" aria-hidden="true" />
                  <span>Choose Image File</span>
                </button>
              </div>
            )}
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {errorMsg}
            </p>
          )}

          {/* Controls: Zoom Slider, Pan Sliders, Rotate, Flip, Aspect */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[var(--brand-accent)]"
              >
                <ZoomOut className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="flex-1">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  <span>Zoom</span>
                  <span className="font-mono tabular-nums">{zoom.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  aria-label="Image zoom level"
                  className="w-full accent-[var(--brand-accent)]"
                />
              </div>

              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[var(--brand-accent)]"
              >
                <ZoomIn className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Fine Position & Transform Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--brand-primary)] dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                  <span>Choose New Photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  title="Rotate 90°"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--brand-primary)] dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg"
                >
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Rotate</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFlipX((f) => !f)}
                  title="Flip Horizontal"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--brand-primary)] dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Flip</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetTransforms}
                  title="Reset zoom and position"
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-500 hover:text-[var(--brand-primary)] dark:text-slate-400 dark:hover:text-white rounded-lg"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>

              {shape !== 'circle' && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {[
                    { label: '6:7', ratio: 6 / 7 },
                    { label: '1:1', ratio: 1 },
                    { label: '4:3', ratio: 4 / 3 },
                    { label: '16:9', ratio: 16 / 9 },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setSelectedAspect(opt.ratio)}
                      className={`px-2.5 py-1.5 rounded-md font-mono text-[11px] font-medium border transition-colors ${
                        Math.abs(selectedAspect - opt.ratio) < 0.02
                          ? 'bg-[var(--brand-accent)] text-white border-[var(--brand-accent)]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-6 py-4 border-t border-slate-200 dark:border-slate-800">
          <div>
            {onRemove && initialImageUrl && (
              <button
                type="button"
                onClick={() => {
                  onRemove();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove Photo</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!sourceUrl}
              onClick={handleApplyCrop}
              className="inline-flex items-center gap-1.5 px-5 py-2 min-h-[40px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-90 disabled:opacity-40 rounded-lg transition-opacity"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Apply &amp; Save Image</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
