import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { auth } from '../auth/auth';

@Component({
  selector: 'app-navbar',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
})
export class NavbarComponent {
  auth = auth;
  private router = inject(Router);

  async logout() {
    await this.auth.logout();
    this.router.navigateByUrl('/');
  }
}
