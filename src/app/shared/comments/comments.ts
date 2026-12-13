import { ChangeDetectionStrategy, Component, Input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { api, describeError } from '../../core/api';
import { auth } from '../../core/auth/auth';

interface CommentItem { id: number; user: string; text: string; createdAt: string; mine: boolean; }

@Component({
  selector: 'app-comments',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, RouterLink],
  template: `
    <ul>
      @for (c of comments(); track c.id) {
        <li>
          <span><strong>{{ c.user }}:</strong> {{ c.text }}</span>
          @if (c.mine || auth.isStaff()) {
            <button type="button" class="remove" (click)="remove(c)" [attr.aria-label]="'Delete comment by ' + c.user">Delete</button>
          }
        </li>
      } @empty {
        <li>No comments yet.</li>
      }
    </ul>

    @if (auth.user) {
      <form (submit)="$event.preventDefault(); add()">
        <label [for]="key">Your Comment</label>
        <textarea [id]="key" name="text" rows="3" maxlength="300" [(ngModel)]="text"
          placeholder="Write your comment here..."></textarea>
        <small>{{ text.length }}/300</small>
        @if (error()) { <p role="alert">{{ error() }}</p> }
        <button type="submit" [disabled]="busy()">Submit Comment</button>
      </form>
    } @else {
      <p><a routerLink="/login">Log in</a> to join the discussion.</p>
    }
  `,
  styles: `
    ul { list-style: none; padding: 0; margin-bottom: 16px; }
    li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid #33333b; overflow-wrap: anywhere; }
    .remove { min-height: 44px; padding: 4px 12px; background: transparent; border: 1px solid #b80500; }
    form { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
    button { min-height: 44px; padding: 8px 18px; background: #b80500; color: #fff; border-radius: 6px; }
    [role='alert'] { color: #ff8a80; }
    a { text-decoration: underline; }
  `,
})
export class Comments implements OnInit {
  @Input() key = '';
  auth = auth;
  comments = signal<CommentItem[]>([]);
  text = '';
  error = signal('');
  busy = signal(false);

  async ngOnInit() {
    try {
      this.comments.set(await api.get<CommentItem[]>('/comments', { key: this.key }));
    } catch (e) {
      this.error.set(describeError(e));
    }
  }

  async add() {
    if (!auth.user) return;
    if (this.text.trim().length < 2) {
      this.error.set('Write at least 2 characters.');
      return;
    }
    this.busy.set(true);
    try {
      const created = await api.post<CommentItem>('/comments', { key: this.key, text: this.text.trim() });
      this.comments.update((list) => [...list, created]);
      this.text = '';
      this.error.set('');
    } catch (e) {
      this.error.set(describeError(e));
    } finally {
      this.busy.set(false);
    }
  }

  async remove(comment: CommentItem) {
    try {
      await api.delete('/comments/' + comment.id);
      this.comments.update((list) => list.filter((c) => c.id !== comment.id));
    } catch (e) {
      this.error.set(describeError(e));
    }
  }
}
