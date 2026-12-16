import { useEffect, useState } from 'react';
import { layoutMode, type LayoutMode } from './model.ts';

export type { LayoutMode } from './model.ts';

export function useLayoutMode(): LayoutMode {
  const [mode, setMode] = useState<LayoutMode>(() =>
    typeof window === 'undefined' ? 'compact' : layoutMode(window.innerWidth, window.innerHeight),
  );
  useEffect(() => {
    const update = () => setMode(layoutMode(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return mode;
}

export function useWindowSize(): { width: number; height: number } {
  const [size, setSize] = useState(() => (
    typeof window === 'undefined'
      ? { width: 390, height: 844 }
      : { width: window.innerWidth, height: window.innerHeight }
  ));
  useEffect(() => {
    const update = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return size;
}
