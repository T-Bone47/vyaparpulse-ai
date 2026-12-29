export const providers = [
  'SBI',
  'HDFC',
  'ICICI',
  'Axis',
  'Kotak',
  'PhonePe',
  'Google Pay',
  'Paytm',
  'Other',
];
export const metrics = {
  correct: 'Matched and present in bank',
  falseMatch: 'Matched but absent in bank',
  missed: 'No match but present in bank',
  absent: 'No match and absent in bank',
  duplicate: 'Duplicate attempts stopped',
  manual: 'Manual checks recorded',
  under10s: 'Match in under 10 seconds',
  slower: 'Match in 10 seconds or more',
};
export type Outcome = Exclude<keyof typeof metrics, 'under10s' | 'slower'>;
export type Counts = Record<string, Partial<Record<keyof typeof metrics, number>>>;
export function countPilot(
  before: Counts,
  source: string,
  outcome: Outcome,
  delay: number | null = null,
): Counts {
  const provider = source.replace(/ SMS$/, '');
  const key = providers.includes(provider) ? provider : 'Other';
  const row = { ...before[key] };
  row[outcome] = (row[outcome] ?? 0) + 1;
  if (delay !== null && (outcome === 'correct' || outcome === 'falseMatch')) {
    const bucket = delay < 10000 ? 'under10s' : 'slower';
    row[bucket] = (row[bucket] ?? 0) + 1;
  }
  return { ...before, [key]: row };
}
