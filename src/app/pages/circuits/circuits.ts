import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Pagination } from '../../shared/pagination/pagination';
import { ServerList } from '../../core/data/list';
import { loadFilters } from '../../core/data/meta';
import { api } from '../../core/api';
import { Circuit, Season } from '../../core/data/models';

@Component({
  selector: 'app-circuits',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, RouterLink, Pagination],
  templateUrl: './circuits.html',
  styleUrl: './circuits.css',
})
export class Circuits implements OnInit {
  search = '';
  country = '';
  type = '';
  season: number | '' = ''; // '' = every season, which is what the page showed before
  page = 1;
  size = 6;
  seasons = signal<number[]>([]);
  countries = signal<string[]>([]);
  types = signal<string[]>([]);
  list = new ServerList<Circuit>('/circuits');

  async ngOnInit() {
    await this.loadSeasons();
    this.loadSeasonFilters();
    this.load();
  }

  private async loadSeasons() {
    try {
      const rows = await api.get<Season[]>('/seasons');
      this.seasons.set(rows.map((row) => row.year).sort((a, b) => a - b));
    } catch {
      // no season menu; the list still works for every season
    }
  }

  // Country and Type belong to the chosen season: only what that season races at is offered.
  private loadSeasonFilters() {
    loadFilters(this.season === '' ? undefined : this.season)
      .then((f) => {
        this.countries.set(f.circuitCountries);
        this.types.set(f.circuitTypes);
      })
      .catch(() => {});
  }

  seasonChanged() {
    this.page = 1;
    this.country = '';
    this.type = '';
    this.loadSeasonFilters();
    this.load();
  }

  private query() {
    return {
      page: this.page,
      size: this.size,
      q: this.search.trim(),
      country: this.country,
      type: this.type,
      season: this.season === '' ? undefined : this.season,
    };
  }

  load() {
    return this.list.load(this.query());
  }

  searchSoon() {
    this.list.loadSoon(this.query());
  }
}
