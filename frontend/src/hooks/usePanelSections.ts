import { useCallback, useState } from 'react';

export interface SectionState {
  [key: string]: boolean;
}

function loadState(key: string, defaults: SectionState): SectionState {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return defaults;
    const merged: SectionState = {};
    for (const k of Object.keys(defaults)) {
      merged[k] = typeof (parsed as SectionState)[k] === 'boolean'
        ? (parsed as SectionState)[k]
        : defaults[k];
    }
    return merged;
  } catch {
    return defaults;
  }
}

function saveState(key: string, state: SectionState) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore storage errors (e.g. private mode).
  }
}

export function usePanelSections(storageKey: string, defaults: SectionState) {
  const [sections, setSections] = useState(() => loadState(storageKey, defaults));

  const toggleSection = useCallback((key: string) => {
    setSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveState(storageKey, next);
      return next;
    });
  }, [storageKey]);

  const expandSection = useCallback((key: string) => {
    setSections((prev) => {
      const next = { ...prev, [key]: true };
      saveState(storageKey, next);
      return next;
    });
  }, [storageKey]);

  const collapseSection = useCallback((key: string) => {
    setSections((prev) => {
      const next = { ...prev, [key]: false };
      saveState(storageKey, next);
      return next;
    });
  }, [storageKey]);

  return { sections, toggleSection, expandSection, collapseSection };
}
