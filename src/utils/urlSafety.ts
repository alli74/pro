const SAFE_RASTER_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_PDF_DATA_URL_RE = /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/i;
const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function safeExternalHref(raw: string | null | undefined): string | null {
  const val = String(raw || '').trim();
  if (!val) return null;
  if (/^https?:\/\//i.test(val)) {
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function safeImageSrc(raw: string | null | undefined, fallback = ''): string {
  const val = String(raw || '').trim();
  if (!val) return fallback;
  if (val.startsWith('/') && !val.startsWith('//')) {
    return val;
  }
  if (/^https?:\/\//i.test(val)) {
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return val;
      }
    } catch {
      return fallback;
    }
  }
  if (SAFE_RASTER_DATA_IMAGE_RE.test(val)) {
    return val;
  }
  return fallback;
}

export function safeProofSrc(raw: string | null | undefined, fallback = ''): string {
  const img = safeImageSrc(raw, '');
  if (img) return img;
  const val = String(raw || '').trim();
  if (SAFE_PDF_DATA_URL_RE.test(val)) {
    return val;
  }
  return fallback;
}

export function safeHexColor(raw: string | null | undefined, fallback = '#EC4858'): string {
  const val = String(raw || '').trim();
  return SAFE_HEX_COLOR_RE.test(val) ? val : fallback;
}

export function safeDecodeUriSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function sanitizeCsvCell(raw: string): string {
  const text = String(raw ?? '');
  const trimmed = text.trim();
  // Preserve plain dash empty marker and ordinary negative numbers while blocking spreadsheet formulas
  if (trimmed === '-' || /^-?\d+(?:[.,]\d+)*$/.test(trimmed)) {
    return text;
  }
  const needsPrefix = /^[=+\-@\t\r]/.test(text);
  return needsPrefix ? `'${text}` : text;
}
