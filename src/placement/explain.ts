import { formatClock, formatDuration, joinWords } from '../ui/format';
import type { Goal, Placement, Plan } from './optimize';

/** Clock times during which at least a tenth of the footprint is in direct sun. */
export function litPeriods(timeline: Placement['timeline']): { from: number; to: number }[] {
  const periods: { from: number; to: number }[] = [];
  const gap = Math.max(
    1,
    Math.min(...timeline.slice(1).map((t, i) => t.clock - (timeline[i]?.clock ?? 0))),
  );
  let previous = -Infinity;
  for (const { clock, share } of timeline) {
    if (share < 0.1) continue;
    const last = periods.at(-1);
    if (last && clock - previous <= gap * 1.5) last.to = clock + gap / 2;
    else periods.push({ from: clock - gap / 2, to: clock + gap / 2 });
    previous = clock;
  }
  return periods;
}

/** Plain-language reasons for a recommendation, built only from calculated values. */
export function explain(place: Placement, plan: Plan, goal: Goal, dates: number): string[] {
  const lines: string[] = [];
  const periods = litPeriods(place.timeline);
  const when = joinWords(periods.map((p) => `${formatClock(p.from)} to ${formatClock(p.to)}`));
  const onDate = dates > 1 ? ' on the spring date' : '';
  if (plan.range.most < 0.5) {
    lines.push('No direct sun reaches any allowed position during these hours.');
  } else if (periods.length === 0) {
    lines.push(`Direct sun misses this spot during your hours${onDate}.`);
  } else {
    lines.push(`Direct sun reaches it from ${when}${onDate}.`);
  }
  if (plan.current && plan.range.most >= 0.5) {
    const difference = place.minutes - plan.current.minutes;
    if (Math.abs(difference) < 1) lines.push('About the same sun as where it was.');
    else {
      const word = difference > 0 ? 'more' : 'less';
      lines.push(`${formatDuration(Math.abs(difference))} ${word} than where it was.`);
    }
  }
  if (goal.aim === 'balance' && plan.range.most >= 0.5) {
    const half = formatDuration(plan.range.most / 2);
    lines.push(`Aims for about half of the most sun available here, which is ${half}.`);
  }
  if (place.walls.length === 0) lines.push('Stands free of the walls.');
  else lines.push(place.walls.length > 1 ? 'Tucks into a corner.' : 'Stands against a wall.');
  return lines;
}
