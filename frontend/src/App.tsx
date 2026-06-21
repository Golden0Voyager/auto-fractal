import { useState } from 'react';
import { CenterPanel } from './components/panels/CenterPanel';
import { LeftPanel } from './components/panels/LeftPanel';
import { RightPanel } from './components/panels/RightPanel';
import { WebGLCanvas } from './components/preview/WebGLCanvas';
import { DEFAULT_PARAMS } from './lib/paramBridge';
import type { CliffordParams } from './lib/types';
import './App.css';

function App() {
  const [params, setParams] = useState<CliffordParams>(DEFAULT_PARAMS);
  const [isFullscreen, setIsFullscreen] = useState(false);

  if (isFullscreen) {
    return (
      <div className="fullscreen-mode">
        <WebGLCanvas params={params} />
        <button
          type="button"
          className="fullscreen-toggle"
          onClick={() => setIsFullscreen(false)}
        >
          退出全屏
        </button>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>Tracing &amp; Alienation</h1>
        <p>Cross-Media Fractal Generative Art Project</p>
      </header>

      <main className="app-main">
        <LeftPanel params={params} onChange={setParams} />
        <CenterPanel params={params} />
        <RightPanel params={params} onChange={setParams} />
      </main>

      <button
        type="button"
        className="fullscreen-enter"
        onClick={() => setIsFullscreen(true)}
      >
        沉浸模式
      </button>
    </div>
  );
}

export default App;
