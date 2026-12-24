import { useEffect, useState, type RefObject } from 'react';

/** The size of an element's content box, kept up to date. */
export function useSize(ref: RefObject<HTMLElement | null>, initial = { width: 800, height: 560 }) {
  const [size, setSize] = useState(initial);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  return size;
}
