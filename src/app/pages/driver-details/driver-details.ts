import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { api, ApiError, describeError } from '../../core/api';
import { auth } from '../../core/auth/auth';
import { Driver, Standings } from '../../core/data/models';
import { Comments } from '../../shared/comments/comments';

@Component({
  selector: 'app-driver-details',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterLink, Comments],
  templateUrl: './driver-details.html',
  styleUrl: './driver-details.css',
})
export class DriverDetails implements OnInit {
  auth = auth;
  // Read the id from the address, e.g. /drivers/4
  id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  driver = signal<Driver | null>(null);
  position = signal(0);
  state = signal<'loading' | 'ready' | 'missing' | 'error'>('loading');
  error = signal('');

  async ngOnInit() {
    try {
      const [driver, standings] = await Promise.all([
        api.get<Driver>('/drivers/' + this.id),
        api.get<Standings>('/standings', { limit: 50 }),
      ]);
      this.driver.set(driver);
      this.position.set(standings.drivers.find((d) => d.id === this.id)?.position ?? 0);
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
