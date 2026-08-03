'use client';

import React, { useRef, useEffect } from 'react';
import { SpriteSlice, ProcessedImageItem, UploadMode } from '../types';

interface CanvasPreviewProps {
  originalImage: HTMLImageElement | null;
  processedMultiImages: ProcessedImageItem[];
  uploadMode: UploadMode;
  processedSlices: SpriteSlice[];
  rawBounds: SpriteSlice[];
  canvasWidth: number;
  canvasHeight: number;
  onCanvasClick: (clickX: number, clickY: number) => void;
  hasImage: boolean;
  activeTab?: 'settings' | 'canvas' | 'list';
}

export default function CanvasPreview({
  originalImage,
  processedMultiImages,
  uploadMode,
  processedSlices,
  rawBounds,
  canvasWidth,
  canvasHeight,
  onCanvasClick,
  hasImage,
  activeTab = 'settings',
}: CanvasPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !hasImage) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (uploadMode === 'single' && originalImage) {
      ctx.drawImage(originalImage, 0, 0);
    } else if (uploadMode === 'multi') {
      processedMultiImages.forEach((item, idx) => {
        const box = rawBounds[idx];
        if (box) ctx.drawImage(item.img, box.x, box.y, box.w, box.h);
      });
    }

    const lw = Math.max(2, Math.floor(canvas.width / 500));
    const fs = Math.max(12, Math.floor(canvas.width / 52));
    ctx.lineWidth = lw;
    ctx.font = `bold ${fs}px sans-serif`;

    processedSlices.forEach(box => {
      const active = box.customOrder !== null;
      ctx.strokeStyle = active ? '#06b6d4' : 'rgba(100,116,139,0.35)';
      ctx.strokeRect(box.x, box.y, box.w, box.h);

      if (active) {
        const label = `#${box.customOrder} - ${box.customName || 'frame'}`;
        const tw = ctx.measureText(label).width;
        ctx.save();
        ctx.fillStyle = 'rgba(6,182,212,0.9)';
        ctx.fillRect(box.x + 2, box.y + 4, tw + 8, fs + 4);
        ctx.restore();
        ctx.fillStyle = '#041018';
        ctx.fillText(label, box.x + 6, box.y + fs + 1);
      }
    });
  }, [originalImage, processedMultiImages, uploadMode, processedSlices, rawBounds, canvasWidth, canvasHeight, hasImage]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    onCanvasClick((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY);
  };

  return (
    <section className={`bg-slate-900/75 border border-white/[.08] rounded-2xl flex flex-col relative overflow-hidden min-h-[550px] shadow-[0_8px_24px_rgba(0,0,0,0.3)] ${activeTab !== 'canvas' ? 'max-lg:hidden' : ''}`}>
      <div className="checker-bg flex-1 flex items-center justify-center p-6 relative min-h-[500px]">
        {hasImage && (
          <div className="absolute top-4 left-4 z-20 flex items-center gap-3 bg-[#060911]/85 backdrop-blur-sm border border-white/[.08] px-3 py-1.5 rounded-xl text-[11px] pointer-events-none">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Status:</span>
              <span className="font-bold text-cyan-400">Selesai</span>
            </div>
            <div className="w-px h-3 bg-slate-800" />
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Terdeteksi:</span>
              <span className="font-bold text-emerald-400">{processedSlices.length} Frame</span>
            </div>
            <div className="w-px h-3 bg-slate-800" />
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Canvas:</span>
              <span className="font-bold text-slate-50">{canvasWidth} × {canvasHeight} px</span>
            </div>
          </div>
        )}

        {!hasImage && (
          <div className="flex flex-col items-center justify-center gap-3 text-slate-500 text-center max-w-xs p-8">
            <svg viewBox="0 0 24 24" className="w-12 h-12 opacity-30" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
            <p className="text-sm font-semibold text-slate-400">Belum ada gambar yang di-load</p>
            <p className="text-[11px] leading-relaxed">
              Upload file sprite sheet atau gambar satuan di panel kiri untuk mulai slicing &amp; ekspor Solar2D Lua.
            </p>
          </div>
        )}

        <canvas
          ref={canvasRef}
          id="previewCanvas"
          className={hasImage ? '' : 'hidden'}
          width={canvasWidth}
          height={canvasHeight}
          onClick={handleClick}
        />
      </div>
    </section>
  );
}
