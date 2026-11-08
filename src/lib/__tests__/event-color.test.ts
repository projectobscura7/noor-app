import { describe, expect, it } from 'vitest';
import { getEventColorProps } from '@/lib/event-color';

describe('getEventColorProps', () => {
  it('keeps Tailwind classes from the static seed', () => {
    expect(getEventColorProps('bg-emerald-500')).toEqual({ className: 'bg-emerald-500' });
  });

  it('renders admin hex colors as an inline background', () => {
    expect(getEventColorProps('#10B981')).toEqual({
      className: '',
      style: { backgroundColor: '#10B981' },
    });
  });

  it('tolerates empty or whitespace values', () => {
    expect(getEventColorProps('')).toEqual({ className: '' });
    expect(getEventColorProps(' bg-amber-500 ')).toEqual({ className: 'bg-amber-500' });
  });
});
