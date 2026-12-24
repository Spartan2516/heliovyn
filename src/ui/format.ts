const clockFormat = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
});
const hourFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', timeZone: 'UTC' });
const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/** A clock time from minutes after midnight, in the reader's own style. */
export const formatClock = (minutes: number) =>
  clockFormat.format((((Math.round(minutes) % 1440) + 1440) % 1440) * 60_000);

export const formatHour = (minutes: number) => hourFormat.format((minutes % 1440) * 60_000);

export const formatDate = (date: string) => dateFormat.format(Date.parse(`${date}T00:00:00Z`));

/** "2 h 15 min". Anything under half a minute is "none". */
export function formatDuration(minutes: number): string {
  const total = Math.round(minutes);
  if (total <= 0) return 'none';
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export const formatPercent = (fraction: number) => `${Math.round(fraction * 100)}%`;

export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "a", "a and b", "a, b and c". */
export function joinWords(words: string[]): string {
  if (words.length < 2) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} and ${words.at(-1) ?? ''}`;
}
