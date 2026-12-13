import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { api } from '../../../core/api';
import { StandingRow, Standings as StandingsData } from '../../../core/data/models';

@Component({
  selector: 'app-standings',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [],
  templateUrl: './standings.html',
  styleUrl: './standings.css',
})
export class Standings implements OnInit {
  updated = 'After Qatar GP, 29 Nov 2026';
  drivers = signal<StandingRow[]>([]);
  teams = signal<StandingRow[]>([]);
  loading = signal(true);
  error = signal('');

  async ngOnInit() {
    try {
      const standings = await api.get<StandingsData>('/standings', { limit: 50 }); // already ordered by points
      this.drivers.set(standings.drivers.slice(0, 10));
      this.teams.set(standings.teams);
    } catch {
      this.error.set('The standings are not available right now. Please try again later.');
    } finally {
      this.loading.set(false);
    }
  }
}
