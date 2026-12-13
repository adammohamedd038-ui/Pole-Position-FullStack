import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

// Previous / Next buttons. @Input receives data, @Output sends an event to the page.
@Component({
  selector: 'app-pagination',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (pages() > 1) {
      <nav class="pagination" aria-label="Pagination">
        <button type="button" [disabled]="page === 1" (click)="pageChange.emit(page - 1)">Previous</button>
        <span aria-live="polite">Page {{ page }} of {{ pages() }}</span>
        <button type="button" [disabled]="page === pages()" (click)="pageChange.emit(page + 1)">Next</button>
      </nav>
    }
  `,
  styles: `
    .pagination { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 16px; margin-top: 28px; }
    button { min-height: 44px; padding: 8px 18px; background: #b80500; color: #fff; border-radius: 6px; }
    button:disabled { background: #33333b; color: #c8c8ce; cursor: default; transform: none; }
  `,
})
export class Pagination {
  @Input() page = 1;
  @Input() total = 0;
  @Input() size = 6;
  @Output() pageChange = new EventEmitter<number>();

  pages() {
    return Math.max(1, Math.ceil(this.total / this.size));
  }
}
