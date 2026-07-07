import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useVisualAnchors } from './useVisualAnchors';

const mockAnchors = [
  { id: 'clifford_classic', family: 'clifford', name: 'Clifford 经典', params: { family: 'clifford' } },
];

vi.mock('../lib/api', () => ({
  listVisualAnchors: vi.fn(() => Promise.resolve(mockAnchors)),
  getVisualAnchor: vi.fn((id: string) => Promise.resolve(mockAnchors.find((a) => a.id === id))),
}));

describe('useVisualAnchors', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads anchors on mount', async () => {
    const { result } = renderHook(() => useVisualAnchors());
    await waitFor(() => expect(result.current.visualAnchors).toHaveLength(1));
    expect(result.current.visualAnchors[0].name).toBe('Clifford 经典');
  });
});
