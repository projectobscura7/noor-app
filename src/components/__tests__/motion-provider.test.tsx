// @vitest-environment jsdom
import { useContext } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MotionConfigContext } from 'framer-motion';
import { MotionProvider } from '@/components/motion-provider';

function Probe() {
  const config = useContext(MotionConfigContext);
  return <span data-testid="reduced-motion">{String(config.reducedMotion)}</span>;
}

describe('MotionProvider', () => {
  it('renders children and configures framer-motion to follow the user preference', () => {
    render(
      <MotionProvider>
        <Probe />
        <p>content</p>
      </MotionProvider>
    );

    expect(screen.getByTestId('reduced-motion').textContent).toBe('user');
    expect(screen.getByText('content')).toBeDefined();
  });
});
