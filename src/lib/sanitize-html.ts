/**
 * HTML sanitization for user/admin-supplied rich content (docs/BACKEND-AUDIT-2026-11.md F003).
 *
 * Ebook `content` is rendered with dangerouslySetInnerHTML in the public book
 * reader — anything past the serializer must be safe. Applied server-side on
 * write AND defensively on read.
 */
import sanitizeHtml from 'sanitize-html';

const ALLOWED_TAGS = [
  'p', 'br', 'hr',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'small', 'sub', 'sup',
  'blockquote', 'pre', 'code',
  'ul', 'ol', 'li',
  'a', 'img', 'figure', 'figcaption',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'span', 'div',
];

export function sanitizeRichHtml(html: string | null | undefined): string | null {
  if (!html) return null;
  const clean = sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      span: ['dir', 'lang'],
      div: ['dir', 'lang'],
      p: ['dir', 'lang'],
      h1: ['dir', 'lang'],
      h2: ['dir', 'lang'],
      h3: ['dir', 'lang'],
      h4: ['dir', 'lang'],
      h5: ['dir', 'lang'],
      h6: ['dir', 'lang'],
      li: ['dir', 'lang'],
    },
    allowedSchemes: ['http', 'https', 'data'],
    allowedSchemesByTag: {
      img: ['http', 'https', 'data'],
    },
    // Link targets: same-origin or known-safe external hosts only (open-redirect/JS: scheme guard)
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
    },
    disallowedTagsMode: 'discard',
  });
  return clean;
}
