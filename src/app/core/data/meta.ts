// Values for the filter menus (all teams, all countries...). Downloaded once per
// season and kept: the Races and Circuits pages ask again when the season changes,
// because a location or a country only appears when that season races there.
import { api } from '../api';
import { Filters } from './models';

const cached = new Map<string, Promise<Filters>>();

export function loadFilters(season?: number): Promise<Filters> {
  const key = season === undefined ? 'current' : String(season);
  let pending = cached.get(key);
  if (!pending) {
    pending = api.get<Filters>('/meta/filters', { season }).catch((e) => {
      cached.delete(key); // try again next time
      throw e;
    });
    cached.set(key, pending);
  }
  return pending;
}
