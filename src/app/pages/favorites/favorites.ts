import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { auth } from '../../core/auth/auth';

@Component({
  selector: 'app-favorites',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterLink],
  template: `
    <section class="favorites">
      <h1>My Favorites</h1>

      <h2>Drivers</h2>
      <ul>
        @for (d of auth.favoriteDrivers(); track d.id) {
          <li>
            <a [routerLink]="['/drivers', d.id]">{{ d.name }}</a>
            <button type="button" (click)="auth.toggleFavoriteDriver(d.id)" [attr.aria-label]="'Remove ' + d.name">Remove</button>
          </li>
        } @empty {
          <li>No favorite drivers yet. <a routerLink="/drivers">Explore drivers</a></li>
        }
      </ul>

      <h2>Teams</h2>
      <ul>
        @for (t of auth.favoriteTeams(); track t.id) {
          <li>
            <a [routerLink]="['/teams', t.id]">{{ t.name }}</a>
            <button type="button" (click)="auth.toggleFavoriteTeam(t.id)" [attr.aria-label]="'Remove ' + t.name">Remove</button>
          </li>
        } @empty {
          <li>No favorite teams yet. <a routerLink="/teams">Explore teams</a></li>
        }
      </ul>
    </section>
  `,
  styles: `
    .favorites { max-width: 700px; margin: 0 auto; padding: 32px 16px; }
    h2 { margin-top: 24px; }
    ul { list-style: none; padding: 0; }
    li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid #33333b; }
    button { min-height: 44px; padding: 8px 16px; background: #b80500; color: #fff; border-radius: 6px; }
    a { text-decoration: underline; }
  `,
})
export class Favorites {
  auth = auth;
}
