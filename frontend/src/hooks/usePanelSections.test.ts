import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePanelSections } from './usePanelSections';

describe('usePanelSections', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns default sections when localStorage is empty', () => {
    const defaults = { family: true, shape: true, view: true, color: true, gene: false };
    const { result } = renderHook(() => usePanelSections('test', defaults));
    expect(result.current.sections).toEqual(defaults);
  });

  it('toggles a section', () => {
    const defaults = { family: true, shape: true };
    const { result } = renderHook(() => usePanelSections('test', defaults));
    act(() => result.current.toggleSection('family'));
    expect(result.current.sections.family).toBe(false);
  });

  it('persists state to localStorage', () => {
    const defaults = { family: true, shape: true };
    const { result } = renderHook(() => usePanelSections('test', defaults));
    act(() => result.current.toggleSection('family'));
    const stored = JSON.parse(localStorage.getItem('test') ?? '{}');
    expect(stored.family).toBe(false);
  });

  it('recovers invalid localStorage as defaults', () => {
    localStorage.setItem('test', 'not-json');
    const defaults = { family: true, shape: true };
    const { result } = renderHook(() => usePanelSections('test', defaults));
    expect(result.current.sections).toEqual(defaults);
  });
});
