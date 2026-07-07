import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useCreationSnapshots } from './useCreationSnapshots';
import { createSnapshot, deleteSnapshot, listSnapshots } from '../lib/api';
import type { CreationSnapshot, FractalParams } from '../lib/types';

const mockSnapshot: CreationSnapshot = {
  id: 'snapshot-1',
  family: 'clifford',
  name: '测试快照',
  params: { family: 'clifford' } as unknown as FractalParams,
  timeline: null,
  createdAt: '2024-01-01T00:00:00Z',
};

const mockSnapshots = [mockSnapshot];

vi.mock('../lib/api', () => ({
  listSnapshots: vi.fn(),
  createSnapshot: vi.fn(),
  deleteSnapshot: vi.fn(),
}));

describe('useCreationSnapshots', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listSnapshots).mockResolvedValue(mockSnapshots);
    vi.mocked(createSnapshot).mockResolvedValue(mockSnapshot);
    vi.mocked(deleteSnapshot).mockResolvedValue({ deleted: true });
  });

  it('loads snapshots on demand', async () => {
    const { result } = renderHook(() => useCreationSnapshots());
    await act(async () => {
      await result.current.loadSnapshots();
    });
    await waitFor(() => expect(result.current.snapshots).toHaveLength(1));
    expect(result.current.snapshots[0].name).toBe('测试快照');
    expect(result.current.loading).toBe(false);
  });

  it('saves a snapshot and prepends it to the list', async () => {
    const { result } = renderHook(() => useCreationSnapshots());
    await act(async () => {
      await result.current.loadSnapshots();
    });
    await act(async () => {
      const saved = await result.current.saveSnapshot(mockSnapshot.params, '新快照');
      expect(saved).toEqual(mockSnapshot);
    });
    expect(result.current.snapshots).toHaveLength(2);
    expect(result.current.snapshots[0].name).toBe('测试快照');
  });

  it('deletes a snapshot by id', async () => {
    const { result } = renderHook(() => useCreationSnapshots());
    await act(async () => {
      await result.current.loadSnapshots();
    });
    await act(async () => {
      const deleted = await result.current.deleteSnapshotById('snapshot-1');
      expect(deleted).toBe(true);
    });
    expect(result.current.snapshots).toHaveLength(0);
  });
});
