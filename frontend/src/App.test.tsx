import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import App from './App';
import { ThemeProvider } from './context/ThemeProvider';

vi.mock('./hooks/useVisualAnchors', () => ({
  useVisualAnchors: () => ({
    visualAnchors: [],
    loading: false,
    error: null,
  }),
}));

vi.mock('./hooks/useCreationSnapshots', () => ({
  useCreationSnapshots: () => ({
    snapshots: [],
    loading: false,
    error: null,
    saveSnapshot: vi.fn(),
    loadSnapshots: vi.fn(),
    deleteSnapshotById: vi.fn(),
    clearError: vi.fn(),
  }),
}));

function renderApp() {
  return render(
    <ThemeProvider>
      <App />
    </ThemeProvider>
  );
}

describe('App', () => {
  it('renders project title', () => {
    renderApp();
    expect(screen.getByText(/Tracing \/ Alienation/)).toBeInTheDocument();
  });

  it('renders parameter controls', () => {
    renderApp();
    expect(screen.getByText('粒子密度')).toBeInTheDocument();
    expect(screen.getByText('混沌微扰')).toBeInTheDocument();
    expect(screen.getByText('伽马值')).toBeInTheDocument();
  });

  it('renders shape and family controls', () => {
    renderApp();
    expect(screen.getByText('形态参数')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '随机生成' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '撤销' })).toBeInTheDocument();
  });

  it('renders export controls', () => {
    renderApp();
    expect(screen.getByText('输出控制')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '导出 TIFF' })).toBeInTheDocument();
    expect(screen.getByLabelText('导出格式')).toBeInTheDocument();
  });

  it('renders candidate section', () => {
    renderApp();
    expect(screen.getByText('候选方案')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '收藏当前' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '同步到服务器' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '从服务器加载' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('快照名称')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '保存快照' })).toBeInTheDocument();
  });

  it('renders color controls', () => {
    renderApp();
    expect(screen.getByText('色彩参数')).toBeInTheDocument();
    expect(screen.getByLabelText('调色板')).toBeInTheDocument();
    expect(screen.getByLabelText('混合模式')).toBeInTheDocument();
    expect(screen.getByLabelText('背景色')).toBeInTheDocument();
    expect(screen.getByLabelText('粒子色')).toBeInTheDocument();
  });

  it('renders fullscreen enter button', () => {
    renderApp();
    expect(screen.getByRole('button', { name: '沉浸模式' })).toBeInTheDocument();
  });
});
