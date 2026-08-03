'use client';

import React, { useState, useRef } from 'react';
import { UploadMode, SliceMode, SpriteSlice } from '../types';

interface SidebarProps {
  uploadMode: UploadMode;
  setUploadMode: (mode: UploadMode) => void;
  sliceMode: SliceMode;
  setSliceMode: (mode: SliceMode) => void;
  baseName: string;
  setBaseName: (name: string) => void;
  cols: number;
  setCols: (cols: number) => void;
  processedSlices: SpriteSlice[];
  onFilesAdded: (files: File[]) => void;
  onResetClicks: () => void;
  onApplyNamingTemplate: (type: 'numbers' | 'split') => void;
  onOpenEditModal: (slice: SpriteSlice) => void;
  onDeleteSlice: (id: number) => void;
  hasImage: boolean;
  activeTab?: 'settings' | 'canvas' | 'list';
}

export default function Sidebar({
  uploadMode, setUploadMode,
  sliceMode, setSliceMode,
  baseName, setBaseName,
  cols, setCols,
  processedSlices,
  onFilesAdded, onResetClicks,
  onApplyNamingTemplate,
  onOpenEditModal, onDeleteSlice,
  hasImage,
  activeTab = 'settings',
}: SidebarProps) {
  const [dragActive, setDragActive] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault(); e.stopPropagation();
    setDragActive(e.type === 'dragenter' || e.type === 'dragover');
  };
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault(); e.stopPropagation();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
    if (files.length) onFilesAdded(files);
  };
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) { onFilesAdded(Array.from(e.target.files)); e.target.value = ''; }
  };

  const sorted = [...processedSlices].sort((a, b) => {
    if (a.customOrder === null && b.customOrder === null) return a.originalId - b.originalId;
    if (a.customOrder === null) return 1;
    if (b.customOrder === null) return -1;
    return a.customOrder - b.customOrder;
  });

  const cardCls = 'bg-slate-900/75 border border-white/[.08] rounded-2xl p-5 flex flex-col gap-4 shadow-[0_8px_24px_rgba(0,0,0,0.3)]';
  const labelCls = 'text-[11px] font-semibold text-slate-400';
  const segmentWrap = 'flex bg-[#060911] border border-slate-800 rounded-xl p-1 gap-1';
  const segBtn = (active: boolean) =>
    `flex-1 border-none text-xs font-bold py-1.5 px-2 rounded-lg cursor-pointer transition-all ${
      active ? 'bg-cyan-500 text-[#041018] shadow-[0_2px_8px_rgba(6,182,212,0.3)]' : 'bg-transparent text-slate-400 hover:text-slate-50'
    }`;

  return (
    <aside className={`flex flex-col gap-4 ${activeTab === 'canvas' ? 'max-lg:hidden' : 'flex'}`}>
      {/* Card 1: Upload */}
      <section className={`${cardCls} ${activeTab !== 'settings' ? 'max-lg:hidden' : ''}`}>
        <div className="flex items-center gap-2">
          <StepBadge n={1} />
          <h2 className="text-xs font-bold uppercase tracking-widest text-slate-50">Pengaturan Upload</h2>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className={labelCls}>Metode Input Gambar:</span>
          <div className={segmentWrap}>
            <button className={segBtn(uploadMode === 'single')} onClick={() => setUploadMode('single')}>Single Sprite Sheet</button>
            <button className={segBtn(uploadMode === 'multi')} onClick={() => setUploadMode('multi')}>Multi Gambar</button>
          </div>
        </div>

        <div
          onClick={() => fileInputRef.current?.click()}
          onDragEnter={handleDrag} onDragOver={handleDrag}
          onDragLeave={handleDrag} onDrop={handleDrop}
          className={`flex flex-col items-center gap-2 border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all
            ${dragActive ? 'border-cyan-500 bg-cyan-500/5' : 'border-slate-800 bg-[#060911]/50 hover:border-cyan-500/60 hover:bg-cyan-500/[.03]'}`}
        >
          <svg viewBox="0 0 24 24" className={`w-6 h-6 transition-colors ${dragActive ? 'text-cyan-400' : 'text-slate-600'}`} fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
          </svg>
          <span className="text-sm font-semibold text-slate-50">
            {uploadMode === 'single' ? 'Pilih Single Sprite Sheet' : 'Tambah Gambar Satuan (Multi)'}
          </span>
          <span className="text-[11px] text-slate-500">atau drag &amp; drop file gambar di sini</span>
          <input ref={fileInputRef} type="file" accept="image/*" multiple={uploadMode === 'multi'} className="hidden" onChange={handleFileChange} />
        </div>

        {uploadMode === 'multi' && (
          <div className="flex flex-col gap-1.5">
            <label className={labelCls}>Kolom Layout Canvas:</label>
            <input
              type="number" min="1" value={cols}
              onChange={e => setCols(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-20 bg-[#060911] border border-slate-800 focus:border-cyan-500 text-cyan-400 font-bold text-center font-mono text-sm rounded-lg py-1.5 outline-none transition-colors"
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <span className={labelCls}>Metode Deteksi &amp; Slicing:</span>
          <div className={segmentWrap}>
            <button className={segBtn(sliceMode === 'tight')} onClick={() => setSliceMode('tight')}>Tight Auto (Pas)</button>
            <button className={segBtn(sliceMode === 'uniform')} onClick={() => setSliceMode('uniform')}>Uniform (Ukuran Sama)</button>
          </div>
        </div>
      </section>

      {/* Card 2: Naming */}
      <section className={`${cardCls} ${activeTab !== 'settings' ? 'max-lg:hidden' : ''}`}>
        <div className="flex items-center gap-2">
          <StepBadge n={2} />
          <h2 className="text-xs font-bold uppercase tracking-widest text-slate-50">Penamaan &amp; Module Lua</h2>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className={labelCls}>Nama Module / Prefix:</label>
          <input
            type="text" placeholder="bima / leaf" value={baseName}
            onChange={e => setBaseName(e.target.value)}
            className="w-full bg-[#060911] border border-slate-800 focus:border-cyan-500 text-slate-50 rounded-lg px-3 py-2 text-sm font-mono outline-none transition-colors"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className={labelCls}>Template Penamaan Cepat:</span>
          <div className="grid grid-cols-2 gap-2">
            {[
              ['numbers', 'sprite_01, sprite_02'],
              ['split', 'variant_a / variant_b'],
            ].map(([type, label]) => (
              <button key={type} onClick={() => onApplyNamingTemplate(type as 'numbers' | 'split')}
                className="bg-slate-800/60 border border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-slate-50 hover:border-slate-600 text-[11px] font-medium py-2 px-2 rounded-lg cursor-pointer transition-all">
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Card 3: Sprite List */}
      {hasImage && (
        <section className={`${cardCls} flex-1 ${activeTab !== 'list' ? 'max-lg:hidden' : ''}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <StepBadge n={3} />
              <h2 className="text-xs font-bold uppercase tracking-widest text-slate-50">Urutan &amp; Label Frame</h2>
            </div>
            <button onClick={onResetClicks}
              className="text-[11px] text-rose-500 underline bg-transparent border-none cursor-pointer hover:text-rose-400">
              Reset Klik
            </button>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Klik sprite pada canvas preview sesuai urutan animasi/frame yang diinginkan.
          </p>

          <div className="flex flex-col gap-1.5 max-h-96 overflow-y-auto pr-1">
            {sorted.map(box => {
              const active = box.customOrder !== null;
              return (
                <div key={box.originalId}
                  className={`grid items-center gap-2 px-2 py-1.5 rounded-lg border transition-all
                    ${active
                      ? 'bg-emerald-500/[.08] border-emerald-500/30'
                      : 'bg-[#060911]/40 border-white/5'
                    }`}
                  style={{ gridTemplateColumns: '32px 34px 1fr auto' }}
                >
                  <div className={`text-center text-[11px] font-extrabold font-mono py-0.5 rounded border
                    ${active ? 'text-cyan-400 border-cyan-500/40 bg-cyan-500/10' : 'text-slate-500 border-slate-800 bg-[#060911]'}`}>
                    {active ? box.customOrder : '-'}
                  </div>

                  <span className="text-[10px] font-mono text-slate-500 text-center">#{box.originalId}</span>

                  <div
                    onClick={() => active && onOpenEditModal(box)}
                    className={`flex items-center justify-between gap-1.5 bg-[#060911] border rounded-md px-2 py-1 text-xs font-mono overflow-hidden transition-colors
                      ${active ? 'border-slate-800 hover:border-cyan-500 cursor-pointer' : 'border-slate-800/60 cursor-default'}`}
                  >
                    <span className={`truncate flex-1 ${!active || !box.customName ? 'text-slate-600 italic' : 'text-slate-50'}`}>
                      {active ? (box.customName || '(Beri Nama)') : '(Belum dipilih)'}
                    </span>
                    {active && (
                      <button onClick={e => { e.stopPropagation(); onOpenEditModal(box); }}
                        className="text-cyan-400 bg-transparent border-none cursor-pointer flex items-center shrink-0 p-0.5 hover:text-cyan-300">
                        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                        </svg>
                      </button>
                    )}
                  </div>

                  <button
                    onClick={() => onDeleteSlice(box.originalId)}
                    className="text-slate-600 hover:text-rose-500 hover:bg-rose-500/10 bg-transparent border-none cursor-pointer flex items-center p-1 rounded transition-all"
                    title="Hapus sprite"
                  >
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </aside>
  );
}

function StepBadge({ n }: { n: number }) {
  return (
    <div className="w-5 h-5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 text-[10px] font-bold flex items-center justify-center shrink-0">
      {n}
    </div>
  );
}
