import type { DecodedFrame } from './frameLoader.ts';

export interface CanvasDrawRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function computeAspectFitRect(params: {
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  readonly imageWidth: number;
  readonly imageHeight: number;
  readonly fit?: 'contain' | 'cover' | undefined;
}): CanvasDrawRect {
  const { canvasWidth, canvasHeight, imageWidth, imageHeight } = params;
  const fit = params.fit ?? 'contain';
  if (
    canvasWidth <= 0 ||
    canvasHeight <= 0 ||
    imageWidth <= 0 ||
    imageHeight <= 0
  ) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  const scaleX = canvasWidth / imageWidth;
  const scaleY = canvasHeight / imageHeight;
  const scale =
    fit === 'cover' ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);

  const width = Math.round(imageWidth * scale);
  const height = Math.round(imageHeight * scale);
  const x = Math.round((canvasWidth - width) * 0.5);
  const y = Math.round((canvasHeight - height) * 0.5);

  return { x, y, width, height };
}

export function syncCanvasBackingStore(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  maxDpr = 2,
): boolean {
  const rawDpr =
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const dpr = Math.max(1, Math.min(maxDpr, rawDpr));
  const targetWidth = Math.max(1, Math.round(cssWidth * dpr));
  const targetHeight = Math.max(1, Math.round(cssHeight * dpr));

  if (canvas.width === targetWidth && canvas.height === targetHeight) {
    return false;
  }

  canvas.width = targetWidth;
  canvas.height = targetHeight;
  return true;
}

export function drawDecodedFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  frame: DecodedFrame,
  fit: 'contain' | 'cover' = 'contain',
): boolean {
  const source = frame.source;
  if (!source) return false;

  const cw = canvas.width;
  const ch = canvas.height;
  if (cw <= 0 || ch <= 0) return false;

  const rect = computeAspectFitRect({
    canvasWidth: cw,
    canvasHeight: ch,
    imageWidth: frame.width,
    imageHeight: frame.height,
    fit,
  });
  if (rect.width <= 0 || rect.height <= 0) return false;

  ctx.save();
  ctx.fillStyle = '#080D12';
  ctx.fillRect(0, 0, cw, ch);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height);
  ctx.restore();
  return true;
}
