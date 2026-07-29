import { SpriteSlice, UploadMode, ProcessedImageItem } from '../types';

interface GenerateLuaArgs {
  processedSlices: SpriteSlice[];
  canvasWidth: number;
  canvasHeight: number;
  baseName: string;
}

export function generateSolar2DLua({ processedSlices, canvasWidth, canvasHeight, baseName }: GenerateLuaArgs): string | null {
  const activeSlices = processedSlices
    .filter(o => o.customOrder !== null)
    .sort((a, b) => (a.customOrder ?? 0) - (b.customOrder ?? 0));

  if (activeSlices.length === 0) {
    return null;
  }

  const cleanBaseName = (baseName || 'sprite').trim().toLowerCase();
  const baseNameUpper = cleanBaseName.toUpperCase();
  const date = new Date().toLocaleString('id-ID');

  let lua = `-- ====================================================================\n`;
  lua += `-- SOLAR2D SPRITE SHEET DATA - ${baseNameUpper}\n`;
  lua += `-- Generated via Solar2D Sprite Studio (Next.js TS)\n`;
  lua += `-- Date: ${date}\n`;
  lua += `-- ====================================================================\n\n`;
  lua += `local M = {}\n\n`;
  lua += `-- Indeks Frame Ekspresi / Animasi\n`;

  activeSlices.forEach((box, idx) => {
    const frameKey = (box.customName || `${cleanBaseName}_${idx + 1}`).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    lua += `M.FRAME_${frameKey} = ${idx + 1}\n`;
  });

  lua += `\n-- Mapping Nama Frame -> Indeks\n`;
  lua += `M.frameNameToIndex = {\n`;
  activeSlices.forEach((box, idx) => {
    const frameName = (box.customName || `${cleanBaseName}_${idx + 1}`).toLowerCase();
    const frameKey = frameName.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    lua += `    ["${frameName}"] = M.FRAME_${frameKey},\n`;
  });
  lua += `}\n\n`;

  lua += `-- Mapping Indeks -> Nama Label\n`;
  lua += `M.frameIndexToName = {\n`;
  activeSlices.forEach((box, idx) => {
    const labelName = (box.customName || `${cleanBaseName}_${idx + 1}`).toUpperCase().replace(/_/g, ' ');
    lua += `    [${idx + 1}] = "${labelName}",\n`;
  });
  lua += `}\n\n`;

  lua += `-- Koordinat Potongan Sprite Sheet untuk graphics.newImageSheet()\n`;
  lua += `M.sheetOptions = {\n`;
  lua += `    frames = {\n`;
  activeSlices.forEach((box) => {
    const nameStr = (box.customName || `${cleanBaseName}_${box.customOrder}`).toLowerCase();
    lua += `        { name = "${nameStr}", x = ${box.x}, y = ${box.y}, width = ${box.w}, height = ${box.h} },\n`;
  });
  lua += `    },\n`;
  lua += `    sheetContentWidth  = ${canvasWidth},\n`;
  lua += `    sheetContentHeight = ${canvasHeight},\n`;
  lua += `}\n\n`;

  lua += `-- Path file texture (dapat sesuaikan loader asset Anda)\n`;
  lua += `local assets = require("modules.core.asset_loader")\n`;
  lua += `M.textureFile = assets.spriteFace("${cleanBaseName}", "${cleanBaseName}_sheet")\n\n`;
  lua += `return M\n`;

  return lua;
}

export function fallbackDownload(content: string | Blob, filename: string, type: string): void {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface SaveLuaArgs extends GenerateLuaArgs {
  showToast: (msg: string, type?: 'success' | 'error') => void;
  setLuaFileHandle: (handle: any) => void;
}

export async function saveLuaWithPicker({ processedSlices, canvasWidth, canvasHeight, baseName, showToast, setLuaFileHandle }: SaveLuaArgs): Promise<void> {
  const luaContent = generateSolar2DLua({ processedSlices, canvasWidth, canvasHeight, baseName });
  if (!luaContent) {
    showToast('Silakan pilih minimal satu frame sprite terlebih dahulu!', 'error');
    return;
  }

  const cleanBaseName = (baseName || 'sprite').trim().toLowerCase();
  const defaultFilename = `${cleanBaseName}_sheet.lua`;

  try {
    if ('showSaveFilePicker' in window) {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: defaultFilename,
        types: [{
          description: 'Solar2D Lua Module',
          accept: { 'text/x-lua': ['.lua'] }
        }]
      });

      const writable = await handle.createWritable();
      await writable.write(luaContent);
      await writable.close();

      setLuaFileHandle(handle);
      showToast(`File ${handle.name} berhasil disimpan!`);
    } else {
      fallbackDownload(luaContent, defaultFilename, 'text/x-lua');
      showToast(`File ${defaultFilename} didownload!`);
    }
  } catch (err: any) {
    if (err.name !== 'AbortError') {
      fallbackDownload(luaContent, defaultFilename, 'text/x-lua');
    }
  }
}

interface QuickUpdateLuaArgs extends SaveLuaArgs {
  luaFileHandle: any;
}

export async function quickUpdateLua({ processedSlices, canvasWidth, canvasHeight, baseName, showToast, luaFileHandle, setLuaFileHandle }: QuickUpdateLuaArgs): Promise<void> {
  const luaContent = generateSolar2DLua({ processedSlices, canvasWidth, canvasHeight, baseName });
  if (!luaContent) {
    showToast('Silakan pilih minimal satu frame sprite terlebih dahulu!', 'error');
    return;
  }

  if (luaFileHandle && 'createWritable' in luaFileHandle) {
    try {
      const writable = await luaFileHandle.createWritable();
      await writable.write(luaContent);
      await writable.close();
      showToast(`Update sukses! File ${luaFileHandle.name} diperbarui langsung.`, 'success');
      return;
    } catch (err) {
      console.warn('Direct file update failed, prompting picker', err);
    }
  }

  await saveLuaWithPicker({ processedSlices, canvasWidth, canvasHeight, baseName, showToast, setLuaFileHandle });
}

interface DownloadWebPArgs {
  processedMultiImages: ProcessedImageItem[];
  rawBounds: SpriteSlice[];
  originalImage: HTMLImageElement | null;
  uploadMode: UploadMode;
  canvasWidth: number;
  canvasHeight: number;
  baseName: string;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function downloadWebP({
  processedMultiImages,
  rawBounds,
  originalImage,
  uploadMode,
  canvasWidth,
  canvasHeight,
  baseName,
  showToast
}: DownloadWebPArgs): void {
  const cleanBaseName = (baseName || 'sprite').trim().toLowerCase();
  const cleanCanvas = document.createElement('canvas');
  cleanCanvas.width = canvasWidth;
  cleanCanvas.height = canvasHeight;
  const cleanCtx = cleanCanvas.getContext('2d');

  if (!cleanCtx) return;

  if (uploadMode === 'single' && originalImage) {
    cleanCtx.drawImage(originalImage, 0, 0);
  } else if (uploadMode === 'multi') {
    processedMultiImages.forEach((item, idx) => {
      const box = rawBounds[idx];
      if (box) {
        cleanCtx.drawImage(item.img, box.x, box.y, box.w, box.h);
      }
    });
  }

  cleanCanvas.toBlob(async (blob) => {
    if (!blob) return;
    const fileName = `${cleanBaseName}_sheet.webp`;
    try {
      if ('showSaveFilePicker' in window) {
        const handle = await (window as any).showSaveFilePicker({
          suggestedName: fileName,
          types: [{
            description: 'WebP Image Sheet',
            accept: { 'image/webp': ['.webp'] }
          }]
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        showToast(`File image ${handle.name} berhasil disimpan!`);
      } else {
        fallbackDownload(blob, fileName, 'image/webp');
        showToast(`WebP image ${fileName} didownload!`);
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        fallbackDownload(blob, fileName, 'image/webp');
      }
    }
  }, 'image/webp', 0.95);
}
