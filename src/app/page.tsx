'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from '@/components/Sidebar';
import CanvasPreview from '@/components/CanvasPreview';
import EditModal from '@/components/EditModal';
import ToastContainer from '@/components/ToastContainer';
import { openDB, loadSession, saveSession, idbClear } from '@/utils/db';
import { detectSpriteBounds, getCroppedCanvas } from '@/utils/imageProcessor';
import { saveLuaWithPicker, quickUpdateLua, downloadWebP } from '@/utils/exporter';
import {
  UploadMode,
  SliceMode,
  SpriteSlice,
  RawImageItem,
  ProcessedImageItem,
  ToastItem
} from '@/types';

export default function Home() {
  // ── Core State ──────────────────────────────────────────────────
  const [uploadMode, setUploadModeState] = useState<UploadMode>('single');
  const [sliceMode,  setSliceModeState]  = useState<SliceMode>('tight');
  const [baseName,   setBaseNameState]   = useState<string>('sprite');
  const [cols,       setColsState]       = useState<number>(4);

  const [originalImage,         setOriginalImage]         = useState<HTMLImageElement | null>(null);
  const [rawMultiImages,        setRawMultiImages]        = useState<RawImageItem[]>([]);
  const [processedMultiImages,  setProcessedMultiImages]  = useState<ProcessedImageItem[]>([]);

  const [rawBounds,           setRawBounds]           = useState<SpriteSlice[]>([]);
  const [processedSlices,     setProcessedSlices]     = useState<SpriteSlice[]>([]);
  const [clickOrderSequence,  setClickOrderSequence]  = useState<number[]>([]);

  const [canvasWidth,  setCanvasWidth]  = useState<number>(0);
  const [canvasHeight, setCanvasHeight] = useState<number>(0);
  const [hasImage,     setHasImage]     = useState<boolean>(false);

  const [luaFileHandle, setLuaFileHandle] = useState<FileSystemFileHandle | null>(null);
  const [editingSlice,  setEditingSlice]  = useState<SpriteSlice | null>(null);
  const [toasts,        setToasts]        = useState<ToastItem[]>([]);
  const [activeTab,     setActiveTab]     = useState<'settings' | 'canvas' | 'list'>('settings');

  // Track if DB is ready
  const dbReady = useRef(false);

  // ── Toast ────────────────────────────────────────────────────────
  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToasts(prev => [...prev, { id: Date.now() + Math.random(), message, type }]);
  }, []);

  const removeToast = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // ── Auto-save to IndexedDB ───────────────────────────────────────
  const triggerAutoSave = useCallback((overrides: {
    mode?:      UploadMode;
    sMode?:     SliceMode;
    bName?:     string;
    cVal?:      number;
    seq?:       number[];
    bounds?:    SpriteSlice[];
    slices?:    SpriteSlice[];
    w?:         number;
    h?:         number;
    multiImgs?: RawImageItem[];
  } = {}) => {
    if (!dbReady.current) return;
    const canvasEl = document.getElementById('previewCanvas') as HTMLCanvasElement | null;
    saveSession({
      uploadMode:         overrides.mode      ?? uploadMode,
      sliceMode:          overrides.sMode     ?? sliceMode,
      baseName:           overrides.bName     ?? baseName,
      colsValue:          overrides.cVal      ?? cols,
      clickOrderSequence: overrides.seq       ?? clickOrderSequence,
      rawBounds:          overrides.bounds    ?? rawBounds,
      processedSlices:    overrides.slices    ?? processedSlices,
      canvasWidth:        overrides.w         ?? canvasWidth,
      canvasHeight:       overrides.h         ?? canvasHeight,
      canvasElement:      canvasEl,
      rawMultiImages:     overrides.multiImgs ?? rawMultiImages,
    });
  }, [uploadMode, sliceMode, baseName, cols, clickOrderSequence, rawBounds,
      processedSlices, canvasWidth, canvasHeight, rawMultiImages]);

  // ── Recalculate slices from bounds ───────────────────────────────
  const recalculateSlices = useCallback((
    isNew:    boolean,
    bounds:   SpriteSlice[],
    existing: SpriteSlice[],
    mode:     UploadMode,
    sMode:    SliceMode,
    prefix:   string,
    cW?:      number,
    cH?:      number,
  ): SpriteSlice[] => {
    if (!bounds.length) { setHasImage(false); return []; }
    const base = prefix?.trim() || 'sprite';
    let next: SpriteSlice[] = [];

    if (mode === 'multi') {
      next = bounds.map((box, i) => ({
        ...box,
        originalId:  i + 1,
        customName:  existing[i]?.customName || box.sourceName || `${base}_${i + 1}`,
        customOrder: i + 1,
      }));
    } else if (sMode === 'tight') {
      next = bounds.map((box, i) => {
        const prev = !isNew && existing[i];
        return {
          ...box,
          originalId:  i + 1,
          customName:  prev ? prev.customName  : (box.sourceName || `${base}_${i + 1}`),
          customOrder: prev ? prev.customOrder : null,
        };
      });
    } else {
      let mW = 0, mH = 0;
      bounds.forEach(b => { if (b.w > mW) mW = b.w; if (b.h > mH) mH = b.h; });
      next = bounds.map((box, i) => {
        const prev = !isNew && existing[i];
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        const nx = Math.max(0, Math.min(Math.floor(cx - mW / 2), (cW ?? canvasWidth)  - mW));
        const ny = Math.max(0, Math.min(Math.floor(cy - mH / 2), (cH ?? canvasHeight) - mH));
        return {
          originalId:  i + 1, x: nx, y: ny, w: mW, h: mH,
          customName:  prev ? prev.customName  : (box.sourceName || `${base}_${i + 1}`),
          customOrder: prev ? prev.customOrder : null,
        };
      });
    }
    setProcessedSlices(next);
    setHasImage(true);
    return next;
  }, [canvasWidth, canvasHeight]);

  // ── Naming template ──────────────────────────────────────────────
  const handleApplyNamingTemplate = (type: 'numbers' | 'split') => {
    const active = processedSlices
      .filter(o => o.customOrder !== null)
      .sort((a, b) => (a.customOrder ?? 0) - (b.customOrder ?? 0));
    if (!active.length) return;
    const base = baseName.trim() || 'sprite';
    const half = Math.ceil(active.length / 2);
    const updated = processedSlices.map(s => {
      const ai = active.findIndex(o => o.originalId === s.originalId);
      if (ai === -1) return s;
      const num = String(ai + 1).padStart(2, '0');
      const name = type === 'numbers'
        ? `${base}_${num}`
        : ai < half
          ? `${base}_a_${num}`
          : `${base}_b_${String(ai - half + 1).padStart(2, '0')}`;
      return { ...s, customName: name };
    });
    setProcessedSlices(updated);
    triggerAutoSave({ slices: updated });
  };

  // ── Reset click order ────────────────────────────────────────────
  const handleResetClicks = () => {
    setClickOrderSequence([]);
    const updated = processedSlices.map(b => ({ ...b, customOrder: null, customName: b.sourceName || '' }));
    setProcessedSlices(updated);
    triggerAutoSave({ seq: [], slices: updated });
  };

  // ── Canvas click ─────────────────────────────────────────────────
  const handleCanvasClick = (cx: number, cy: number) => {
    const hit = processedSlices.find(b => cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h);
    if (!hit) return;
    const id = hit.originalId;
    let seq = [...clickOrderSequence];
    const ei = seq.indexOf(id);

    const updated = processedSlices.map(s => {
      if (s.originalId !== id) return s;
      if (ei > -1) { seq.splice(ei, 1); return { ...s, customName: '' }; }
      seq.push(id);
      return { ...s, customName: s.customName || `${baseName.trim() || 'sprite'}_${seq.length}` };
    }).map(s => {
      const i = seq.indexOf(s.originalId);
      return { ...s, customOrder: i > -1 ? i + 1 : null };
    });

    setClickOrderSequence(seq);
    setProcessedSlices(updated);
    triggerAutoSave({ seq, slices: updated });
  };

  // ── Delete slice ─────────────────────────────────────────────────
  const handleDeleteSlice = (id: number) => {
    const idx = processedSlices.findIndex(s => s.originalId === id);
    if (idx === -1) return;

    const newSeq    = clickOrderSequence.filter(x => x !== id);
    const newSlices = processedSlices.filter(s => s.originalId !== id);
    const newBounds = rawBounds.filter((_, i) => i !== idx);
    newSlices.forEach((s, i) => { s.originalId = i + 1; });

    const finalSeq = newSlices
      .filter(s => s.customOrder !== null)
      .sort((a, b) => (a.customOrder ?? 0) - (b.customOrder ?? 0))
      .map(s => s.originalId);
    newSlices.forEach(s => {
      const pi = finalSeq.indexOf(s.originalId);
      s.customOrder = pi > -1 ? pi + 1 : null;
    });

    let newRaw  = [...rawMultiImages];
    let newProc = [...processedMultiImages];
    if (uploadMode === 'multi') {
      newRaw.splice(idx, 1);
      newProc.splice(idx, 1);
      newRaw.forEach((m, i)  => { m.id = i + 1; });
      newProc.forEach((m, i) => { m.id = i + 1; });
    }

    setClickOrderSequence(finalSeq);
    setRawBounds(newBounds);
    setProcessedSlices(newSlices);
    setRawMultiImages(newRaw);
    setProcessedMultiImages(newProc);

    if (!newSlices.length) {
      setHasImage(false);
      setOriginalImage(null);
      idbClear();
      return;
    }
    triggerAutoSave({ seq: finalSeq, bounds: newBounds, slices: newSlices, multiImgs: newRaw });
  };

  // ── Single sheet ─────────────────────────────────────────────────
  const processSingleSheet = (file: File) => {
    const url   = URL.createObjectURL(file);
    const fName = file.name.replace(/\.[^/.]+$/, '') || 'sprite';
    setBaseNameState(fName);

    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setOriginalImage(img);
      setRawMultiImages([]);
      setProcessedMultiImages([]);
      setCanvasWidth(img.width);
      setCanvasHeight(img.height);

      const tmp = document.createElement('canvas');
      tmp.width = img.width;
      tmp.height = img.height;
      tmp.getContext('2d')!.drawImage(img, 0, 0);
      const data   = tmp.getContext('2d')!.getImageData(0, 0, img.width, img.height);
      const bounds = detectSpriteBounds(data);
      bounds.forEach((b, i) => { b.sourceName = `${fName}_${i + 1}`; });

      setRawBounds(bounds);
      const next = recalculateSlices(true, bounds, [], 'single', sliceMode, fName, img.width, img.height);
      setActiveTab('canvas');
      triggerAutoSave({ mode: 'single', sMode: sliceMode, bName: fName, bounds, slices: next, w: img.width, h: img.height });
    };
    img.src = url;
  };

  // ── Multi images ─────────────────────────────────────────────────
  const processMultiImages = (files: File[]) => {
    setOriginalImage(null);
    let done = 0;
    const startId = rawMultiImages.length;
    const loaded:  RawImageItem[] = [];

    files.forEach((file, i) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        loaded.push({
          id:       startId + i + 1,
          rawImg:   img,
          fileName: file.name.replace(/\.[^/.]+$/, ''),
          rawW:     img.width,
          rawH:     img.height,
        });
        if (++done === files.length) {
          loaded.sort((a, b) => a.id - b.id);
          const allRaw = [...rawMultiImages, ...loaded];
          setRawMultiImages(allRaw);
          repackMultiImages(allRaw, sliceMode);
        }
      };
      img.src = url;
    });
  };

  const repackMultiImages = (rawImgs: RawImageItem[], sMode: SliceMode) => {
    const proc: ProcessedImageItem[] = rawImgs.map(item => {
      if (sMode === 'tight') {
        const { canvas, w, h } = getCroppedCanvas(item.rawImg);
        return { id: item.id, img: canvas, fileName: item.fileName, w, h };
      }
      return { id: item.id, img: item.rawImg, fileName: item.fileName, w: item.rawW, h: item.rawH };
    });
    setProcessedMultiImages(proc);
    packMultiToCanvas(proc, rawImgs, sMode);
  };

  const packMultiToCanvas = (
    proc:    ProcessedImageItem[],
    rawImgs: RawImageItem[],
    sMode:   SliceMode,
  ) => {
    if (!proc.length) return;
    let mW = 0, mH = 0;
    proc.forEach(p => { if (p.w > mW) mW = p.w; if (p.h > mH) mH = p.h; });
    const gap   = 8;
    const cCols = cols;
    const rows  = Math.ceil(proc.length / cCols);
    const cW    = cCols * (mW + gap);
    const cH    = rows  * (mH + gap);
    setCanvasWidth(cW);
    setCanvasHeight(cH);

    const bounds: SpriteSlice[] = proc.map((item, idx) => {
      const c = idx % cCols;
      const r = Math.floor(idx / cCols);
      return {
        x: c * (mW + gap) + Math.floor((mW - item.w) / 2),
        y: r * (mH + gap) + Math.floor((mH - item.h) / 2),
        w:           item.w,
        h:           item.h,
        sourceName:  item.fileName,
        originalId:  idx + 1,
        customName:  item.fileName,
        customOrder: idx + 1,
      };
    });

    const seq = bounds.map((_, i) => i + 1);
    setClickOrderSequence(seq);
    setRawBounds(bounds);
    setHasImage(true);
    const next = recalculateSlices(false, bounds, [], 'multi', sMode, baseName, cW, cH);
    setActiveTab('canvas');
    triggerAutoSave({ mode: 'multi', sMode, bounds, slices: next, w: cW, h: cH, multiImgs: rawImgs });
  };

  // ── Mode toggles ─────────────────────────────────────────────────
  const handleSetUploadMode = (mode: UploadMode) => {
    setUploadModeState(mode);
    resetState();
  };

  const handleSetSliceMode = (sMode: SliceMode) => {
    setSliceModeState(sMode);
    if (uploadMode === 'multi' && rawMultiImages.length) {
      repackMultiImages(rawMultiImages, sMode);
    } else if (originalImage) {
      const next = recalculateSlices(false, rawBounds, processedSlices, uploadMode, sMode, baseName);
      triggerAutoSave({ sMode, slices: next });
    }
  };

  const resetState = () => {
    setOriginalImage(null);
    setRawMultiImages([]);
    setProcessedMultiImages([]);
    setRawBounds([]);
    setProcessedSlices([]);
    setClickOrderSequence([]);
    setLuaFileHandle(null);
    setHasImage(false);
    setCanvasWidth(0);
    setCanvasHeight(0);
    setActiveTab('settings');
    idbClear();
  };

  // ── Prefix passive update ────────────────────────────────────────
  const isFirstMount = useRef(true);
  useEffect(() => {
    if (isFirstMount.current) { isFirstMount.current = false; return; }
    if (!processedSlices.length) return;
    const base    = baseName.trim() || 'sprite';
    const updated = processedSlices.map(b =>
      !b.sourceName && b.customOrder !== null
        ? { ...b, customName: `${base}_${b.customOrder}` }
        : b
    );
    if (JSON.stringify(updated) !== JSON.stringify(processedSlices)) {
      setProcessedSlices(updated);
      triggerAutoSave({ slices: updated });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseName]);

  // ── Session restore on mount ─────────────────────────────────────
  useEffect(() => {
    const init = async () => {
      await openDB();
      dbReady.current = true;

      const session = await loadSession();
      if (!session) return;

      const { meta, canvasBlob, multiImages } = session;
      if (!meta) return;

      // Restore scalar state
      setUploadModeState(meta.uploadMode  || 'single');
      setSliceModeState(meta.sliceMode    || 'tight');
      setBaseNameState(meta.baseName      || 'sprite');
      setColsState(parseInt(meta.colsValue) || 4);
      setRawBounds(meta.rawBounds         || []);
      setProcessedSlices(meta.processedSlices || []);
      setClickOrderSequence(meta.clickOrderSequence || []);
      setCanvasWidth(meta.canvasW         || 0);
      setCanvasHeight(meta.canvasH        || 0);

      // Restore single-sheet image from canvas blob snapshot
      if (canvasBlob && meta.uploadMode === 'single') {
        const url = URL.createObjectURL(canvasBlob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          setOriginalImage(img);
          setHasImage(true);
          // Force canvas re-render by re-applying processedSlices after image load
          setProcessedSlices(s => [...s]);
        };
        img.src = url;
      }

      // Restore multi-image session
      if (meta.uploadMode === 'multi' && multiImages.length) {
        setRawMultiImages(multiImages);
        const proc: ProcessedImageItem[] = multiImages.map(item => {
          if (meta.sliceMode === 'tight') {
            const { canvas, w, h } = getCroppedCanvas(item.rawImg);
            return { id: item.id, img: canvas, fileName: item.fileName, w, h };
          }
          return { id: item.id, img: item.rawImg, fileName: item.fileName, w: item.rawW, h: item.rawH };
        });
        setProcessedMultiImages(proc);
        setHasImage(true);
        // Force canvas re-render
        setProcessedSlices(s => [...s]);
      }

      showToast('Sesi sebelumnya dipulihkan!');
    };

    init();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Export helpers ───────────────────────────────────────────────
  const exportArgs = { processedSlices, canvasWidth, canvasHeight, baseName, showToast };
  const btnBase    = 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer border transition-all disabled:opacity-40 disabled:grayscale disabled:pointer-events-none';

  return (
    <div className="flex flex-col min-h-screen bg-[#090d16] font-sans">

      {/* ── Header ── */}
      <header className="sticky top-0 z-50 bg-[#090d16]/88 backdrop-blur-xl border-b border-white/[.06] px-6 py-3">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-4 flex-wrap">

          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
            </div>
            <h1 className="text-sm font-bold tracking-tight text-slate-50 flex items-center gap-2 flex-wrap">
              Solar2D Sprite Studio
              <span className="text-[10px] font-semibold text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded-full">
                Next.js · TypeScript · TW4
              </span>
            </h1>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              className={`${btnBase} bg-emerald-500/10 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/20 hover:border-emerald-500`}
              disabled={!hasImage}
              onClick={() => saveLuaWithPicker({ ...exportArgs, setLuaFileHandle })}
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                <polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" />
              </svg>
              Ekspor Lua
            </button>

            <button
              className={`${btnBase} bg-emerald-500 text-[#021a12] border-transparent hover:bg-emerald-600 shadow-[0_4px_12px_rgba(16,185,129,0.3)]`}
              disabled={!hasImage}
              onClick={() => quickUpdateLua({ ...exportArgs, luaFileHandle, setLuaFileHandle })}
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
              </svg>
              Quick Update Lua
            </button>

            <button
              className={`${btnBase} bg-cyan-500 text-[#041018] border-transparent hover:bg-cyan-600 shadow-[0_4px_12px_rgba(6,182,212,0.3)]`}
              disabled={!hasImage}
              onClick={() => downloadWebP({
                processedMultiImages, rawBounds, originalImage,
                uploadMode, canvasWidth, canvasHeight, baseName, showToast,
              })}
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
              </svg>
              Download WebP Sheet
            </button>
          </div>
        </div>
      </header>

      {/* ── Mobile Tab Navigation ── */}
      <div className="lg:hidden flex border-b border-white/[.06] bg-[#090d16]/95 backdrop-blur-md sticky top-[108px] md:top-[61px] z-40 p-2 gap-2 max-w-[1600px] mx-auto w-full px-4">
        <button
          onClick={() => setActiveTab('settings')}
          className={`flex-grow sm:flex-initial px-4 py-2 text-center text-xs font-bold rounded-xl border transition-all ${
            activeTab === 'settings'
              ? 'bg-cyan-500 text-[#041018] border-cyan-500 shadow-[0_2px_8px_rgba(6,182,212,0.3)]'
              : 'bg-[#060911]/50 text-slate-400 border-slate-800 hover:text-slate-200'
          }`}
        >
          Pengaturan
        </button>
        <button
          onClick={() => setActiveTab('canvas')}
          className={`flex-grow sm:flex-initial px-4 py-2 text-center text-xs font-bold rounded-xl border transition-all ${
            activeTab === 'canvas'
              ? 'bg-cyan-500 text-[#041018] border-cyan-500 shadow-[0_2px_8px_rgba(6,182,212,0.3)]'
              : 'bg-[#060911]/50 text-slate-400 border-slate-800 hover:text-slate-200'
          }`}
        >
          Canvas {canvasWidth > 0 ? `(${canvasWidth}x${canvasHeight})` : ''}
        </button>
        {hasImage && (
          <button
            onClick={() => setActiveTab('list')}
            className={`flex-grow sm:flex-initial px-4 py-2 text-center text-xs font-bold rounded-xl border transition-all ${
              activeTab === 'list'
                ? 'bg-cyan-500 text-[#041018] border-cyan-500 shadow-[0_2px_8px_rgba(6,182,212,0.3)]'
                : 'bg-[#060911]/50 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            Frame List ({processedSlices.length})
          </button>
        )}
      </div>

      {/* ── Main ── */}
      <main
        className="max-w-[1600px] mx-auto w-full p-5 flex-1 flex flex-col lg:grid gap-5 items-start"
        style={{ gridTemplateColumns: '360px 1fr' }}
      >
        <Sidebar
          uploadMode={uploadMode}       setUploadMode={handleSetUploadMode}
          sliceMode={sliceMode}         setSliceMode={handleSetSliceMode}
          baseName={baseName}           setBaseName={setBaseNameState}
          cols={cols}
          setCols={val => {
            setColsState(val);
            if (uploadMode === 'multi' && rawMultiImages.length) {
              const proc: ProcessedImageItem[] = rawMultiImages.map(item => {
                if (sliceMode === 'tight') {
                  const { canvas, w, h } = getCroppedCanvas(item.rawImg);
                  return { id: item.id, img: canvas, fileName: item.fileName, w, h };
                }
                return { id: item.id, img: item.rawImg, fileName: item.fileName, w: item.rawW, h: item.rawH };
              });
              setProcessedMultiImages(proc);
              packMultiToCanvas(proc, rawMultiImages, sliceMode);
            }
          }}
          processedSlices={processedSlices}
          onFilesAdded={files =>
            uploadMode === 'single'
              ? processSingleSheet(files[0])
              : processMultiImages(files)
          }
          onResetClicks={handleResetClicks}
          onApplyNamingTemplate={handleApplyNamingTemplate}
          onOpenEditModal={box => setEditingSlice(box)}
          onDeleteSlice={handleDeleteSlice}
          hasImage={hasImage}
          activeTab={activeTab}
        />

        <CanvasPreview
          originalImage={originalImage}
          processedMultiImages={processedMultiImages}
          uploadMode={uploadMode}
          processedSlices={processedSlices}
          rawBounds={rawBounds}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          onCanvasClick={handleCanvasClick}
          hasImage={hasImage}
          activeTab={activeTab}
        />
      </main>

      {/* ── Modal ── */}
      <EditModal
        isOpen={!!editingSlice}
        slice={editingSlice}
        onClose={() => setEditingSlice(null)}
        onSave={name => {
          if (editingSlice) {
            const updated = processedSlices.map(s =>
              s.originalId === editingSlice.originalId ? { ...s, customName: name } : s
            );
            setProcessedSlices(updated);
            triggerAutoSave({ slices: updated });
          }
          setEditingSlice(null);
        }}
      />

      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
