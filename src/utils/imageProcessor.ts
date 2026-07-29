import { SpriteSlice } from '../types';

export function detectSpriteBounds(imgData: ImageData): SpriteSlice[] {
  const { width, height, data } = imgData;
  const total = width * height;
  const visited = new Uint8Array(total);
  const qX = new Int32Array(total);
  const qY = new Int32Array(total);
  const bounds: SpriteSlice[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (data[idx * 4 + 3] > 10 && !visited[idx]) {
        let minX = x, maxX = x, minY = y, maxY = y;
        let head = 0, tail = 0;
        qX[tail] = x;
        qY[tail++] = y;
        visited[idx] = 1;

        while (head < tail) {
          const cx = qX[head];
          const cy = qY[head++];

          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          if (cx + 1 < width) {
            const nIdx = cy * width + (cx + 1);
            if (data[nIdx * 4 + 3] > 10 && !visited[nIdx]) {
              visited[nIdx] = 1;
              qX[tail] = cx + 1;
              qY[tail++] = cy;
            }
          }
          if (cx - 1 >= 0) {
            const nIdx = cy * width + (cx - 1);
            if (data[nIdx * 4 + 3] > 10 && !visited[nIdx]) {
              visited[nIdx] = 1;
              qX[tail] = cx - 1;
              qY[tail++] = cy;
            }
          }
          if (cy + 1 < height) {
            const nIdx = (cy + 1) * width + cx;
            if (data[nIdx * 4 + 3] > 10 && !visited[nIdx]) {
              visited[nIdx] = 1;
              qX[tail] = cx;
              qY[tail++] = cy + 1;
            }
          }
          if (cy - 1 >= 0) {
            const nIdx = (cy - 1) * width + cx;
            if (data[nIdx * 4 + 3] > 10 && !visited[nIdx]) {
              visited[nIdx] = 1;
              qX[tail] = cx;
              qY[tail++] = cy - 1;
            }
          }
        }

        bounds.push({
          x: minX,
          y: minY,
          w: (maxX - minX) + 1,
          h: (maxY - minY) + 1,
          originalId: bounds.length + 1,
          customName: '',
          customOrder: null
        });
      }
    }
  }

  return bounds;
}

export interface CropResult {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

export function getCroppedCanvas(img: HTMLImageElement): CropResult {
  const tempCanvas = document.createElement('canvas');
  const w = img.width;
  const h = img.height;
  tempCanvas.width = w;
  tempCanvas.height = h;
  const tempCtx = tempCanvas.getContext('2d');
  tempCtx?.drawImage(img, 0, 0);

  const imgData = tempCtx?.getImageData(0, 0, w, h);
  if (!imgData) return { canvas: tempCanvas, w, h };

  const data32 = new Uint32Array(imgData.data.buffer);
  let minY = -1, maxY = -1, minX = w, maxX = -1;

  for (let y = 0; y < h; y++) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      if ((data32[rowOffset + x] >>> 24) > 10) {
        minY = y;
        break;
      }
    }
    if (minY !== -1) break;
  }

  if (minY === -1) {
    return { canvas: tempCanvas, w, h };
  }

  for (let y = h - 1; y >= minY; y--) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      if ((data32[rowOffset + x] >>> 24) > 10) {
        maxY = y;
        break;
      }
    }
    if (maxY !== -1) break;
  }

  for (let y = minY; y <= maxY; y++) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      if ((data32[rowOffset + x] >>> 24) > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }

  const cropW = (maxX - minX) + 1;
  const cropH = (maxY - minY) + 1;

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = cropW;
  cropCanvas.height = cropH;
  const cropCtx = cropCanvas.getContext('2d');
  cropCtx?.drawImage(tempCanvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);

  return { canvas: cropCanvas, w: cropW, h: cropH };
}
