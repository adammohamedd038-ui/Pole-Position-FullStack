// Login state. The real security is in the backend (bcrypt, JWT, roles).
// Here we only keep who is logged in, to show or hide buttons. The backend checks every request again.
import { signal } from '@angular/core';
import { api, ApiError, refreshSession, Session, SessionUser, setAccessToken, setSessionHandlers } from '../api';

export interface FavoriteDriver { id: number; name: string; team: string | null; }
export interface FavoriteTeam { id: number; name: string; }

const user = signal<SessionUser | null>(null);
const favoriteDrivers = signal<FavoriteDriver[]>([]);
const favoriteTeams = signal<FavoriteTeam[]>([]);
const HINT = 'pp.session'; // remembers that this browser logged in, so we only try to restore the session when needed

function remember(value: boolean) {
  try {
    if (value) localStorage.setItem(HINT, '1');
    else localStorage.removeItem(HINT);
  } catch {
    // storage may be blocked, it is only a hint
  }
}

function hasHint() {
  try {
    return localStorage.getItem(HINT) === '1';
  } catch {
    return false;
  }
}

async function loadFavorites() {
  try {
    const result = await api.get<{ drivers: FavoriteDriver[]; teams: FavoriteTeam[] }>('/favorites');
    favoriteDrivers.set(result.drivers);
    favoriteTeams.set(result.teams);
  } catch {
    // favorites are optional, the site works without them
  }
}

function startSession(session: Session) {
  setAccessToken(session.accessToken);
  user.set(session.user);
  remember(true);
  loadFavorites();
}

function endSession() {
  setAccessToken(null);
  user.set(null);
  favoriteDrivers.set([]);
  favoriteTeams.set([]);
  remember(false);
}

// If the access token cannot be renewed, the user is logged out.
setSessionHandlers((renewed) => user.set(renewed), endSession);

export const auth = {
  // These read signals, so screens update by themselves when the user changes.
  get user() {
    return user();
  },

  isAdmin() {
    return user()?.role === 'admin';
  },

  isStaff() {
    const role = user()?.role;
    return role === 'admin' || role === 'staff';
  },

  // Runs once when the app starts: gets a new access token from the refresh cookie.
  async restore() {
    if (!hasHint()) return;
    const session = await refreshSession();
    if (session) startSession(session);
    else endSession();
  },

  // These throw an ApiError when the backend says no (wrong password, email already used...)
  async login(email: string, password: string) {
    startSession(await api.post<Session>('/auth/login', { email, password }));
  },

  async signup(name: string, email: string, password: string) {
    startSession(await api.post<Session>('/auth/register', { name, email, password }));
  },

  async logout() {
    try {
      await api.post('/auth/logout');
    } catch {
      // even if the server cannot be reached we log out locally
    }
    endSession();
  },

  favoriteDrivers: () => favoriteDrivers(),
  favoriteTeams: () => favoriteTeams(),
  isFavoriteDriver: (id: number) => favoriteDrivers().some((d) => d.id === id),
  isFavoriteTeam: (id: number) => favoriteTeams().some((t) => t.id === id),

  async toggleFavoriteDriver(id: number) {
    if (!user()) return;
    try {
      if (this.isFavoriteDriver(id)) await api.delete('/favorites/' + id);
      else await api.put('/favorites/' + id);
      await loadFavorites();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) endSession();
    }
  },

  async toggleFavoriteTeam(id: number) {
    if (!user()) return;
    try {
      if (this.isFavoriteTeam(id)) await api.delete('/favorites/teams/' + id);
      else await api.put('/favorites/teams/' + id);
      await loadFavorites();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) endSession();
    }
  },
};
