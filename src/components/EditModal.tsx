'use client';

import React, { useState, useEffect, useRef } from 'react';
import { SpriteSlice } from '../types';

interface EditModalProps {
  isOpen: boolean;
  slice: SpriteSlice | null;
  onClose: () => void;
  onSave: (newName: string) => void;
}

export default function EditModal({ isOpen, slice, onClose, onSave }: EditModalProps) {
  const [name, setName] = useState<string>('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (slice) {
      setName(slice.customName || '');
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [slice]);

  if (!isOpen || !slice) return null;

  const handleSave = () => onSave(name.trim());
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleSave();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#04070e]/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-white/[.08] rounded-xl w-full max-w-sm p-5 flex flex-col gap-4 shadow-[0_20px_50px_rgba(0,0,0,0.8)]"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-slate-50">Edit Nama Frame</h3>
          <span className="text-[11px] font-mono text-cyan-400 bg-cyan-500/10 border border-cyan-500/30 px-2 py-0.5 rounded">
            ID: #{slice.originalId} (Frame #{slice.customOrder})
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="modalNameInput" className="text-[11px] font-semibold text-slate-400">
            Nama Identifikasi Frame (Lua Key &amp; Sheet Name):
          </label>
          <input
            ref={inputRef}
            type="text"
            id="modalNameInput"
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={handleKeyDown}
            className="w-full bg-[#060911] border border-slate-800 focus:border-cyan-500 text-slate-50 rounded-md px-3 py-2 text-sm font-mono outline-none transition-colors"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md text-xs font-bold bg-slate-800/60 border border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-slate-50 transition-all cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-2 rounded-md text-xs font-bold bg-cyan-500 text-[#041018] hover:bg-cyan-600 shadow-[0_4px_12px_rgba(6,182,212,0.3)] transition-all cursor-pointer"
          >
            Simpan
          </button>
        </div>
      </div>
    </div>
  );
}
