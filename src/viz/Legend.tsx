import { RAMP, rgb } from './palette';

/** The colour scale, labelled at both ends and the middle. `top` is in minutes. */
export function Legend({ top, caption }: { top: number; caption: string }) {
  const hours = top / 60;
  const stops = RAMP.map((color, i) => `${rgb(color)} ${(i / (RAMP.length - 1)) * 100}%`);
  return (
    <div className="legend">
      <span>{caption}</span>
      <div
        className="legend-bar"
        style={{ background: `linear-gradient(90deg, ${stops.join(',')})` }}
      />
      <div className="legend-ends">
        <span>0 h</span>
        <span>{Number((hours / 2).toFixed(1))} h</span>
        <span>{hours} h</span>
      </div>
    </div>
  );
}
