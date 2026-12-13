export type Kind = 'drivers' | 'teams' | 'races' | 'circuits';

// Completed if the race date is before today, otherwise Upcoming.
export function raceStatus(date: string) {
  const today = new Date().toISOString().slice(0, 10);
  return date < today ? 'Completed' : 'Upcoming';
}
