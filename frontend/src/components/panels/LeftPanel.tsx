import { useEffect, useRef } from 'react';
import { useParamHistory } from '../../hooks/useParamHistory';
import { usePanelSections } from '../../hooks/usePanelSections';
import { CollapsibleSection } from '../ui/CollapsibleSection';
import { GeneEditor } from '../ui/GeneEditor';
import { FamilySelector } from './FamilySelector';
import { ShapeParamsPanel } from './ShapeParamsPanel';
import { ViewParamsPanel } from './ViewParamsPanel';
import { ColorParamsPanel } from './ColorParamsPanel';
import { VisualAnchorPanel } from './VisualAnchorPanel';
import { randomizeParams, setParamValue } from '../../lib/paramBridge';
import { switchFamily } from '../../lib/switchFamily';
import type { CliffordParams } from '../../lib/types';

interface LeftPanelProps {
  params: CliffordParams;
  onChange: (params: CliffordParams) => void;
  onInteractionStart?: () => void;
  onRecalculateLSystem?: () => void;
}

const SECTIONS_KEY = 'auto_fractal:left_panel_sections';
const DEFAULT_SECTIONS = {
  family: true,
  shape: true,
  view: true,
  color: true,
  anchors: false,
  gene: false,
};

export function LeftPanel({ params, onChange, onInteractionStart, onRecalculateLSystem }: LeftPanelProps) {
  const paramsRef = useRef(params);
  const { sections, toggleSection } = usePanelSections(SECTIONS_KEY, DEFAULT_SECTIONS);
  const {
    push: commitChange,
    undo: handleUndo,
    redo: handleRedo,
    canUndo,
    canRedo,
  } = useParamHistory(params, onChange);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey;
      if (!modifier) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.closest('#gene-editor'))
      ) {
        return;
      }
      if (event.key === 'z' || event.key === 'Z') {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (event.key === 'y' || event.key === 'Y') {
        event.preventDefault();
        handleRedo();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  const updateParam = <T, >(path: string, value: T) => {
    commitChange(setParamValue(paramsRef.current, path, value));
  };

  const handleFamilyChange = (family: CliffordParams['family']) => {
    commitChange(switchFamily(paramsRef.current, family));
  };

  const handleRandomize = () => {
    // randomizeParams currently only handles attractors; for other families it returns identity.
    // Future: extend randomizeParams or guard by family.
    commitChange(randomizeParams(paramsRef.current));
  };

  const handleInteractionStart = () => {
    onInteractionStart?.();
  };

  return (
    <div
      className="left-panel"
      onPointerDown={handleInteractionStart}
      onKeyDown={handleInteractionStart}
    >
      <CollapsibleSection
        title="算法家族与快捷操作"
        expanded={sections.family}
        onToggle={() => toggleSection('family')}
      >
        <FamilySelector
          family={params.family}
          onFamilyChange={handleFamilyChange}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onRandomize={handleRandomize}
          canUndo={canUndo}
          canRedo={canRedo}
        />
      </CollapsibleSection>

      <CollapsibleSection
        title="视觉锚点"
        expanded={sections.anchors}
        onToggle={() => toggleSection('anchors')}
      >
        <VisualAnchorPanel
          currentFamily={params.family}
          onApplyAnchor={(next) => commitChange(next)}
        />
      </CollapsibleSection>

      <CollapsibleSection
        title="形态参数"
        expanded={sections.shape}
        onToggle={() => toggleSection('shape')}
      >
        <ShapeParamsPanel params={params} onChange={updateParam} onRecalculateLSystem={onRecalculateLSystem} />
      </CollapsibleSection>

      <CollapsibleSection
        title="视图参数"
        expanded={sections.view}
        onToggle={() => toggleSection('view')}
      >
        <ViewParamsPanel params={params} onChange={updateParam} />
      </CollapsibleSection>

      <CollapsibleSection
        title="色彩参数"
        expanded={sections.color}
        onToggle={() => toggleSection('color')}
      >
        <ColorParamsPanel params={params} onChange={updateParam} />
      </CollapsibleSection>

      <CollapsibleSection
        title="基因编辑器"
        expanded={sections.gene}
        onToggle={() => toggleSection('gene')}
      >
        <GeneEditor params={params} onChange={commitChange} />
      </CollapsibleSection>
    </div>
  );
}
