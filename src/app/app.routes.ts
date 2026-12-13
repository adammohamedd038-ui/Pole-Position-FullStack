import { Routes } from '@angular/router';
import { loginGuard, staffGuard } from './core/auth/guards';

import { Home } from './pages/home/home';
import { Drivers } from './pages/drivers/drivers';
import { DriverDetails } from './pages/driver-details/driver-details';
import { Teams } from './pages/teams/teams';
import { TeamDetails } from './pages/team-details/team-details';
import { Races } from './pages/races/races';
import { RaceDetails } from './pages/race-details/race-details';
import { Circuits } from './pages/circuits/circuits';
import { CircuitDetails } from './pages/circuit-details/circuit-details';
import { News } from './pages/news/news';
import { Login } from './pages/login/login';
import { Signup } from './pages/signup/signup';
import { Favorites } from './pages/favorites/favorites';
import { AdminDashboard } from './pages/admin-dashboard/admin-dashboard';
import { Manage } from './pages/manage/manage';

export const routes: Routes = [
  { path: '', component: Home, title: 'Home | Pole Position' },
  { path: 'drivers', component: Drivers, title: 'Drivers | Pole Position' },
  { path: 'drivers/:id', component: DriverDetails, title: 'Driver | Pole Position' },
  { path: 'teams', component: Teams, title: 'Teams | Pole Position' },
  { path: 'teams/:id', component: TeamDetails, title: 'Team | Pole Position' },
  { path: 'races', component: Races, title: 'Races | Pole Position' },
  { path: 'races/:id', component: RaceDetails, title: 'Race | Pole Position' },
  { path: 'circuits', component: Circuits, title: 'Circuits | Pole Position' },
  { path: 'circuits/:id', component: CircuitDetails, title: 'Circuit | Pole Position' },
  { path: 'news', component: News, title: 'News | Pole Position' },
  { path: 'login', component: Login, title: 'Log In | Pole Position' },
  { path: 'signup', component: Signup, title: 'Sign Up | Pole Position' },
  { path: 'favorites', component: Favorites, title: 'Favorites | Pole Position', canActivate: [loginGuard] },
  { path: 'admin-dashboard', component: AdminDashboard, title: 'Admin Dashboard | Pole Position', canActivate: [staffGuard] },
  { path: 'admin/manage/:kind', component: Manage, title: 'Manage | Pole Position', canActivate: [staffGuard] },
  { path: '**', redirectTo: '' },
];
