import sanitizeHtml from 'sanitize-html';

export type RichHtmlMode = 'compact' | 'full';

/**
 * Validates that a URL is strictly safe for image/media rendering
 * (blocks javascript:, data:, vbscript:, path traversal, etc.).
 */
export function isSafeMediaUrl(raw: string): boolean {
  const value = (raw || '').trim();
  if (!value) return true;
  if (value.startsWith('/src/assets/') || value.startsWith('/uploads/')) {
    return !value.includes('..');
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const COMPACT_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'a',
  'ul',
  'ol',
  'li',
  'span',
];

const FULL_TAGS = [
  ...COMPACT_TAGS,
  'h2',
  'h3',
  'h4',
  'blockquote',
  'hr',
  'img',
];

export function isSafeLinkUrl(raw: string): boolean {
  const value = (raw || '').trim();
  if (!value) return false;
  if (value.startsWith('#')) return true;
  if (value.startsWith('/') && !value.startsWith('//')) {
    return !value.includes('..');
  }
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    );
  } catch {
    return false;
  }
}

export function sanitizeRichHtml(raw: string, mode: RichHtmlMode = 'full'): string {
  const input = typeof raw === 'string' ? raw.trim() : '';
  if (!input) return '';

  const allowedTags = mode === 'compact' ? COMPACT_TAGS : FULL_TAGS;

  const cleaned = sanitizeHtml(input, {
    allowedTags,
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      ...(mode === 'full' ? { img: ['src', 'alt', 'title'] } : {}),
      p: ['style'],
      h2: ['style'],
      h3: ['style'],
      h4: ['style'],
      blockquote: ['style'],
    },
    allowedStyles: {
      '*': {
        'text-align': [/^(?:left|center|right|justify)$/i],
      },
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: {
      img: ['http', 'https'],
    },
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const href = (attribs.href || '').trim();
        if (!isSafeLinkUrl(href)) {
          return { tagName: 'span', attribs: {} };
        }
        const isExternal = /^https?:\/\//i.test(href);
        return {
          tagName,
          attribs: {
            href,
            ...(isExternal
              ? { target: '_blank', rel: 'noopener noreferrer' }
              : {}),
          },
        };
      },
      img: (tagName, attribs) => {
        const src = (attribs.src || '').trim();
        if (!src || !isSafeMediaUrl(src)) {
          return { tagName, attribs: {} };
        }
        const nextAttribs: Record<string, string> = { src };
        if (attribs.alt) nextAttribs.alt = attribs.alt.slice(0, 255);
        if (attribs.title) nextAttribs.title = attribs.title.slice(0, 255);
        return { tagName, attribs: nextAttribs };
      },
    },
    exclusiveFilter: (frame) => {
      if (frame.tag === 'img' && !frame.attribs.src) return true;
      return false;
    },
  });

  return cleaned.trim();
}

export function stripHtmlToPlainText(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const withSpaces = raw.replace(
    /<(?:br\s*\/?|\/(?:p|div|li|h[1-6]|blockquote))>/gi,
    ' ',
  );
  const stripped = sanitizeHtml(withSpaces, {
    allowedTags: [],
    allowedAttributes: {},
  });
  return stripped
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
