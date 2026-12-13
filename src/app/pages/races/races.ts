import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Pagination } from '../../shared/pagination/pagination';
import { ServerList } from '../../core/data/list';
import { loadFilters } from '../../core/data/meta';
import { api } from '../../core/api';
import { Race, Season } from '../../core/data/models';
import { raceStatus } from '../../core/data/utils';

@Component({
  selector: 'app-races',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, RouterLink, Pagination, DatePipe],
  templateUrl: './races.html',
  styleUrl: './races.css',
})
export class Races implements OnInit {
  search = '';
  status = '';
  location = '';
  season: number | null = null; // null until the seasons arrive; the API then uses the current season
  page = 1;
  size = 6;
  seasons = signal<number[]>([]);
  locations = signal<string[]>([]);
  list = new ServerList<Race>('/races');
  getStatus = raceStatus;

  async ngOnInit() {
    await this.loadSeasons();
    this.loadLocations();
    this.load();
  }

  // The menu is the seasons table, and the page opens on the current season
  // (isCurrent), which is the season the API showed before this filter existed.
  private async loadSeasons() {
    try {
      const rows = await api.get<Season[]>('/seasons');
      this.seasons.set(rows.map((row) => row.year).sort((a, b) => a - b));
      const current = rows.find((row) => Number(row.isCurrent) === 1) ?? rows[0];
      if (current) this.season = current.year;
    } catch {
      // no menu; the API still answers for the current season
    }
  }

  // The Location menu belongs to the season, so it is fetched again when the season changes.
  private loadLocations() {
    loadFilters(this.season ?? undefined)
      .then((f) => this.locations.set(f.raceLocations))
      .catch(() => {});
  }

  seasonChanged() {
    this.page = 1;
    this.location = '';
    this.loadLocations();
    this.load();
  }

  private query() {
    return {
      page: this.page,
      size: this.size,
      q: this.search.trim(),
      status: this.status,
      location: this.location,
      season: this.season ?? undefined,
    };
  }

  load() {
    return this.list.load(this.query());
  }

  searchSoon() {
    this.list.loadSoon(this.query());
  }
}
