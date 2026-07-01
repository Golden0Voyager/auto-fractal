import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TimelineScrubber } from './TimelineScrubber';

describe('TimelineScrubber', () => {
  it('seeks to clicked position', () => {
    const onSeek = vi.fn();
    render(
      <TimelineScrubber
        duration={10}
        currentTime={0}
        keyframes={[{ time: 5, params: {} as any, easing: 'linear' }]}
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
