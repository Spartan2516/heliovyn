const PATHS = {
  play: 'M7 4.5v15l12-7.5z',
  pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.3 10.5v5.5M13.7 10.5v5.5',
  copy: 'M9 9h10.5v10.5H9zM15 9V4.5H4.5V15H9',
  turn: 'M19 12a7 7 0 1 1-2.6-5.4M17 2.8v4.1h-4.1',
  undo: 'M9 5 4.5 9.5 9 14M4.5 9.5H14a5 5 0 0 1 0 10h-3',
  redo: 'm15 5 4.5 4.5L15 14M19.5 9.5H10a5 5 0 0 0 0 10h3',
  magnet: 'M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0zM5 8h4M15 8h4',
  fit: 'M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15',
  close: 'm6 6 12 12M18 6 6 18',
  chevron: 'm7 10 5 5 5-5',
  check: 'm5 12.5 4.5 4.5L19 7.5',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const solid = name === 'play' || name === 'pause';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={solid ? 'currentColor' : 'none'}
      stroke={solid ? 'none' : 'currentColor'}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The mark: a sun on its path over the edge of a floor plan. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M4 25a12 12 0 0 1 24 0" stroke="#2b2a27" strokeWidth="2" />
      <path d="M16 25 9.2 13.2A13.6 13.6 0 0 0 2.4 25z" fill="#f2b632" fillOpacity=".38" />
      <path d="M2 25h28" stroke="#2b2a27" strokeWidth="2" />
      <circle cx="10" cy="14.6" r="4.6" fill="#f2b632" stroke="#faf7f0" strokeWidth="1.6" />
    </svg>
  );
}
