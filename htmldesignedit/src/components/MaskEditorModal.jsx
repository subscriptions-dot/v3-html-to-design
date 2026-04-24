import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Layers3, Brush, Eraser, Check, Eye, EyeOff, MousePointer2 } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { MaskPaintingHandler } from '../utils/maskPaintingHandler';
import { Dialog, DialogContent } from './ui/dialog';
import { showToast } from './toastService';

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

const createAlphaMaskCanvas = (maskCanvas) => {
  if (!maskCanvas) return null;
  const srcCtx = maskCanvas.getContext('2d');
  if (!srcCtx) return null;

  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = maskCanvas.width;
  alphaCanvas.height = maskCanvas.height;
  const alphaCtx = alphaCanvas.getContext('2d');
  if (!alphaCtx) return null;

  const imageData = srcCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
  const { data } = imageData;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = Math.max(data[i], data[i + 1], data[i + 2]);
    data[i] = 255;
    data[i + 1] = 255;
    data[i + 2] = 255;
    data[i + 3] = alpha;
  }
  alphaCtx.putImageData(imageData, 0, 0);
  return alphaCanvas;
};

const createMaskedPreviewDataUrl = (sourceImage, maskCanvas, width, height) => {
  const alphaMask = createAlphaMaskCanvas(maskCanvas);
  if (!sourceImage || !alphaMask) return null;

  const subjectCanvas = document.createElement('canvas');
  subjectCanvas.width = width;
  subjectCanvas.height = height;
  const subjectCtx = subjectCanvas.getContext('2d');
  if (!subjectCtx) return null;

  subjectCtx.drawImage(sourceImage, 0, 0, width, height);
  subjectCtx.globalCompositeOperation = 'destination-in';
  subjectCtx.drawImage(alphaMask, 0, 0, width, height);
  return subjectCanvas.toDataURL('image/png');
};

export default function MaskEditorModal() {
  const {
    activeMaskLayerId,
    nodes,
    setActiveMaskLayerId,
    setActiveTool,
    brushSize,
    brushHardness,
    brushOpacity,
    setBrushSize,
    setBrushHardness,
    setBrushOpacity,
    activeColor,
    setActiveColor,
    updateLayerMaskSrc,
    pushHistory,
  } = useEditorStore();

  const node = nodes.find((n) => n.id === activeMaskLayerId) || null;
  const canvasRef = useRef(null);
  const workspaceRef = useRef(null);
  const handlerRef = useRef(new MaskPaintingHandler());
  const sourceImageRef = useRef(null);
  const alphaMaskCanvasRef = useRef(null);
  const alphaMaskDirtyRef = useRef(true);
  const rafRef = useRef(null);
  const pointerDownRef = useRef(false);
  const [previewMode, setPreviewMode] = useState('overlay');
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cursorPoint, setCursorPoint] = useState(null);

  const maskWidth = Math.max(1, Math.round(node?.w || node?.width || 1));
  const maskHeight = Math.max(1, Math.round(node?.h || node?.height || 1));
  const maskLabel = node?.name || 'Layer';

  const drawPreview = useCallback(() => {
    const canvas = canvasRef.current;
    const source = sourceImageRef.current;
    const handler = handlerRef.current;
    if (!canvas || !source || !handler.maskCanvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const bgColor = '#10131a';
    const getAlphaMaskCanvas = () => {
      const maskCanvas = handler.maskCanvas;
      if (!maskCanvas) return null;
      if (
        !alphaMaskCanvasRef.current ||
        alphaMaskCanvasRef.current.width !== maskCanvas.width ||
        alphaMaskCanvasRef.current.height !== maskCanvas.height
      ) {
        alphaMaskCanvasRef.current = document.createElement('canvas');
        alphaMaskCanvasRef.current.width = maskCanvas.width;
        alphaMaskCanvasRef.current.height = maskCanvas.height;
        alphaMaskDirtyRef.current = true;
      }

      if (!alphaMaskDirtyRef.current) {
        return alphaMaskCanvasRef.current;
      }

      const srcCtx = maskCanvas.getContext('2d');
      const dstCtx = alphaMaskCanvasRef.current.getContext('2d');
      if (!srcCtx || !dstCtx) return null;

      const imageData = srcCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
      const { data } = imageData;
      for (let i = 0; i < data.length; i += 4) {
        const alpha = Math.max(data[i], data[i + 1], data[i + 2]);
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
        data[i + 3] = alpha;
      }
      dstCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
      dstCtx.putImageData(imageData, 0, 0);
      alphaMaskDirtyRef.current = false;
      return alphaMaskCanvasRef.current;
    };
    const alphaMaskCanvas = getAlphaMaskCanvas();

    ctx.clearRect(0, 0, w, h);

    if (previewMode === 'mask') {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, w, h);
      if (alphaMaskCanvas) {
        ctx.drawImage(alphaMaskCanvas, 0, 0, w, h);
      }
      return;
    }

    if (previewMode === 'result') {
      // Draw background checkboard or solid color
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, w, h);

      // Create offscreen canvas for clean compositing
      const resultCanvas = document.createElement('canvas');
      resultCanvas.width = w;
      resultCanvas.height = h;
      const rctx = resultCanvas.getContext('2d');
      if (!rctx) return;

      rctx.drawImage(source, 0, 0, w, h);
      rctx.globalCompositeOperation = 'destination-in';
      if (alphaMaskCanvas) {
        rctx.drawImage(alphaMaskCanvas, 0, 0, w, h);
      }

      ctx.drawImage(resultCanvas, 0, 0);
      return;
    }

    // Default: Overlay Mode (Photoshop Rubylith Style)
    // 1. Draw original image
    ctx.drawImage(source, 0, 0, w, h);

    // 2. Draw Rubylith Red overlay on MASKED areas
    const overlayCanvas = document.createElement('canvas');
    overlayCanvas.width = w;
    overlayCanvas.height = h;
    const octx = overlayCanvas.getContext('2d');
    if (octx) {
      octx.fillStyle = 'rgba(255, 45, 85, 0.5)'; // Classic Photoshop red tint
      octx.fillRect(0, 0, w, h);
      
      // We want to show red where the mask is BLACK (alpha 0)
      // So we use destination-out with the alpha mask
      octx.globalCompositeOperation = 'destination-out';
      if (alphaMaskCanvas) {
        octx.drawImage(alphaMaskCanvas, 0, 0, w, h);
      }
      
      ctx.drawImage(overlayCanvas, 0, 0);
    }
  }, [previewMode]);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      drawPreview();
    });
  }, [drawPreview]);

  useEffect(() => {
    if (!activeMaskLayerId || !node?.layerMask) return undefined;

    let cancelled = false;
    setReady(false);
    setLoading(true);
    setPreviewMode('overlay');
    setActiveColor('#ffffff');
    handlerRef.current.destroy();

    const run = async () => {
      const handler = handlerRef.current;
      const sourceSrc = node.src || node.imageSrc;
      if (!sourceSrc) return;
      const [sourceImage] = await Promise.all([
        loadImage(sourceSrc),
        handler.initMaskCanvas(node.layerMask?.src || null, maskWidth, maskHeight),
      ]);

      if (cancelled) return;
      sourceImageRef.current = sourceImage;
      setReady(true);
      setLoading(false);
      scheduleDraw();
    };

    void run().catch(() => {
      if (!cancelled) {
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      handlerRef.current.destroy();
    };
  }, [activeMaskLayerId, node?.layerMask?.src, node?.src, node?.imageSrc, maskWidth, maskHeight, scheduleDraw, setActiveColor]);

  useEffect(() => {
    if (ready) scheduleDraw();
  }, [ready, previewMode, scheduleDraw]);

  const getPoint = useCallback((event) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }, []);

  const getCursorVisual = (event) => {
    const canvas = canvasRef.current;
    const workspace = workspaceRef.current;
    if (!canvas || !workspace) return null;
    const canvasRect = canvas.getBoundingClientRect();
    const workspaceRect = workspace.getBoundingClientRect();
    if (!canvasRect.width || !canvasRect.height || !workspaceRect.width || !workspaceRect.height) return null;
    const scale = canvasRect.width / canvas.width;
    return {
      x: event.clientX - workspaceRect.left,
      y: event.clientY - workspaceRect.top,
      size: Math.max(10, brushSize * scale),
    };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !canvas.width) return;
    const scale = rect.width / canvas.width;
    setCursorPoint((prev) => (prev ? { ...prev, size: Math.max(10, brushSize * scale) } : prev));
  }, [brushSize]);

  const invertMask = useCallback(() => {
    const handler = handlerRef.current;
    if (!handler.maskCanvas) return;
    
    const ctx = handler.maskCanvas.getContext('2d');
    if (!ctx) return;
    
    const imageData = ctx.getImageData(0, 0, handler.maskCanvas.width, handler.maskCanvas.height);
    const { data } = imageData;
    
    // Invert all pixels
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255 - data[i];       // R
      data[i + 1] = 255 - data[i + 1]; // G
      data[i + 2] = 255 - data[i + 2]; // B
      // Keep alpha unchanged
    }
    
    ctx.putImageData(imageData, 0, 0);
    alphaMaskDirtyRef.current = true;
    scheduleDraw();
    showToast('Mask inverted', 'success');
  }, [scheduleDraw]);

  useEffect(() => {
    if (!activeMaskLayerId) return undefined;
    const onKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        // Ctrl/Cmd + I: Invert mask
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'i') {
          event.preventDefault();
          invertMask();
        }
        return;
      }
      const target = event.target;
      const isTyping =
        target instanceof HTMLElement &&
        ['TEXTAREA', 'SELECT'].includes(target.tagName);
      const isTextInput =
        target instanceof HTMLInputElement &&
        !['range', 'button', 'checkbox', 'radio'].includes(target.type);
      if (isTyping || isTextInput) return;

      // D - Default colors (White foreground)
      if (event.key.toLowerCase() === 'd') {
        event.preventDefault();
        setActiveColor('#ffffff');
        return;
      }
      
      // X - Swap foreground/background colors
      if (event.key.toLowerCase() === 'x') {
        event.preventDefault();
        const newColor = activeColor === '#ffffff' ? '#000000' : '#ffffff';
        setActiveColor(newColor);
        return;
      }

      // \\ - Toggle rubylith overlay
      if (event.key === '\\') {
        event.preventDefault();
        setPreviewMode(prev => prev === 'overlay' ? 'result' : 'overlay');
        return;
      }

      // [ ] - Brush size/hardness
      const delta = event.shiftKey ? 10 : 5;
      if (event.key === '[' || event.code === 'BracketLeft') {
        event.preventDefault();
        if (event.shiftKey) {
          setBrushHardness(Math.max(0, brushHardness - delta));
        } else {
          setBrushSize(Math.max(1, brushSize - delta));
        }
      } else if (event.key === ']' || event.code === 'BracketRight') {
        event.preventDefault();
        if (event.shiftKey) {
          setBrushHardness(Math.min(100, brushHardness + delta));
        } else {
          setBrushSize(Math.min(300, brushSize + delta));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMaskLayerId, brushSize, brushHardness, setBrushSize, setBrushHardness, activeColor, setActiveColor, invertMask]);

  const startStroke = useCallback((event) => {
    if (!ready) return;
    const canvas = canvasRef.current;
    const handler = handlerRef.current;
    const nativeEvt = event.nativeEvent || event;
    const point = getPoint(event);
    if (!canvas || !point) return;
    pointerDownRef.current = true;
    alphaMaskDirtyRef.current = true;
    setCursorPoint(getCursorVisual(nativeEvt));
    canvas.setPointerCapture?.(nativeEvt.pointerId);
    handler.startStroke(point.x, point.y, brushSize, brushHardness, activeColor, brushOpacity);
    scheduleDraw();
  }, [activeColor, brushHardness, brushOpacity, brushSize, getCursorVisual, getPoint, ready, scheduleDraw, setCursorPoint]);

  const moveStroke = useCallback((event) => {
    if (!ready) return;
    const handler = handlerRef.current;
    const canvas = canvasRef.current;
    const nativeEvt = event.nativeEvent || event;
    const point = getPoint(event);
    if (!canvas || !point) return;

    setCursorPoint(getCursorVisual(nativeEvt));
    if (!pointerDownRef.current) {
      scheduleDraw();
      return;
    }

    const coalesced = typeof nativeEvt.getCoalescedEvents === 'function' ? nativeEvt.getCoalescedEvents() : null;
    if (coalesced && coalesced.length > 0) {
      coalesced.forEach((sample) => {
        const samplePoint = getPoint(sample);
        if (!samplePoint) return;
        alphaMaskDirtyRef.current = true;
        handler.continueStroke(
          samplePoint.x,
          samplePoint.y,
          brushSize,
          brushHardness,
          activeColor,
          brushOpacity,
        );
      });
    } else {
      alphaMaskDirtyRef.current = true;
      handler.continueStroke(
        point.x,
        point.y,
        brushSize,
        brushHardness,
        activeColor,
        brushOpacity,
      );
    }
    scheduleDraw();
  }, [activeColor, brushHardness, brushOpacity, brushSize, getCursorVisual, getPoint, ready, scheduleDraw, setCursorPoint]);

  const endStroke = useCallback((event) => {
    const handler = handlerRef.current;
    pointerDownRef.current = false;
    setCursorPoint(null);
    handler.endStroke();
    alphaMaskDirtyRef.current = true;
    const canvas = canvasRef.current;
    const nativeEvt = event?.nativeEvent || event;
    if (canvas && nativeEvt?.pointerId != null) {
      try {
        canvas.releasePointerCapture(nativeEvt.pointerId);
      } catch {
        // ignore
      }
    }
    scheduleDraw();
  }, [scheduleDraw, setCursorPoint]);

  const handleDone = useCallback(() => {
    const handler = handlerRef.current;
    if (!node || !handler.maskCanvas) return;
    const maskSrc = handler.getMaskDataURL();
    if (maskSrc) {
      const compositedSrc = createMaskedPreviewDataUrl(sourceImageRef.current, handler.maskCanvas, maskWidth, maskHeight);
      updateLayerMaskSrc(node.id, maskSrc, compositedSrc);
      pushHistory();
      showToast('Mask saved', 'success');
    }
    handler.destroy();
    alphaMaskCanvasRef.current = null;
    setActiveMaskLayerId(null);
    setActiveTool('select');
  }, [maskHeight, maskWidth, node, pushHistory, setActiveMaskLayerId, setActiveTool, updateLayerMaskSrc]);

  const handleCancel = useCallback(() => {
    handlerRef.current.destroy();
    alphaMaskCanvasRef.current = null;
    setActiveMaskLayerId(null);
    setActiveTool('select');
  }, [setActiveMaskLayerId, setActiveTool]);

  const toggleVisibility = useCallback(() => {
    if (!node?.layerMask) return;
    useEditorStore.getState().toggleLayerMaskEnabled(node.id);
  }, [node]);

  return (
    <Dialog open={!!activeMaskLayerId} onOpenChange={(open) => { if (!open) handleCancel(); }}>
      <DialogContent data-mask-editor className="!max-w-none !w-[calc(100vw-16px)] !h-[calc(100vh-16px)] !p-0 !rounded-[18px] !overflow-hidden !border !border-white/10 !bg-[#0b0f16]">
        <div className="flex h-full flex-col text-white">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#0f1520] px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-500/20 bg-sky-500/10">
                <Brush size={16} className="text-sky-300" />
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Mask Editor</div>
                <div className="text-sm font-medium text-slate-100">{maskLabel}</div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                data-view-mode="overlay"
                onClick={() => setPreviewMode('overlay')}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${previewMode === 'overlay' ? 'border-sky-400/40 bg-sky-400/15 text-sky-200' : 'border-white/10 bg-white/5 text-slate-300'}`}
              >
                <ImageIcon size={14} />
                Overlay
              </button>
              <button
                data-view-mode="mask"
                onClick={() => setPreviewMode('mask')}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${previewMode === 'mask' ? 'border-sky-400/40 bg-sky-400/15 text-sky-200' : 'border-white/10 bg-white/5 text-slate-300'}`}
              >
                <Layers3 size={14} />
                Mask
              </button>
              <button
                data-view-mode="result"
                onClick={() => setPreviewMode('result')}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${previewMode === 'result' ? 'border-sky-400/40 bg-sky-400/15 text-sky-200' : 'border-white/10 bg-white/5 text-slate-300'}`}
              >
                <Eye size={14} />
                Result
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={toggleVisibility}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/10"
              >
                {node?.layerMask?.enabled === false ? <EyeOff size={14} /> : <Eye size={14} />}
                {node?.layerMask?.enabled === false ? 'Enable' : 'Disable'}
              </button>
              <button
                onClick={handleCancel}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/10"
              >
                <MousePointer2 size={14} />
                Cancel
              </button>
              <button
                onClick={handleDone}
                disabled={!ready || loading}
                className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Check size={14} />
                Done
              </button>
            </div>
          </div>

          <div className="grid flex-1 grid-cols-[1fr_280px] gap-0 overflow-hidden bg-[#0b0f16]">
            <div className="relative flex items-center justify-center overflow-hidden p-4">
              <div ref={workspaceRef} className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#10151d]">
                <canvas
                  ref={canvasRef}
                  width={maskWidth}
                  height={maskHeight}
                  onPointerDown={startStroke}
                  onPointerMove={moveStroke}
                  onPointerUp={endStroke}
                  onPointerCancel={endStroke}
                  onPointerLeave={(e) => { if (pointerDownRef.current) endStroke(e); }}
                  onPointerEnter={(e) => {
                    const p = getCursorVisual(e.nativeEvent || e);
                    if (p) setCursorPoint(p);
                  }}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '100%',
                    width: 'auto',
                    height: 'auto',
                    touchAction: 'none',
                    cursor: 'none',
                    display: 'block',
                    opacity: loading ? 0.6 : 1,
                  }}
                />
                {loading && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#10151d]/55 text-sm text-slate-300">
                    Loading mask workspace...
                  </div>
                )}
                {cursorPoint && (
                  <>
                    {/* Brush Circle */}
                    <div
                      className="pointer-events-none absolute rounded-full border-2"
                      style={{
                        left: `${cursorPoint.x}px`,
                        top: `${cursorPoint.y}px`,
                        width: `${cursorPoint.size}px`,
                        height: `${cursorPoint.size}px`,
                        transform: 'translate(-50%, -50%)',
                        borderColor: activeColor === '#000000' ? 'rgba(251,113,133,0.95)' : 'rgba(34,197,94,0.95)',
                        boxShadow: '0 0 0 1px rgba(255,255,255,0.25), 0 0 20px rgba(0,0,0,0.25)',
                      }}
                    />
                    {/* Crosshair */}
                    <div
                      className="pointer-events-none absolute"
                      style={{
                        left: `${cursorPoint.x}px`,
                        top: `${cursorPoint.y}px`,
                        transform: 'translate(-50%, -50%)',
                      }}
                    >
                      {/* Horizontal line */}
                      <div
                        style={{
                          position: 'absolute',
                          left: '-8px',
                          top: '0',
                          width: '16px',
                          height: '1px',
                          backgroundColor: 'rgba(255,255,255,0.9)',
                          boxShadow: '0 0 2px rgba(0,0,0,0.5)',
                        }}
                      />
                      {/* Vertical line */}
                      <div
                        style={{
                          position: 'absolute',
                          left: '0',
                          top: '-8px',
                          width: '1px',
                          height: '16px',
                          backgroundColor: 'rgba(255,255,255,0.9)',
                          boxShadow: '0 0 2px rgba(0,0,0,0.5)',
                        }}
                      />
                    </div>
                  </>
                )}
                <div className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/10 bg-black/45 px-3 py-1 text-[11px] font-medium text-slate-100">
                  Brush {brushSize}px
                </div>
              </div>
            </div>

            <div className="border-l border-white/10 bg-[#0f1520] p-4">
              <div className="space-y-5">
                <div>
                  <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Tools</div>
                  <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-3">
                    {/* Photoshop-style Color Swatches */}
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        {/* Foreground/Background Swatch Stack */}
                        <div className="relative h-12 w-12">
                          {/* Background Color (bottom-right) */}
                          <button
                            onClick={() => setActiveColor('#ffffff')}
                            className="absolute bottom-0 right-0 h-8 w-8 rounded-lg border-2 border-white shadow-lg"
                            style={{ backgroundColor: '#ffffff' }}
                            title="Background Color (White)"
                          />
                          {/* Foreground Color (top-left) */}
                          <button
                            onClick={() => setActiveColor('#000000')}
                            className="absolute left-0 top-0 h-8 w-8 rounded-lg border-2 border-white shadow-lg"
                            style={{ backgroundColor: activeColor }}
                            title="Foreground Color (Active)"
                          />
                        </div>
                        {/* Swap Icon */}
                        <button
                          onClick={() => {
                            const newColor = activeColor === '#ffffff' ? '#000000' : '#ffffff';
                            setActiveColor(newColor);
                          }}
                          className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-slate-700 text-white hover:bg-slate-600"
                          title="Swap Colors (X)"
                        >
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                            <path d="M2 2L8 8M8 2L2 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                          </svg>
                        </button>
                        {/* Default Colors Icon */}
                        <button
                          onClick={() => setActiveColor('#ffffff')}
                          className="absolute -bottom-2 -left-2 flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-slate-700 text-white hover:bg-slate-600"
                          title="Default Colors (D)"
                        >
                          <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                            <rect width="8" height="8" rx="1" fill="currentColor" />
                          </svg>
                        </button>
                      </div>
                      
                      <div className="flex-1 space-y-2">
                        <div className="text-[10px] font-medium text-slate-400">
                          {activeColor === '#ffffff' ? 'Brush (Reveal)' : activeColor === '#000000' ? 'Eraser (Hide)' : 'Partial'}
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setActiveColor('#ffffff')}
                            className={`flex-1 rounded-lg border px-2 py-1 text-[10px] font-medium transition ${activeColor === '#ffffff' ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200' : 'border-white/10 bg-white/5 text-slate-400'}`}
                          >
                            Brush
                          </button>
                          <button
                            onClick={() => setActiveColor('#000000')}
                            className={`flex-1 rounded-lg border px-2 py-1 text-[10px] font-medium transition ${activeColor === '#000000' ? 'border-rose-400/40 bg-rose-400/15 text-rose-200' : 'border-white/10 bg-white/5 text-slate-400'}`}
                          >
                            Erase
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span>Size</span>
                        <span>{brushSize}px</span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="300"
                        value={brushSize}
                        onChange={(e) => setBrushSize(Number(e.target.value))}
                        className="w-full accent-sky-400"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span>Hardness</span>
                        <span>{brushHardness}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={brushHardness}
                        onChange={(e) => setBrushHardness(Number(e.target.value))}
                        className="w-full accent-sky-400"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span>Opacity</span>
                        <span>{brushOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="100"
                        value={brushOpacity}
                        onChange={(e) => setBrushOpacity(Number(e.target.value))}
                        className="w-full accent-sky-400"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-xs leading-5 text-slate-400">
                  <div className="mb-2 font-semibold text-slate-300">Keyboard Shortcuts:</div>
                  <div className="space-y-1">
                    <div><kbd className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono">D</kbd> Default colors (White)</div>
                    <div><kbd className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono">X</kbd> Swap Brush/Eraser</div>
                    <div><kbd className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono">[</kbd> <kbd className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono">]</kbd> Brush size</div>
                    <div><kbd className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono">Shift</kbd> + <kbd className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono">[</kbd> <kbd className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono">]</kbd> Hardness</div>
                    <div><kbd className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono">\</kbd> Toggle overlay</div>
                    <div><kbd className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono">⌘/Ctrl</kbd> + <kbd className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-mono">I</kbd> Invert mask</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
