import { UploadMode, SliceMode, SpriteSlice, RawImageItem, SessionMeta, MultiImageMeta } from '../types';

const IDB_NAME = 'SpritePacker_NextTS_v1';
const IDB_STORE = 'session';
let db: IDBDatabase | null = null;

export function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return;
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = (e: IDBVersionChangeEvent) => {
      const d = (e.target as IDBOpenDBRequest).result;
      if (!d.objectStoreNames.contains(IDB_STORE)) {
        d.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = (e: Event) => {
      db = (e.target as IDBOpenDBRequest).result as IDBDatabase;
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
}

export function idbSet(key: string, value: any): void {
  if (!db) return;
  const tx = db.transaction(IDB_STORE, 'readwrite');
  tx.objectStore(IDB_STORE).put(value, key);
}

export function idbGet<T = any>(key: string): Promise<T | null> {
  return new Promise((resolve, reject) => {
    if (!db) return resolve(null);
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function idbClear(): void {
  if (!db) return;
  const tx = db.transaction(IDB_STORE, 'readwrite');
  tx.objectStore(IDB_STORE).clear();
}

interface SaveSessionArgs {
  uploadMode: UploadMode;
  sliceMode: SliceMode;
  baseName: string;
  colsValue: number;
  clickOrderSequence: number[];
  rawBounds: SpriteSlice[];
  processedSlices: SpriteSlice[];
  canvasWidth: number;
  canvasHeight: number;
  canvasElement: HTMLCanvasElement | null;
  rawMultiImages: RawImageItem[];
}

export function saveSession({
  uploadMode,
  sliceMode,
  baseName,
  colsValue,
  clickOrderSequence,
  rawBounds,
  processedSlices,
  canvasWidth,
  canvasHeight,
  canvasElement,
  rawMultiImages
}: SaveSessionArgs): void {
  idbSet('meta', {
    uploadMode,
    sliceMode,
    baseName,
    colsValue: String(colsValue),
    clickOrderSequence: [...clickOrderSequence],
    rawBounds,
    processedSlices,
    canvasW: canvasWidth,
    canvasH: canvasHeight
  } as SessionMeta);

  if (canvasElement && !canvasElement.classList.contains('hidden')) {
    canvasElement.toBlob(blob => {
      if (blob) idbSet('canvasBlob', blob);
    }, 'image/webp', 0.92);
  }

  if (uploadMode === 'multi' && rawMultiImages.length > 0) {
    idbSet('multiImagesMeta', rawMultiImages.map(item => ({
      id: item.id,
      fileName: item.fileName,
      rawW: item.rawW,
      rawH: item.rawH
    } as MultiImageMeta)));

    rawMultiImages.forEach(item => {
      const tmp = document.createElement('canvas');
      tmp.width = item.rawW;
      tmp.height = item.rawH;
      tmp.getContext('2d')?.drawImage(item.rawImg, 0, 0);
      tmp.toBlob(blob => {
        if (blob) idbSet(`img_${item.id}`, blob);
      }, 'image/webp', 0.92);
    });
  } else {
    idbSet('multiImagesMeta', null);
  }
}

export interface RestoredSession {
  meta: SessionMeta;
  canvasBlob: Blob | null;
  multiImages: RawImageItem[];
}

export async function loadSession(): Promise<RestoredSession | null> {
  const meta = await idbGet<SessionMeta>('meta');
  if (!meta) return null;

  const canvasBlob = await idbGet<Blob>('canvasBlob');
  const multiImages: RawImageItem[] = [];

  if (meta.uploadMode === 'multi') {
    const imgMeta = await idbGet<MultiImageMeta[]>('multiImagesMeta');
    if (imgMeta && imgMeta.length > 0) {
      await Promise.all(imgMeta.map(async m => {
        const blob = await idbGet<Blob>(`img_${m.id}`);
        if (!blob) return;
        await new Promise<void>(resolve => {
          const url = URL.createObjectURL(blob);
          const img = new Image();
          img.onload = () => {
            URL.revokeObjectURL(url);
            multiImages.push({
              id: m.id,
              rawImg: img,
              fileName: m.fileName,
              rawW: m.rawW,
              rawH: m.rawH
            });
            resolve();
          };
          img.src = url;
        });
      }));
      multiImages.sort((a, b) => a.id - b.id);
    }
  }

  return {
    meta,
    canvasBlob,
    multiImages
  };
}
