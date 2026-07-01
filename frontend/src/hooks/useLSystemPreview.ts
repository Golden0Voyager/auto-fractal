import { useCallback, useEffect, useRef, useState } from 'react';
import type { LSystemSpecific } from '../lib/types';
import { runLSystemAsync, type Segment } from '../lib/lsystemTurtle';

interface UseLSystemPreviewOptions {
  params: LSystemSpecific | null;
  isInteractingRef?: React.RefObject<boolean>;
  interactionTick?: number;
}

export function useLSystemPreview({ params, isInteractingRef, interactionTick }: UseLSystemPreviewOptions) {
  const [segments, setSegments] = useState<Segment[]>([]);
  const [isPending, setIsPending] = useState(false);
  const lastTriggerRef = useRef<{ sig: string }>({ sig: '' });

  const structuralSig = params
    ? JSON.stringify({
        axiom: params.axiom,
        rules: params.rules,
        iterations: params.iterations,
        angle: params.angle,
        stepLength: params.stepLength,
        startingAngle: params.startingAngle,
        drawSymbols: params.drawSymbols,
        pushPopSymbols: params.pushPopSymbols,
        turnSymbols: params.turnSymbols,
        precision: params.lSystemPreview.precision,
      })
    : '';

  const compute = useCallback(() => {
    if (!params) return;
    setIsPending(true);
    runLSystemAsync(
      {
        axiom: params.axiom,
        rules: params.rules,
        iterations: params.iterations,
        angle: params.angle,
        stepLength: params.stepLength,
        startingAngle: params.startingAngle,
        drawSymbols: params.drawSymbols,
        pushPopSymbols: params.pushPopSymbols,
        turnSymbols: params.turnSymbols,
      },
      params.lSystemPreview.precision,
    )
      .then((segs) => setSegments(segs))
      .catch((err) => console.warn('L-System preview failed:', err))
      .finally(() => setIsPending(false));
  }, [params, structuralSig]);

  useEffect(() => {
    if (!params) return;
    if (params.lSystemPreview.triggerMode === 'manual') return;
    const isInteracting = isInteractingRef?.current ?? false;
    if (params.lSystemPreview.triggerMode === 'release' && isInteracting) return;
    if (structuralSig === lastTriggerRef.current.sig) return;
    lastTriggerRef.current.sig = structuralSig;
    compute();
  }, [params, isInteractingRef, interactionTick, structuralSig, compute]);

  const recalculate = useCallback(() => {
    if (!params) return;
    lastTriggerRef.current.sig = structuralSig;
    compute();
  }, [params, structuralSig, compute]);

  return { segments, isPending, recalculate };
}
