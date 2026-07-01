import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AnimationToolbar } from './AnimationToolbar';

describe('AnimationToolbar', () => {
  it('toggles play/pause', () => {
    const onPlay = vi.fn();
    const onPause = vi.fn();
    render(<AnimationToolbar isPlaying={false} canPlayback onPlay={onPlay} onPause={onPause} currentTime={0} duration={10} fps={30} onStop={vi.fn()} onAddKeyframe={vi.fn()} onUpdateDuration={vi.fn()} onUpdateFps={vi.fn()} />);
    fireEvent.click(screen.getByText('播放'));
    expect(onPlay).toHaveBeenCalled();
  });
});
