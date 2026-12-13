import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiError, describeError } from '../../core/api';
import { auth } from '../../core/auth/auth';

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  email = '';
  password = '';
  error = signal('');
  busy = signal(false);
  private router = inject(Router);

  async submit() {
    this.error.set('');
    this.busy.set(true);
    try {
      await auth.login(this.email, this.password);
      this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(e instanceof ApiError && e.status === 401 ? 'Wrong email or password.' : describeError(e));
    } finally {
      this.busy.set(false);
    }
  }
}
