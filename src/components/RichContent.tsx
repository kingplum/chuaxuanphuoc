import { useMemo } from 'react';
import {
  plainTextToHtml,
  sanitizeClientHtml,
  type RichTextMode,
} from '../lib/richText.ts';

interface RichContentProps {
  content: string;
  mode?: RichTextMode;
  dropCap?: boolean;
  className?: string;
}

/**
 * Safely renders formatted rich HTML (and seamlessly converts legacy plain-text
 * paragraphs) after sanitizing with DOMPurify and strict URL/style allowlists.
 */
export function RichContent({
  content,
  mode = 'full',
  dropCap = false,
  className = '',
}: RichContentProps) {
  const safeHtml = useMemo(
    () => sanitizeClientHtml(plainTextToHtml(content), mode),
    [content, mode],
  );

  if (!safeHtml) return null;

  return (
    <div
      className={`rich-content ${
        mode === 'compact' ? 'rich-content--compact' : 'rich-content--full'
      } ${dropCap ? 'rich-content--dropcap' : ''} ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}
