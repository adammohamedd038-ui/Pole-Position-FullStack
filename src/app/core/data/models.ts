// Shapes of the data that the API returns
export interface Driver { id: number; name: string; number: number; team: string; teamId: number; country: string; points: number; imageUrl?: string | null; }
export interface Team { id: number; name: string; country: string; points: number; imageUrl?: string | null; }
export interface Race { id: number; round: number; name: string; circuit: string; circuitId: number; location: string; date: string; imageUrl?: string | null; }
export interface Circuit { id: number; name: string; location: string; country: string; type: string; imageUrl?: string | null; }
export interface Season { year: number; name: string; isCurrent: 0 | 1; }

export interface Page<T> { data: T[]; page: number; size: number; total: number; totalPages: number; }
export interface StandingRow { position: number; id: number; name: string; team?: string; points: number; }
export interface Standings { drivers: StandingRow[]; teams: StandingRow[]; }
export interface RaceResult { position: number; points: number; driverId: number; driver: string; }
export interface Filters {
  teams: string[];
  driverCountries: string[];
  teamCountries: string[];
  raceLocations: string[];
  circuitCountries: string[];
  circuitTypes: string[];
}
