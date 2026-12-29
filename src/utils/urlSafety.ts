const SAFE_RASTER_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_PDF_DATA_URL_RE = /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/i;
const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const INVISIBLE_URL_CHARS_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const DANGEROUS_SCHEME_RE = /^(javascript|data|vbscript|file|blob):/i;

export type SocialPlatform = 'instagram' | 'facebook' | 'tiktok';

export function stripInvisibleUrlChars(raw: string | null | undefined): string {
  return String(raw ?? '').replace(INVISIBLE_URL_CHARS_RE, '').trim();
}

export function normalizeSocialUrl(
  raw: string | null | undefined,
  platform?: SocialPlatform
): { url: string; error?: string } {
  const cleaned = stripInvisibleUrlChars(raw);
  if (!cleaned) return { url: '' };
  if (DANGEROUS_SCHEME_RE.test(cleaned)) {
    return { url: '', error: 'Unsupported or unsafe link protocol.' };
  }

  let candidate = cleaned;
  if (candidate.startsWith('@') && platform) {
    const handle = candidate.slice(1).trim().replace(/^\/+/, '');
    if (!handle || /\s/.test(handle)) {
      return { url: '', error: `Invalid ${platform} handle.` };
    }
    candidate =
      platform === 'tiktok'
        ? `https://tiktok.com/@${handle}`
        : `https://${platform}.com/${handle}`;
  } else if (!/^https?:\/\//i.test(candidate)) {
    if (candidate.startsWith('//')) {
      candidate = `https:${candidate}`;
    } else if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|\?|#|$)/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else if (platform && !/[\s:/]/.test(candidate)) {
      candidate =
        platform === 'tiktok'
          ? `https://tiktok.com/@${candidate}`
          : `https://${platform}.com/${candidate}`;
    } else {
      return {
        url: '',
        error: 'Please enter a valid link (e.g. https://instagram.com/yourpage) or @username.',
      };
    }
  }

  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !parsed.hostname.includes('.')) {
      return { url: '', error: 'Social links must be valid http:// or https:// web addresses.' };
    }
    return { url: candidate };
  } catch {
    return { url: '', error: 'Please enter a valid web link (e.g. https://facebook.com/yourpage).' };
  }
}

export function safeExternalHref(raw: string | null | undefined): string | null {
  const val = stripInvisibleUrlChars(raw);
  if (!val || DANGEROUS_SCHEME_RE.test(val)) return null;
  const candidate = /^https?:\/\//i.test(val)
    ? val
    : /^[a-z0-9.-]+\.[a-z]{2,}(\/|\?|#|$)/i.test(val)
    ? `https://${val}`
    : '';
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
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
  const needsPrefix = /^[\s]*[=+\-@]|^[\t\r]/.test(text);
  return needsPrefix ? `'${text}` : text;
}
