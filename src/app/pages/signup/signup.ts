import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { describeError } from '../../core/api';
import { auth } from '../../core/auth/auth';

@Component({
  selector: 'app-signup',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, RouterLink],
  templateUrl: './signup.html',
  styleUrl: './signup.css',
})
export class Signup {
  name = '';
  email = '';
  password = '';
  confirm = '';
  error = signal('');
  busy = signal(false);
  private router = inject(Router);

  async submit() {
    if (this.password !== this.confirm) return;
    this.error.set('');
    this.busy.set(true);
    try {
      await auth.signup(this.name.trim(), this.email, this.password);
      this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(describeError(e)); // for example: "This email is already registered"
    } finally {
      this.busy.set(false);
    }
  }
}
