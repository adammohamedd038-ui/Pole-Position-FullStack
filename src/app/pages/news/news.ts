import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { api, describeError } from '../../core/api';
import { auth } from '../../core/auth/auth';
import { ServerList } from '../../core/data/list';
import { Comments } from '../../shared/comments/comments';
import { Pagination } from '../../shared/pagination/pagination';

interface Post {
  id: number;
  image: string | null;
  caption: string;
  author: string | null;
  createdAt: string;
  likes: number;
  likedByMe: boolean;
  commentCount: number;
}

@Component({
  selector: 'app-news',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, RouterLink, Comments, Pagination],
  templateUrl: './news.html',
  styleUrl: './news.css',
})
export class News implements OnInit {
  auth = auth;
  list = new ServerList<Post>('/news');
  page = 1;
  size = 5;
  caption = '';
  file: File | null = null;
  error = signal('');
  busy = signal(false);

  ngOnInit() {
    this.load();
  }

  load() {
    return this.list.load({ page: this.page, size: this.size });
  }

  // Keep the chosen file. The image is uploaded to the backend (cloud storage) when we publish.
  pickImage(input: HTMLInputElement) {
    const file = input.files?.[0];
    this.file = null;
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      this.error.set('Choose an image smaller than 2MB.');
      return;
    }
    this.error.set('');
    this.file = file;
  }

  async publish(input: HTMLInputElement) {
    if (!auth.isStaff()) return;
    if (!this.file || !this.caption.trim()) {
      this.error.set('Image and caption are required.');
      return;
    }
    const form = new FormData();
    form.append('caption', this.caption.trim());
    form.append('image', this.file);
    this.busy.set(true);
    try {
      await api.upload('/news', form);
      this.caption = '';
      this.file = null;
      input.value = '';
      this.error.set('');
      this.page = 1;
      await this.load();
    } catch (e) {
      this.error.set(describeError(e));
    } finally {
      this.busy.set(false);
    }
  }

  // One like per user: the backend switches it on or off
  async toggleLike(post: Post) {
    if (!auth.user) return;
    try {
      const result = await api.post<{ liked: boolean; likes: number }>('/news/' + post.id + '/like');
      this.list.items.update((posts) =>
        posts.map((p) => (p.id === post.id ? { ...p, likedByMe: result.liked, likes: result.likes } : p)),
      );
    } catch (e) {
      this.error.set(describeError(e));
    }
  }

  // Replace the picture of a post that is already published (staff only).
  async changeImage(post: Post, input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file || !auth.isStaff()) return;
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      this.error.set('Choose an image smaller than 2MB.');
      input.value = '';
      return;
    }
    const form = new FormData();
    form.append('image', file);
    this.busy.set(true);
    try {
      await api.upload('/news/' + post.id + '/image', form);
      input.value = '';
      this.error.set('');
      await this.load();
    } catch (e) {
      this.error.set(describeError(e));
    } finally {
      this.busy.set(false);
    }
  }

  async remove(id: number) {
    if (!auth.isStaff()) return;
    try {
      await api.delete('/news/' + id);
      await this.load();
    } catch (e) {
      this.error.set(describeError(e));
    }
  }
}
