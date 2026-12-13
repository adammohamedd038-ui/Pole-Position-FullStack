import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { api, ApiError, describeError } from '../../core/api';
import { auth } from '../../core/auth/auth';
import { Driver, Page, Race, RaceResult } from '../../core/data/models';
import { raceStatus } from '../../core/data/utils';
import { Comments } from '../../shared/comments/comments';

@Component({
  selector: 'app-race-details',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterLink, Comments, DatePipe, FormsModule],
  templateUrl: './race-details.html',
  styleUrl: './race-details.css',
})
export class RaceDetails implements OnInit {
  auth = auth;
  // Read the id from the address, e.g. /races/4
  id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  race = signal<Race | null>(null);
  results = signal<RaceResult[]>([]);
  state = signal<'loading' | 'ready' | 'missing' | 'error'>('loading');
  error = signal('');

  // Staff form: the driver chosen for each finishing position (0 = nobody)
  drivers = signal<Driver[]>([]);
  rows: number[] = Array(10).fill(0);
  message = signal('');
  busy = signal(false);

  status() {
    const race = this.race();
    return race ? raceStatus(race.date) : '';
  }

  async ngOnInit() {
    try {
      const [race, results] = await Promise.all([
        api.get<Race>('/races/' + this.id),
        api.get<RaceResult[]>('/races/' + this.id + '/results'),
      ]);
      this.race.set(race);
      this.results.set(results);
      this.rows = Array(10).fill(0).map((_, i) => results[i]?.driverId ?? 0);
      this.state.set('ready');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 400)) {
        this.state.set('missing');
      } else {
        this.error.set(describeError(e));
        this.state.set('error');
      }
      return;
    }
    if (auth.isStaff()) {
      try {
        this.drivers.set((await api.get<Page<Driver>>('/drivers', { size: 100, sort: 'name' })).data);
      } catch {
        // the form just stays empty
      }
    }
  }

  setRow(index: number, driverId: number) {
    this.rows[index] = Number(driverId);
  }

  async publish() {
    const chosen = this.rows.map((driverId, i) => ({ driverId, position: i + 1 })).filter((r) => r.driverId > 0);
    if (chosen.length === 0) {
      this.message.set('Choose at least one driver.');
      return;
    }
    this.busy.set(true);
    try {
      this.results.set(await api.post<RaceResult[]>('/races/' + this.id + '/results', { results: chosen }));
      this.message.set('Results published. Driver and team points were updated.');
    } catch (e) {
      this.message.set(describeError(e));
    } finally {
      this.busy.set(false);
    }
  }
}
