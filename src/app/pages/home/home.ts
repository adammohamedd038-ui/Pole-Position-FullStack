import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Standings } from './standings/standings';

@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterLink, Standings],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {}
