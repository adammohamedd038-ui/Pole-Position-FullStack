import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { api, ApiError, describeError } from '../../core/api';
import { auth } from '../../core/auth/auth';
import { Circuit, Page, Race } from '../../core/data/models';
import { Comments } from '../../shared/comments/comments';

@Component({
  selector: 'app-circuit-details',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterLink, Comments, DatePipe],
  templateUrl: './circuit-details.html',
  styleUrl: './circuit-details.css',
})
export class CircuitDetails implements OnInit {
  auth = auth;
  // Read the id from the address, e.g. /circuits/4
  id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  circuit = signal<Circuit | null>(null);
  races = signal<Race[]>([]);
  state = signal<'loading' | 'ready' | 'missing' | 'error'>('loading');
  error = signal('');

  async ngOnInit() {
    try {
      const circuit = await api.get<Circuit>('/circuits/' + this.id);
      const races = await api.get<Page<Race>>('/races', { circuit: circuit.name, size: 100 });
      this.circuit.set(circuit);
      this.races.set(races.data);
      this.state.set('ready');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 400)) {
        this.state.set('missing');
      } else {
        this.error.set(describeError(e));
        this.state.set('error');
      }
    }
  }
}
