import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { api, ApiError, describeError } from '../../core/api';
import { auth } from '../../core/auth/auth';
import { Driver, Page, Standings, Team } from '../../core/data/models';
import { Comments } from '../../shared/comments/comments';

@Component({
  selector: 'app-team-details',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterLink, Comments],
  templateUrl: './team-details.html',
  styleUrl: './team-details.css',
})
export class TeamDetails implements OnInit {
  auth = auth;
  // Read the id from the address, e.g. /teams/4
  id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  team = signal<Team | null>(null);
  position = signal(0);
  drivers = signal<Driver[]>([]);
  state = signal<'loading' | 'ready' | 'missing' | 'error'>('loading');
  error = signal('');

  async ngOnInit() {
    try {
      const team = await api.get<Team>('/teams/' + this.id);
      const [standings, drivers] = await Promise.all([
        api.get<Standings>('/standings', { limit: 50 }),
        api.get<Page<Driver>>('/drivers', { team: team.name, size: 100 }),
      ]);
      this.team.set(team);
      this.position.set(standings.teams.find((t) => t.id === this.id)?.position ?? 0);
      this.drivers.set(drivers.data);
      this.state.set('ready');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 400)) {
        this.state.set('missing');
      } else {
        this.error.set(describeError(e));
        this.state.set('error');
      }
    }
  }
}
