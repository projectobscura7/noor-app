/**
 * Renders a shareable ayah card (Arabic text, translation and reference) to a
 * PNG entirely in the browser using Canvas 2D. No external service or library
 * is involved, so the image can be copied/downloaded offline.
 */

export interface AyahCardInput {
  arabic: string;
  translation?: string;
  /** Localized reference line, e.g. "Al-Fatihah · Ayah 1". */
  reference: string;
  surahArabicName?: string;
  brand?: string;
}

export interface RenderedAyahCard {
  blob: Blob;
  width: number;
  height: number;
}

export function containsRtl(text: string): boolean {
  return /[֐-׿؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/.test(
    text
  );
}

/**
 * Greedy word wrap using an injected width measurer (keeps the layout logic
 * testable without a real canvas). Truncates with an ellipsis after `maxLines`.
 */
export function wrapTextLines(
  text: string,
  maxWidth: number,
  measure: (line: string) => number,
  maxLines: number = Number.POSITIVE_INFINITY
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || measure(candidate) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length <= maxLines) return lines;

  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 1 && measure(`${last}…`) > maxWidth) {
    const space = last.lastIndexOf(' ');
    last = space > 0 ? last.slice(0, space) : last.slice(0, -1);
  }
  kept[maxLines - 1] = `${last.replace(/\s+$/, '')}…`;
  return kept;
}

const CARD_WIDTH = 1080;
const PADDING = 72;
const CONTENT_WIDTH = CARD_WIDTH - PADDING * 2;
const HEADER_HEIGHT = 44;
const FOOTER_HEIGHT = 44;
const ARABIC_SIZE = 50;
const ARABIC_LINE_HEIGHT = ARABIC_SIZE * 1.85;
const TRANSLATION_SIZE = 30;
const TRANSLATION_LINE_HEIGHT = TRANSLATION_SIZE * 1.65;
const MAX_ARABIC_LINES = 16;
const MAX_TRANSLATION_LINES = 14;
const MIN_HEIGHT = 680;

function getCssFontFamily(variable: string, fallback: string): string {
  try {
    const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
    return value ? `${value}, ${fallback}` : fallback;
  } catch {
    return fallback;
  }
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderAyahCard(input: AyahCardInput): Promise<RenderedAyahCard> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering requires a browser');
  }
  try {
    await document.fonts?.ready;
  } catch {
    // Fall back to system fonts.
  }

  const arabicFont = getCssFontFamily('--font-amiri', "'Amiri', 'Traditional Arabic', serif");
  const sansFont = getCssFontFamily('--font-geist-sans', "system-ui, -apple-system, 'Segoe UI', sans-serif");

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Canvas 2D context unavailable');

  mctx.font = `600 ${ARABIC_SIZE}px ${arabicFont}`;
  const arabicLines = wrapTextLines(
    input.arabic,
    CONTENT_WIDTH,
    (line) => mctx.measureText(line).width,
    MAX_ARABIC_LINES
  );
  if (arabicLines.length === 0) throw new Error('No Arabic text to render');

  const translation = input.translation?.trim() ?? '';
  let translationLines: string[] = [];
  if (translation) {
    mctx.font = `400 ${TRANSLATION_SIZE}px ${sansFont}`;
    translationLines = wrapTextLines(
      translation,
      CONTENT_WIDTH,
      (line) => mctx.measureText(line).width,
      MAX_TRANSLATION_LINES
    );
  }

  const arabicHeight = arabicLines.length * ARABIC_LINE_HEIGHT;
  const translationBlockHeight =
    translationLines.length > 0 ? 76 + 20 + translationLines.length * TRANSLATION_LINE_HEIGHT : 32;
  const contentHeight =
    HEADER_HEIGHT + 40 + arabicHeight + translationBlockHeight + 52 + FOOTER_HEIGHT;
  const width = CARD_WIDTH;
  const height = Math.max(MIN_HEIGHT, Math.ceil(PADDING * 2 + contentHeight));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Background gradient + soft glows.
  const background = ctx.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, '#0b1f2e');
  background.addColorStop(0.55, '#0e2f33');
  background.addColorStop(1, '#123f36');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const glowTop = ctx.createRadialGradient(width * 0.86, height * 0.1, 0, width * 0.86, height * 0.1, width * 0.7);
  glowTop.addColorStop(0, 'rgba(52, 211, 153, 0.22)');
  glowTop.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, width, height);

  const glowBottom = ctx.createRadialGradient(width * 0.1, height * 0.92, 0, width * 0.1, height * 0.92, width * 0.65);
  glowBottom.addColorStop(0, 'rgba(34, 211, 238, 0.12)');
  glowBottom.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 0, width, height);

  // Decorative arcs.
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (const radius of [220, 320, 420]) {
    ctx.beginPath();
    ctx.arc(width, 0, radius, 0, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, height, radius, Math.PI, Math.PI * 1.5);
    ctx.stroke();
  }

  // Inner frame.
  roundedRectPath(ctx, 36, 36, width - 72, height - 72, 32);
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header: brand + Arabic surah name.
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `600 22px ${sansFont}`;
  ctx.textAlign = 'left';
  ctx.direction = 'ltr';
  ctx.fillText((input.brand || 'Noor').toUpperCase(), PADDING, PADDING);
  if (input.surahArabicName) {
    ctx.font = `600 30px ${arabicFont}`;
    ctx.textAlign = 'right';
    ctx.direction = 'rtl';
    ctx.fillStyle = 'rgba(167, 243, 208, 0.88)';
    ctx.fillText(input.surahArabicName, width - PADDING, PADDING - 4);
  }

  // Arabic ayah lines, centered.
  let y = PADDING + HEADER_HEIGHT + 40;
  ctx.font = `600 ${ARABIC_SIZE}px ${arabicFont}`;
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  for (const line of arabicLines) {
    ctx.fillText(line, width / 2, y + (ARABIC_LINE_HEIGHT - ARABIC_SIZE) / 2);
    y += ARABIC_LINE_HEIGHT;
  }

  // Translation with a small diamond divider.
  if (translationLines.length > 0) {
    const dividerY = y + 28;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 180, dividerY);
    ctx.lineTo(width / 2 - 18, dividerY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(width / 2 + 18, dividerY);
    ctx.lineTo(width / 2 + 180, dividerY);
    ctx.stroke();
    ctx.save();
    ctx.translate(width / 2, dividerY);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.9)';
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();

    y = dividerY + 48;
    ctx.font = `400 ${TRANSLATION_SIZE}px ${sansFont}`;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
    ctx.textAlign = 'center';
    ctx.direction = containsRtl(translation) ? 'rtl' : 'ltr';
    for (const line of translationLines) {
      ctx.fillText(line, width / 2, y + (TRANSLATION_LINE_HEIGHT - TRANSLATION_SIZE) / 2);
      y += TRANSLATION_LINE_HEIGHT;
    }
  }

  // Footer reference.
  ctx.direction = 'ltr';
  ctx.font = `500 26px ${sansFont}`;
  ctx.fillStyle = 'rgba(167, 243, 208, 0.9)';
  ctx.textAlign = 'center';
  ctx.fillText(input.reference, width / 2, height - PADDING - FOOTER_HEIGHT + 8);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('Failed to encode the verse image'));
    }, 'image/png');
  });

  return { blob, width, height };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Copy a PNG blob to the clipboard when the browser supports it. */
export async function copyImageBlob(blob: Blob): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}
