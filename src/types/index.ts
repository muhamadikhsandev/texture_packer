export type UploadMode = 'single' | 'multi';
export type SliceMode = 'tight' | 'uniform';

export interface SpriteSlice {
  x: number;
  y: number;
  w: number;
  h: number;
  originalId: number;
  customName: string;
  customOrder: number | null;
  sourceName?: string;
}

export interface RawImageItem {
  id: number;
  rawImg: HTMLImageElement;
  fileName: string;
  rawW: number;
  rawH: number;
}

export interface ProcessedImageItem {
  id: number;
  img: HTMLCanvasElement | HTMLImageElement;
  fileName: string;
  w: number;
  h: number;
}

export interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error';
}

export interface SessionMeta {
  uploadMode: UploadMode;
  sliceMode: SliceMode;
  baseName: string;
  colsValue: string;
  clickOrderSequence: number[];
  rawBounds: SpriteSlice[];
  processedSlices: SpriteSlice[];
  canvasW: number;
  canvasH: number;
}

export interface MultiImageMeta {
  id: number;
  fileName: string;
  rawW: number;
  rawH: number;
}
