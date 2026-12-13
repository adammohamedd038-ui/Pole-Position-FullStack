import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Pagination } from '../../shared/pagination/pagination';
import { api } from '../../core/api';
import { ServerList } from '../../core/data/list';
import { loadFilters } from '../../core/data/meta';
import { Driver, Page, Team } from '../../core/data/models';

@Component({
  selector: 'app-teams',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, RouterLink, Pagination],
  templateUrl: './teams.html',
  styleUrl: './teams.css',
})
export class Teams implements OnInit {
  search = '';
  country = '';
  page = 1;
  size = 6;
  countries = signal<string[]>([]);
  drivers = signal<Driver[]>([]); // used to show the drivers of each team card
  list = new ServerList<Team>('/teams');

  ngOnInit() {
    this.load();
    loadFilters()
      .then((f) => this.countries.set(f.teamCountries))
      .catch(() => {});
    api
      .get<Page<Driver>>('/drivers', { size: 100 })
      .then((r) => this.drivers.set(r.data))
      .catch(() => {});
  }

  private query() {
    return { page: this.page, size: this.size, q: this.search.trim(), country: this.country };
  }

  load() {
    return this.list.load(this.query());
  }

  searchSoon() {
    this.list.loadSoon(this.query());
  }

  driversOf(team: string) {
    return this.drivers().filter((d) => d.team === team).map((d) => d.name).join(', ');
  }
}
