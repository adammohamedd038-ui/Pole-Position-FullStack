import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Pagination } from '../../shared/pagination/pagination';
import { ServerList } from '../../core/data/list';
import { loadFilters } from '../../core/data/meta';
import { Driver } from '../../core/data/models';

@Component({
  selector: 'app-drivers',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, RouterLink, Pagination],
  templateUrl: './drivers.html',
  styleUrl: './drivers.css',
})
export class Drivers implements OnInit {
  search = '';
  team = '';
  country = '';
  page = 1;
  size = 6;
  teams = signal<string[]>([]);
  countries = signal<string[]>([]);
  list = new ServerList<Driver>('/drivers'); // the backend does the search, filters and paging

  ngOnInit() {
    this.load();
    loadFilters()
      .then((f) => {
        this.teams.set(f.teams);
        this.countries.set(f.driverCountries);
      })
      .catch(() => {}); // the filter menus stay empty, the list still works
  }

  private query() {
    return { page: this.page, size: this.size, q: this.search.trim(), team: this.team, country: this.country };
  }

  load() {
    return this.list.load(this.query());
  }

  searchSoon() {
    this.list.loadSoon(this.query());
  }
}
