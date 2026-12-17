import { useCallback, useEffect, useState, type CSSProperties } from 'react';

export interface ImageBackgroundMatch {
  /** Exact CSS background string: solid rgb(...), exact Coons-patch edge-extended backdrop, or 'transparent' for alpha cutouts */
  background: string;
  /** Representative solid rgb(...) color for luminance/accent checks, or null if transparent */
  solidColor: string | null;
  /** True when the image perimeter itself has transparent pixels (alpha cutout PNG/WebP) */
  isTransparent: boolean;
  /** True when the sampled opaque background is dark (WCAG relative luminance < 0.34) */
  isDark: boolean;
}

interface RgbPixel {
  r: number;
  g: number;
  b: number;
}

const SAMPLE_CACHE = new Map<string, ImageBackgroundMatch>();
const MAX_CACHE_ENTRIES = 500;
const PENDING_CORS_RETRY = new Set<string>();

function setCacheEntry(key: string, value: ImageBackgroundMatch) {
  if (!key) return;
  if (SAMPLE_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = SAMPLE_CACHE.keys().next().value;
    if (oldestKey !== undefined) SAMPLE_CACHE.delete(oldestKey);
  }
  SAMPLE_CACHE.set(key, value);
}

export function getCachedImageBackground(src?: string | null): ImageBackgroundMatch | null {
  if (!src) return null;
  return SAMPLE_CACHE.get(src) ?? null;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function clamp01(n: number): number {
  return n <= 0 ? 0 : n >= 1 ? 1 : n;
}

function rgbString(c: RgbPixel): string {
  return `rgb(${clampByte(c.r)}, ${clampByte(c.g)}, ${clampByte(c.b)})`;
}

function colorDist(a: RgbPixel, b: RgbPixel): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function maxChannelDiff(a: RgbPixel, b: RgbPixel): number {
  return Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b));
}

function computeRelativeLuminance(c: RgbPixel): number {
  const toLinear = (v: number) => {
    const s = clampByte(v) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b);
}

function medianChannel(values: number[]): number {
  if (values.length === 0) return 255;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
  return sorted[mid];
}

/**
 * Extracts the exact dominant background RGB from a set of edge pixels.
 * Uses tight-cluster mode + channel-wise median so foreground shadows or bases
 * touching part of an edge are ignored while matching the true backdrop pixel-for-pixel.
 */
function dominantExactRgb(pixels: RgbPixel[]): RgbPixel {
  if (pixels.length === 0) return { r: 255, g: 255, b: 255 };
  if (pixels.length === 1) return pixels[0];

  const bins = new Map<string, RgbPixel[]>();
  for (const p of pixels) {
    const key = `${p.r >> 2},${p.g >> 2},${p.b >> 2}`;
    const bucket = bins.get(key);
    if (bucket) bucket.push(p);
    else bins.set(key, [p]);
  }

  let bestSeed: RgbPixel = pixels[0];
  let bestCount = -1;
  for (const bucket of bins.values()) {
    if (bucket.length > bestCount) {
      bestCount = bucket.length;
      bestSeed = {
        r: medianChannel(bucket.map((p) => p.r)),
        g: medianChannel(bucket.map((p) => p.g)),
        b: medianChannel(bucket.map((p) => p.b)),
      };
    }
  }

  const cluster = pixels.filter((p) => colorDist(p, bestSeed) <= 16);
  const target = cluster.length > 0 ? cluster : pixels;

  return {
    r: medianChannel(target.map((p) => p.r)),
    g: medianChannel(target.map((p) => p.g)),
    b: medianChannel(target.map((p) => p.b)),
  };
}

/**
 * Smooths an edge array with a small 5-sample median window to eliminate JPEG grain
 * while preserving exact studio lighting & cyclorama floor transitions along the border.
 */
function smoothEdgeProfile(edge: RgbPixel[]): RgbPixel[] {
  const len = edge.length;
  if (len <= 2) return edge;
  const out: RgbPixel[] = new Array(len);
  for (let i = 0; i < len; i++) {
    const rWin: number[] = [];
    const gWin: number[] = [];
    const bWin: number[] = [];
    const start = Math.max(0, i - 2);
    const end = Math.min(len - 1, i + 2);
    for (let j = start; j <= end; j++) {
      rWin.push(edge[j].r);
      gWin.push(edge[j].g);
      bWin.push(edge[j].b);
    }
    out[i] = {
      r: medianChannel(rWin),
      g: medianChannel(gWin),
      b: medianChannel(bWin),
    };
  }
  return out;
}

function sampleEdgeAt(edge: RgbPixel[], t: number): RgbPixel {
  const len = edge.length;
  if (len === 0) return { r: 255, g: 255, b: 255 };
  if (len === 1) return edge[0];
  const clamped = clamp01(t);
  const pos = clamped * (len - 1);
  const i0 = Math.floor(pos);
  const i1 = Math.min(len - 1, i0 + 1);
  const frac = pos - i0;
  const a = edge[i0];
  const b = edge[i1];
  return {
    r: a.r + (b.r - a.r) * frac,
    g: a.g + (b.g - a.g) * frac,
    b: a.b + (b.b - a.b) * frac,
  };
}

let sharedSampleCanvas: HTMLCanvasElement | null = null;
let sharedSampleCtx: CanvasRenderingContext2D | null = null;
let sharedBackdropCanvas: HTMLCanvasElement | null = null;
let sharedBackdropCtx: CanvasRenderingContext2D | null = null;

function getSamplingContext(width: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!sharedSampleCanvas) {
    sharedSampleCanvas = document.createElement('canvas');
    sharedSampleCanvas.height = 1;
    sharedSampleCtx = sharedSampleCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!sharedSampleCtx) return null;
  if (sharedSampleCanvas.width !== width) {
    sharedSampleCanvas.width = width;
  }
  sharedSampleCtx.imageSmoothingEnabled = false;
  return sharedSampleCtx;
}

/**
 * Generates an exact 32x32 Coons-patch edge-extended backdrop PNG data URL for studio photos
 * with natural lighting gradients, side shadows, or cyclorama floor sweeps.
 * Guarantees pixel-accurate matching along all 4 outer edges (top, bottom, left, right)
 * without ever modifying the product image itself.
 */
function buildCoonsEdgeBackdropUrl(
  topEdge: RgbPixel[],
  bottomEdge: RgbPixel[],
  leftEdge: RgbPixel[],
  rightEdge: RgbPixel[],
  naturalWidth: number,
  naturalHeight: number
): string | null {
  if (typeof document === 'undefined') return null;
  const SIZE = 32;
  if (!sharedBackdropCanvas) {
    sharedBackdropCanvas = document.createElement('canvas');
    sharedBackdropCanvas.width = SIZE;
    sharedBackdropCanvas.height = SIZE;
    sharedBackdropCtx = sharedBackdropCanvas.getContext('2d');
  }
  if (!sharedBackdropCtx || !sharedBackdropCanvas) return null;

  const topS = smoothEdgeProfile(topEdge);
  const botS = smoothEdgeProfile(bottomEdge);
  const leftS = smoothEdgeProfile(leftEdge);
  const rightS = smoothEdgeProfile(rightEdge);

  // Align exact rendered photo bounds inside a padded square display container (~8% padding)
  const INNER = 0.84;
  const rectW = naturalHeight > naturalWidth ? INNER * (naturalWidth / naturalHeight) : INNER;
  const rectH = naturalWidth > naturalHeight ? INNER * (naturalHeight / naturalWidth) : INNER;
  const leftInset = (1 - rectW) / 2;
  const topInset = (1 - rectH) / 2;

  const tl: RgbPixel = {
    r: (topS[0].r + leftS[0].r) / 2,
    g: (topS[0].g + leftS[0].g) / 2,
    b: (topS[0].b + leftS[0].b) / 2,
  };
  const tr: RgbPixel = {
    r: (topS[topS.length - 1].r + rightS[0].r) / 2,
    g: (topS[topS.length - 1].g + rightS[0].g) / 2,
    b: (topS[topS.length - 1].b + rightS[0].b) / 2,
  };
  const bl: RgbPixel = {
    r: (botS[0].r + leftS[leftS.length - 1].r) / 2,
    g: (botS[0].g + leftS[leftS.length - 1].g) / 2,
    b: (botS[0].b + leftS[leftS.length - 1].b) / 2,
  };
  const br: RgbPixel = {
    r: (botS[botS.length - 1].r + rightS[rightS.length - 1].r) / 2,
    g: (botS[botS.length - 1].g + rightS[rightS.length - 1].g) / 2,
    b: (botS[botS.length - 1].b + rightS[rightS.length - 1].b) / 2,
  };

  const imgData = sharedBackdropCtx.createImageData(SIZE, SIZE);
  const out = imgData.data;

  for (let cy = 0; cy < SIZE; cy++) {
    const ny = cy / (SIZE - 1);
    const v = clamp01((ny - topInset) / Math.max(0.01, rectH));
    const lv = sampleEdgeAt(leftS, v);
    const rv = sampleEdgeAt(rightS, v);

    for (let cx = 0; cx < SIZE; cx++) {
      const nx = cx / (SIZE - 1);
      const u = clamp01((nx - leftInset) / Math.max(0.01, rectW));
      const tu = sampleEdgeAt(topS, u);
      const bu = sampleEdgeAt(botS, u);

      const oneMinusU = 1 - u;
      const oneMinusV = 1 - v;

      const r =
        oneMinusV * tu.r +
        v * bu.r +
        oneMinusU * lv.r +
        u * rv.r -
        (oneMinusU * oneMinusV * tl.r +
          u * oneMinusV * tr.r +
          oneMinusU * v * bl.r +
          u * v * br.r);
      const g =
        oneMinusV * tu.g +
        v * bu.g +
        oneMinusU * lv.g +
        u * rv.g -
        (oneMinusU * oneMinusV * tl.g +
          u * oneMinusV * tr.g +
          oneMinusU * v * bl.g +
          u * v * br.g);
      const b =
        oneMinusV * tu.b +
        v * bu.b +
        oneMinusU * lv.b +
        u * rv.b -
        (oneMinusU * oneMinusV * tl.b +
          u * oneMinusV * tr.b +
          oneMinusU * v * bl.b +
          u * v * br.b);

      const idx = (cy * SIZE + cx) * 4;
      out[idx] = clampByte(r);
      out[idx + 1] = clampByte(g);
      out[idx + 2] = clampByte(b);
      out[idx + 3] = 255;
    }
  }

  sharedBackdropCtx.putImageData(imgData, 0, 0);
  return sharedBackdropCanvas.toDataURL('image/png');
}

function analyzeImagePixels(img: HTMLImageElement): ImageBackgroundMatch | null {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h) return null;

  const SAMPLES_PER_EDGE = 48;
  const TOTAL_SAMPLES = SAMPLES_PER_EDGE * 4;
  const ctx = getSamplingContext(TOTAL_SAMPLES);
  if (!ctx) return null;

  ctx.clearRect(0, 0, TOTAL_SAMPLES, 1);

  const maxX = Math.max(0, w - 1);
  const maxY = Math.max(0, h - 1);
  let writeIdx = 0;

  // 1) Top edge: left -> right
  for (let i = 0; i < SAMPLES_PER_EDGE; i++) {
    const sx = Math.round((i / (SAMPLES_PER_EDGE - 1)) * maxX);
    ctx.drawImage(img, sx, 0, 1, 1, writeIdx++, 0, 1, 1);
  }
  // 2) Bottom edge: left -> right
  for (let i = 0; i < SAMPLES_PER_EDGE; i++) {
    const sx = Math.round((i / (SAMPLES_PER_EDGE - 1)) * maxX);
    ctx.drawImage(img, sx, maxY, 1, 1, writeIdx++, 0, 1, 1);
  }
  // 3) Left edge: top -> bottom
  for (let i = 0; i < SAMPLES_PER_EDGE; i++) {
    const sy = Math.round((i / (SAMPLES_PER_EDGE - 1)) * maxY);
    ctx.drawImage(img, 0, sy, 1, 1, writeIdx++, 0, 1, 1);
  }
  // 4) Right edge: top -> bottom
  for (let i = 0; i < SAMPLES_PER_EDGE; i++) {
    const sy = Math.round((i / (SAMPLES_PER_EDGE - 1)) * maxY);
    ctx.drawImage(img, maxX, sy, 1, 1, writeIdx++, 0, 1, 1);
  }

  const data = ctx.getImageData(0, 0, TOTAL_SAMPLES, 1).data;

  let transparentCount = 0;
  const topPixels: RgbPixel[] = [];
  const bottomPixels: RgbPixel[] = [];
  const leftPixels: RgbPixel[] = [];
  const rightPixels: RgbPixel[] = [];

  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const offset = i * 4;
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const a = data[offset + 3];

    if (a < 25) {
      transparentCount++;
      continue;
    }
    if (a < 235) continue;

    const px: RgbPixel = { r, g, b };
    if (i < SAMPLES_PER_EDGE) topPixels.push(px);
    else if (i < SAMPLES_PER_EDGE * 2) bottomPixels.push(px);
    else if (i < SAMPLES_PER_EDGE * 3) leftPixels.push(px);
    else rightPixels.push(px);
  }

  // Genuine transparent PNG/WebP cutout detection
  if (transparentCount / TOTAL_SAMPLES >= 0.45) {
    return {
      background: 'transparent',
      solidColor: null,
      isTransparent: true,
      isDark: false,
    };
  }

  const allOpaque = [...topPixels, ...leftPixels, ...rightPixels, ...bottomPixels];
  if (allOpaque.length === 0) {
    return {
      background: 'transparent',
      solidColor: null,
      isTransparent: true,
      isDark: false,
    };
  }

  const topColor = dominantExactRgb(topPixels.length ? topPixels : allOpaque);
  const bottomColor = dominantExactRgb(bottomPixels.length ? bottomPixels : allOpaque);
  const leftColor = dominantExactRgb(leftPixels.length ? leftPixels : allOpaque);
  const rightColor = dominantExactRgb(rightPixels.length ? rightPixels : allOpaque);
  const overallColor = dominantExactRgb(allOpaque);

  const edgeDiffMax = Math.max(
    maxChannelDiff(topColor, bottomColor),
    maxChannelDiff(topColor, leftColor),
    maxChannelDiff(topColor, rightColor),
    maxChannelDiff(leftColor, rightColor),
    maxChannelDiff(bottomColor, leftColor),
    maxChannelDiff(bottomColor, rightColor)
  );

  // Case 1: Flat uniform backdrop (all 4 edges agree within 4 RGB units) -> Exact single solid color
  if (edgeDiffMax <= 4) {
    const solid = rgbString(overallColor);
    return {
      background: solid,
      solidColor: solid,
      isTransparent: false,
      isDark: computeRelativeLuminance(overallColor) < 0.34,
    };
  }

  // Case 2: Studio backdrop with lighting gradient, directional shadow, or cyclorama floor sweep
  // Build an exact 2D Coons-patch edge-extended backdrop so ALL 4 edges blend seamlessly with zero visible seam
  if (
    topPixels.length >= 4 &&
    bottomPixels.length >= 4 &&
    leftPixels.length >= 4 &&
    rightPixels.length >= 4
  ) {
    const backdropUrl = buildCoonsEdgeBackdropUrl(
      topPixels,
      bottomPixels,
      leftPixels,
      rightPixels,
      w,
      h
    );
    if (backdropUrl) {
      return {
        background: `url("${backdropUrl}") center / 100% 100% no-repeat ${rgbString(topColor)}`,
        solidColor: rgbString(topColor),
        isTransparent: false,
        isDark: computeRelativeLuminance(topColor) < 0.34,
      };
    }
  }

  // Fallback: Exact dominant perimeter color
  const solid = rgbString(overallColor);
  return {
    background: solid,
    solidColor: solid,
    isTransparent: false,
    isDark: computeRelativeLuminance(overallColor) < 0.34,
  };
}

/**
 * Samples the exact background color of a loaded HTMLImageElement directly from its outer edge pixels.
 * Caches results by URL so every product image is analyzed once and applied seamlessly everywhere.
 */
export function sampleImageElementBackground(
  img: HTMLImageElement,
  srcKey?: string,
  onAsyncRetry?: (match: ImageBackgroundMatch) => void
): ImageBackgroundMatch | null {
  const key = srcKey || img.currentSrc || img.src;
  if (!key) return null;

  const cached = SAMPLE_CACHE.get(key);
  if (cached) return cached;

  if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
    return null;
  }

  try {
    const match = analyzeImagePixels(img);
    if (match) {
      setCacheEntry(key, match);
      return match;
    }
  } catch {
    if (typeof Image !== 'undefined' && !PENDING_CORS_RETRY.has(key) && /^https?:\/\//i.test(key)) {
      PENDING_CORS_RETRY.add(key);
      const probe = new Image();
      probe.crossOrigin = 'anonymous';
      probe.decoding = 'async';
      probe.onload = () => {
        PENDING_CORS_RETRY.delete(key);
        try {
          const match = analyzeImagePixels(probe);
          if (match) {
            setCacheEntry(key, match);
            onAsyncRetry?.(match);
          }
        } catch {
          // Remote server disallows CORS pixel reads; fail gracefully without error
        }
      };
      probe.onerror = () => {
        PENDING_CORS_RETRY.delete(key);
      };
      probe.src = key;
    }
  }

  return null;
}

export function buildStageStyle(
  match: ImageBackgroundMatch | null,
  transparentFallback = '#FFFFFF'
): CSSProperties {
  if (!match) return { backgroundColor: transparentFallback };
  if (match.isTransparent) return { backgroundColor: transparentFallback };
  return { background: match.background };
}

export function useProductImageBackground(src?: string | null, transparentFallback = '#FFFFFF') {
  const [match, setMatch] = useState<ImageBackgroundMatch | null>(() => getCachedImageBackground(src));

  useEffect(() => {
    setMatch(getCachedImageBackground(src));
  }, [src]);

  const handleSampled = useCallback((next: ImageBackgroundMatch) => {
    setMatch((prev) =>
      prev &&
      prev.background === next.background &&
      prev.solidColor === next.solidColor &&
      prev.isTransparent === next.isTransparent &&
      prev.isDark === next.isDark
        ? prev
        : next
    );
  }, []);

  const stageStyle = buildStageStyle(match, transparentFallback);

  return { match, handleSampled, stageStyle };
}
