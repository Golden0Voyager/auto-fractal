import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from './App';

describe('App', () => {
  it('renders project title', () => {
    render(<App />);
    expect(screen.getByText('Tracing & Alienation')).toBeInTheDocument();
  });

  it('renders sensory controls', () => {
    render(<App />);
    expect(screen.getByText('生命张力')).toBeInTheDocument();
    expect(screen.getByText('混沌侵蚀')).toBeInTheDocument();
    expect(screen.getByText('伽马校正')).toBeInTheDocument();
  });

  it('renders equation controls', () => {
    render(<App />);
    expect(screen.getByText('方程参数')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '随机生成' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '撤销' })).toBeInTheDocument();
  });

  it('renders export controls', () => {
    render(<App />);
    expect(screen.getByText('输出控制')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '导出 TIFF' })).toBeInTheDocument();
    expect(screen.getByLabelText('导出格式')).toBeInTheDocument();
  });

  it('renders candidate section', () => {
    render(<App />);
    expect(screen.getByText('候选方案')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '收藏当前' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '同步到服务器' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '从服务器加载' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('预设名称')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '保存为预设' })).toBeInTheDocument();
  });

  it('renders color controls', () => {
    render(<App />);
    expect(screen.getByText('色彩参数')).toBeInTheDocument();
    expect(screen.getByLabelText('调色板')).toBeInTheDocument();
    expect(screen.getByLabelText('混合模式')).toBeInTheDocument();
    expect(screen.getByLabelText('背景色')).toBeInTheDocument();
    expect(screen.getByLabelText('粒子色')).toBeInTheDocument();
  });

  it('renders fullscreen enter button', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: '沉浸模式' })).toBeInTheDocument();
  });
});
