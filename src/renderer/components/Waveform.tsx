import React, { useEffect, useRef } from 'react';

/** Level bars that scroll with the voice. Writes to the DOM directly, so React stays out of the loop. */
export const Waveform: React.FC<{ getLevel: () => number; bars?: number; className?: string }> = ({
  getLevel,
  bars = 32,
  className = 'cv-wave',
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const levels = new Float32Array(bars);
    let raf = 0;
    let last = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 45) return;
      last = now;
      levels.copyWithin(0, 1);
      levels[bars - 1] = getLevel();
      const children = ref.current?.children;
      if (!children) return;
      for (let i = 0; i < bars; i++) {
        (children[i] as HTMLElement).style.transform = `scaleY(${0.1 + 0.9 * Math.min(1, levels[i])})`;
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [getLevel, bars]);

  return (
    <div className={className} ref={ref} aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
};
