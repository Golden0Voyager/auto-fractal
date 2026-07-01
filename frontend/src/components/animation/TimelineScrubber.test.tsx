import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TimelineScrubber } from './TimelineScrubber';
import type { KeyframeParams } from '../../lib/types';

const dummyParams: KeyframeParams = {
  equations: { a: 0, b: 0, c: 0, d: 0 },
  render: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3 },
  color: { background: [0, 0, 0], foreground: [1, 1, 1] },
};

describe('TimelineScrubber', () => {
  it('seeks to clicked position', () => {
    const onSeek = vi.fn();
    render(
      <TimelineScrubber
        duration={10}
        currentTime={0}
        keyframes={[{ time: 5, params: dummyParams, easing: 'linear' }]}
        onSeek={onSeek}
      />
    );
    const track = screen.getByRole('slider');
    const rect = { left: 0, width: 100 } as DOMRect;
    track.getBoundingClientRect = () => rect;
    fireEvent.click(track, { clientX: 30 });
    expect(onSeek).toHaveBeenCalledWith(3);
  });
});
