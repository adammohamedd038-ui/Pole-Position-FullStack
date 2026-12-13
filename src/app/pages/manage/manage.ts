import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { describeError } from '../../core/api';
import { data } from '../../core/data/data.service';
import { auth } from '../../core/auth/auth';
import { ServerList } from '../../core/data/list';
import { Kind } from '../../core/data/utils';
import { Pagination } from '../../shared/pagination/pagination';
import { FIELDS } from './fields';

interface Season { year: number; name: string; isCurrent: 0 | 1; }

@Component({
  selector: 'app-manage',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, RouterLink, Pagination],
  templateUrl: './manage.html',
  styleUrl: './manage.css',
})
export class Manage {
  auth = auth;
  kinds: Kind[] = ['drivers', 'teams', 'races', 'circuits'];
  kind: Kind = 'drivers';
  fields = FIELDS['drivers'];
  list = new ServerList<any>('/drivers');
  item: any = { id: 0 }; // the object inside the form
  search = '';
  page = 1;
  size = 8;
  error = signal('');
  message = signal('');
  busy = signal(false);
  file: File | null = null; // picture picked but not uploaded yet
  imageUrl = signal<string | null>(null); // picture already saved for this record
  seasons = signal<string[]>([]); // years installed in MySQL, same list the public pages use
  season = ''; // chosen year ('' = every season, circuits only)
  seasonal = false; // races and circuits are listed season by season

  constructor() {
    // Runs every time the address changes, e.g. from drivers to teams
    inject(ActivatedRoute).params.subscribe((params) => {
      this.kind = this.kinds.includes(params['kind']) ? params['kind'] : 'drivers';
      this.fields = FIELDS[this.kind];
      this.list = new ServerList<any>('/' + this.kind);
      this.search = '';
      this.page = 1;
      this.season = '';
      this.seasonal = this.kind === 'races' || this.kind === 'circuits';
      this.message.set('');
      this.clear();
      this.start();
    });
  }

  private async start() {
    if (this.seasonal) await this.loadSeasons();
    await this.load();
  }

  // Reads the installed years from the backend, so a new season shows up here too.
  private async loadSeasons() {
    try {
      const rows = await data.get<Season[]>('/seasons');
      this.seasons.set(rows.map((row) => String(row.year)));
      // Races open on the current season and circuits on every season,
      // the same default as the public Races and Circuits pages.
      if (this.kind === 'races') {
        const current = rows.find((row) => Number(row.isCurrent) === 1) ?? rows[0];
        this.season = current ? String(current.year) : '';
      }
    } catch (e) {
      this.error.set(describeError(e));
    }
  }

  // One place that builds the list query, so the search box and the season keep in step.
  private query() {
    const query: Record<string, string | number> = { page: this.page, size: this.size, q: this.search.trim() };
    if (this.seasonal && this.season) query['season'] = this.season;
    return query;
  }

  load() {
    return this.list.load(this.query());
  }

  searchSoon() {
    this.list.loadSoon(this.query());
  }

  seasonChanged() {
    this.page = 1;
    this.message.set('');
    this.load();
  }

  clear() {
    this.item = { id: 0 };
    this.file = null;
    this.imageUrl.set(null);
    this.error.set('');
  }

  edit(row: any) {
    this.item = { ...row }; // a copy, so the table changes only after saving
    this.file = null;
    this.imageUrl.set(row.imageUrl ?? null);
    this.message.set('');
  }

  // The picture stays in the browser until the record exists: a new item is saved
  // first, then the file is sent to POST /<kind>/<id>/image.
  pickImage(input: HTMLInputElement) {
    const file = input.files?.[0];
    this.file = null;
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      this.error.set('Choose a PNG, JPEG, GIF or WEBP image smaller than 2MB.');
      return;
    }
    this.error.set('');
    this.file = file;
  }

  // Returns an error message, or '' when everything is correct (the backend checks everything again)
  check() {
    for (const f of this.fields) {
      const value = this.item[f.key];
      if (value === undefined || value === null || String(value).trim() === '') return f.label + ' is required.';
      if (f.type === 'number' && (!Number.isInteger(value) || value < 0)) return f.label + ' must be a positive whole number.';
    }
    return '';
  }

  async submit() {
    if (!auth.isStaff()) return;
    this.error.set(this.check());
    if (this.error()) return;
    const body: Record<string, string | number> = {};
    for (const f of this.fields) {
      body[f.key] = f.type === 'number' ? Number(this.item[f.key]) : String(this.item[f.key]).trim();
    }
    this.busy.set(true);
    try {
      const created = !this.item.id;
      const saved: any = created
        ? await data.post('/' + this.kind, body)
        : await data.put('/' + this.kind + '/' + this.item.id, body);
      const id = this.item.id || saved?.id;
      if (this.file && id) {
        const form = new FormData();
        form.append('image', this.file);
        await data.upload('/' + this.kind + '/' + id + '/image', form);
      }
      // A brand new row can land in a season the filter is hiding; move the
      // filter so the row the admin just created stays on screen.
      let note = '';
      if (created && this.seasonal) {
        if (this.kind === 'circuits') {
          this.season = '';
          note = ' The list now shows every season so the new circuit is visible.';
        } else if (body['date']) {
          const year = String(body['date']).slice(0, 4);
          if (this.season && year !== this.season) {
            this.season = year;
            note = ' The race is in season ' + year + ', so the filter moved there.';
          }
        }
      }
      this.message.set((this.file ? 'Saved with the new picture.' : 'Saved.') + note);
      this.clear();
      await this.load();
    } catch (e) {
      this.message.set('');
      this.error.set(describeError(e)); // for example: "Unknown team: Nope Racing"
    } finally {
      this.busy.set(false);
    }
  }

  async remove(row: any) {
    if (!auth.isAdmin() || !confirm('Delete ' + row.name + '?')) return;
    try {
      await data.delete('/' + this.kind + '/' + row.id);
      this.page = 1;
      this.message.set('Deleted.');
      this.clear();
      await this.load();
    } catch (e) {
      this.message.set('');
      this.error.set(describeError(e)); // for example: this circuit is used by races
    }
  }
}
