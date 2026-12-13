// Task 4 asks for an AuthService. `core/auth/auth.ts` holds the session state
// (signals, refresh cookie, favorites). This class is the named service that
// login/signup and the report talk about; it forwards to the same code.
import { SessionUser } from '../api';
import { auth, FavoriteDriver, FavoriteTeam } from './auth';

export class AuthService {
  get user(): SessionUser | null {
    return auth.user;
  }

  isAdmin(): boolean {
    return auth.isAdmin();
  }

  isStaff(): boolean {
    return auth.isStaff();
  }

  restore() {
    return auth.restore();
  }

  login(email: string, password: string) {
    return auth.login(email, password);
  }

  signup(name: string, email: string, password: string) {
    return auth.signup(name, email, password);
  }

  logout() {
    return auth.logout();
  }

  favoriteDrivers(): FavoriteDriver[] {
    return auth.favoriteDrivers();
  }

  favoriteTeams(): FavoriteTeam[] {
    return auth.favoriteTeams();
  }

  isFavoriteDriver(id: number): boolean {
    return auth.isFavoriteDriver(id);
  }

  isFavoriteTeam(id: number): boolean {
    return auth.isFavoriteTeam(id);
  }

  toggleFavoriteDriver(id: number) {
    return auth.toggleFavoriteDriver(id);
  }

  toggleFavoriteTeam(id: number) {
    return auth.toggleFavoriteTeam(id);
  }
}

export const authService = new AuthService();
