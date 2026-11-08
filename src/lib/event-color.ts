import type { CSSProperties } from 'react';

export interface EventColorProps {
  className: string;
  style?: CSSProperties;
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/**
 * Islamic event colors come from two sources: the static seed stores Tailwind
 * classes (`bg-emerald-500`), while the admin form validates and stores hex
 * (`#10b981`). Render both without breaking either.
 */
export function getEventColorProps(color: string): EventColorProps {
  const value = (color || '').trim();
  if (HEX_COLOR.test(value)) {
    return { className: '', style: { backgroundColor: value } };
  }
  return { className: value };
}
