import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimationPanel } from './components/panels/AnimationPanel';
import { CenterPanel } from './components/panels/CenterPanel';
import { LeftPanel } from './components/panels/LeftPanel';
import { RightPanel } from './components/panels/RightPanel';
import { WebGLCanvas } from './components/preview/WebGLCanvas';
import { useAnimationExport } from './hooks/useAnimationExport';
import { useAnimationPlayback } from './hooks/useAnimationPlayback';
import { useTimeline, extractKeyframeParams } from './hooks/useTimeline';
import { saveAnimationPreset } from './lib/api';
import { DEFAULT_PARAMS, setParamValue } from './lib/paramBridge';
import type { BackendAnimationRequest, CliffordParams } from './lib/types';
import { isLSystemParams } from './lib/types';
import { useTheme } from './hooks/useTheme';
import { useLSystemPreview } from './hooks/useLSystemPreview';
import './App.css';

function App() {
  const [params, setParams] = useState<CliffordParams>(DEFAULT_PARAMS);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [animationMode, setAnimationMode] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const isInteractingRef = useRef(false);
  const interactionTimerRef = useRef<ReturnType<typeof window.setTimeout> | null>(null);
  const isScrubbingRef = useRef(false);
  const [interactionTick, setInteractionTick] = useState(0);

  const markInteracting = useCallback(() => {
    isInteractingRef.current = true;
    setInteractionTick((t) => t + 1);
    if (interactionTimerRef.current) {
      window.clearTimeout(interactionTimerRef.current);
    }
    interactionTimerRef.current = window.setTimeout(() => {
      isInteractingRef.current = false;
      setInteractionTick((t) => t + 1);
    }, 300);
  }, []);

  useEffect(() => {
    return () => {
      if (interactionTimerRef.current) {
        window.clearTimeout(interactionTimerRef.current);
      }
    };
  }, []);

  const {
    timeline,
    addKeyframe,
    deleteKeyframe,
    updateKeyframe,
    updateDuration,
    updateFps,
    setTimelineData,
    selectedKeyframeIndex,
    selectKeyframe,
    updateKeyframeTime,
    duplicateKeyframe,
  } = useTimeline();
  const { isPlaying, currentTime, play, pause, stop, seek } = useAnimationPlayback({
    timeline,
    baseParams: params,
    onParamsChange: setParams,
    isScrubbingRef,
  });
  const { job: animationJob, submitAnimation, downloadUrl, framesUrl } = useAnimationExport();

  const lSystemParams = isLSystemParams(params) ? params : null;
  const { segments: lSystemSegments, recalculate: recalculateLSystem } = useLSystemPreview({
    params: lSystemParams,
    isInteractingRef,
    interactionTick,
  });

  const updateParam = (path: string, value: unknown) => {
    setParams((prev) => setParamValue(prev, path, value));
  };

  const handleLeftPanelChange = useCallback((newParams: CliffordParams) => {
    setParams(newParams);
    if (animationMode && selectedKeyframeIndex !== null) {
      updateKeyframe(selectedKeyframeIndex, {
        params: extractKeyframeParams(newParams),
      });
    }
  }, [animationMode, selectedKeyframeIndex, updateKeyframe]);

  const handleSelectKeyframe = useCallback((index: number | null) => {
    selectKeyframe(index);
    if (index !== null) {
      const kf = timeline.keyframes[index];
      if (kf) {
        seek(kf.time);
      }
    }
  }, [selectKeyframe, timeline.keyframes, seek]);

  const handleSeek = useCallback((time: number) => {
    seek(time);
    if (selectedKeyframeIndex !== null) {
      const kf = timeline.keyframes[selectedKeyframeIndex];
      if (kf && Math.abs(kf.time - time) > 0.001) {
        selectKeyframe(null);
      }
    }
  }, [seek, selectedKeyframeIndex, timeline.keyframes, selectKeyframe]);

  const handleExportAnimation = (request: BackendAnimationRequest) => {
    submitAnimation(request);
  };

  const handleSaveAnimationPreset = async (name: string) => {
    try {
      await saveAnimationPreset(params, timeline, name);
    } catch (err) {
      console.error('保存动画预设失败:', err instanceof Error ? err.message : err);
    }
  };

  if (isFullscreen) {
    return (
      <div className="fullscreen-mode">
        <WebGLCanvas params={params} isInteractingRef={isInteractingRef} lSystemSegments={lSystemSegments} />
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
        <div className="brand-group">
          <h1>溯源与异化 ｜ Tracing / Alienation</h1>
          <p>Generative Art & Mathematical Exploration</p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
          >
            {theme === 'dark' ? '浅色' : '深色'}
          </button>
          <button
            type="button"
            className="mode-toggle-btn"
            onClick={() => setAnimationMode((prev) => !prev)}
          >
            {animationMode ? '探索模式' : '动画模式'}
          </button>
        </div>
      </header>

      <main className="app-main">
        <LeftPanel params={params} onChange={handleLeftPanelChange} onInteractionStart={markInteracting} onRecalculateLSystem={recalculateLSystem} />
        <CenterPanel params={params} isInteractingRef={isInteractingRef} lSystemSegments={lSystemSegments} />
        {animationMode ? (
          <AnimationPanel
            params={params}
            timeline={timeline}
            currentTime={currentTime}
            isPlaying={isPlaying}
            selectedKeyframeIndex={selectedKeyframeIndex}
            isScrubbingRef={isScrubbingRef}
            onPlay={play}
            onPause={pause}
            onStop={stop}
            onSeek={handleSeek}
            onAddKeyframe={(time) => addKeyframe(time, params)}
            onDeleteKeyframe={deleteKeyframe}
            onSelectKeyframe={handleSelectKeyframe}
            onUpdateKeyframeEasing={(index, easing) => updateKeyframe(index, { easing })}
            onUpdateKeyframeTime={updateKeyframeTime}
            onUpdateKeyframeParams={(index, kp) => updateKeyframe(index, { params: kp })}
            onDuplicateKeyframe={duplicateKeyframe}
            onUpdateDuration={updateDuration}
            onUpdateFps={updateFps}
            onTimelineChange={setTimelineData}
            onParamChange={updateParam}
            exportJob={animationJob}
            onExport={handleExportAnimation}
            downloadUrl={downloadUrl}
            framesUrl={framesUrl}
            onSaveAsPreset={handleSaveAnimationPreset}
          />
        ) : (
          <RightPanel params={params} onChange={setParams} />
        )}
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
