// Loads one page of a list from the API (server-side pagination, search and filters).
// The page components keep the filter values and call load() when something changes.
import { signal } from '@angular/core';
import { api, describeError, Query } from '../api';
import { Page } from './models';

export class ServerList<T> {
  items = signal<T[]>([]);
  total = signal(0);
  loading = signal(true);
  error = signal('');
  private path: string;
  private latest = 0;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(path: string) {
    this.path = path;
  }

  async load(query: Query) {
    const mine = ++this.latest; // if the user types fast, only the newest answer is used
    this.loading.set(true);
    try {
      const result = await api.get<Page<T>>(this.path, query);
      if (mine !== this.latest) return;
      this.items.set(result.data);
      this.total.set(result.total);
      this.error.set('');
    } catch (e) {
      if (mine !== this.latest) return;
      this.error.set(describeError(e));
    } finally {
      if (mine === this.latest) this.loading.set(false);
    }
  }

  // Used while typing in a search box: waits a moment so we do not send a request for every key
  loadSoon(query: Query, delay = 250) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.load(query), delay);
  }
}
