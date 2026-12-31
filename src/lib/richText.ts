import DOMPurify from 'dompurify';

export type RichTextMode = 'compact' | 'full';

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

const HTML_TAG_REGEX =
  /<\/?(?:p|br|div|h[1-6]|ul|ol|li|blockquote|strong|b|em|i|u|s|a|img|hr|span)\b[^>]*>/i;

export function hasHtmlTags(value: string): boolean {
  return HTML_TAG_REGEX.test(value || '');
}

export function isSafeRichLinkUrl(raw: string): boolean {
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

export function isSafeRichImageUrl(raw: string): boolean {
  const value = (raw || '').trim();
  if (!value) return false;
  if (value.startsWith('/uploads/') || value.startsWith('/src/assets/')) {
    return !value.includes('..');
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Converts legacy plain text (with \n / \n\n) into clean <p> HTML
 * while leaving already-formatted HTML content untouched.
 */
export function plainTextToHtml(raw: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (hasHtmlTags(value)) return value;

  return value
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\r?\n/g, '<br />')}</p>`)
    .join('');
}

/**
 * Sanitizes rich HTML on the client using DOMPurify with a strict
 * tag, attribute, URL-scheme, and text-align-only style allowlist.
 */
export function sanitizeClientHtml(
  raw: string,
  mode: RichTextMode = 'full',
): string {
  const value = (raw || '').trim();
  if (!value) return '';

  const allowedTags = mode === 'compact' ? COMPACT_TAGS : FULL_TAGS;
  const allowedAttrs =
    mode === 'compact'
      ? ['href', 'target', 'rel', 'style']
      : ['href', 'target', 'rel', 'src', 'alt', 'title', 'style'];

  const fragment = DOMPurify.sanitize(value, {
    ALLOWED_TAGS: allowedTags,
    ALLOWED_ATTR: allowedAttrs,
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });

  const container = document.createElement('div');
  if (fragment) {
    container.appendChild(fragment);
  }

  container.querySelectorAll('a').forEach((anchor) => {
    const href = (anchor.getAttribute('href') || '').trim();
    if (!isSafeRichLinkUrl(href)) {
      const span = document.createElement('span');
      span.textContent = anchor.textContent || '';
      anchor.replaceWith(span);
      return;
    }
    anchor.setAttribute('href', href);
    if (/^https?:\/\//i.test(href)) {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    } else {
      anchor.removeAttribute('target');
      anchor.removeAttribute('rel');
    }
  });

  container.querySelectorAll('img').forEach((img) => {
    const src = (img.getAttribute('src') || '').trim();
    if (mode !== 'full' || !isSafeRichImageUrl(src)) {
      img.remove();
      return;
    }
    img.setAttribute('src', src);
    img.setAttribute('loading', 'lazy');
  });

  container.querySelectorAll('[style]').forEach((el) => {
    const align = (el as HTMLElement).style?.textAlign?.trim().toLowerCase() || '';
    if (align && /^(left|center|right|justify)$/.test(align)) {
      el.setAttribute('style', `text-align: ${align}`);
    } else {
      el.removeAttribute('style');
    }
  });

  return container.innerHTML.trim();
}

/**
 * Strips HTML markup to clean plain text for SEO metadata, card previews,
 * Web Share descriptions, and non-empty form validation.
 */
export function stripHtmlToText(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  if (!hasHtmlTags(raw)) {
    return raw.replace(/\s+/g, ' ').trim();
  }
  const spaced = raw.replace(
    /<(?:br\s*\/?|\/(?:p|div|li|h[1-6]|blockquote))>/gi,
    ' ',
  );
  const stripped = DOMPurify.sanitize(spaced, {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
  });
  const doc = new DOMParser().parseFromString(stripped, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}
