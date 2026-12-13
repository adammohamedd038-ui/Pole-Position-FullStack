import { ChangeDetectionStrategy, AfterViewInit, Component, computed, ElementRef, OnDestroy, signal, ViewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import Chart from 'chart.js/auto';
import { api, describeError } from '../../core/api';
import { auth } from '../../core/auth/auth';
import { raceStatus } from '../../core/data/utils';

interface JobResult {
  races: number;
  race?: string | null;
  raceDate?: string | null;
  daysLeft?: number | null;
  notifications: number;
  recipients: number;
  emailsSent: number;
  skipped: number;
  mailConfigured: boolean;
  mailFailed?: number;
  mailError?: string | null;
  mode: 'off' | 'demo' | 'all';
}

interface DashboardData {
  totals: { drivers: number; teams: number; races: number; circuits: number; users: number };
  races: { completed: number; upcoming: number };
  teamPoints: { name: string; points: number }[];
  recentRaces: { id: number; round: number; name: string; circuit: string; date: string }[];
  usersByRole: Record<string, number>;
  recentActivity: { text: string; createdAt: string; user: string | null }[];
}

@Component({
  selector: 'app-admin-dashboard',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [DatePipe, RouterLink],
  templateUrl: './admin-dashboard.html',
  styleUrl: './admin-dashboard.css',
})
export class AdminDashboard implements AfterViewInit, OnDestroy {
  auth = auth;
  status = raceStatus;
  data = signal<DashboardData | null>(null);
  error = signal('');
  jobBusy = signal(false);
  jobResult = signal('');

  stats = computed(() => {
    const totals = this.data()?.totals;
    return [
      { icon: '🏎️', value: totals?.drivers ?? 0, title: 'Drivers' },
      { icon: '🛠️', value: totals?.teams ?? 0, title: 'Teams' },
      { icon: '🏁', value: totals?.races ?? 0, title: 'Races' },
      { icon: '📍', value: totals?.circuits ?? 0, title: 'Circuits' },
    ];
  });
  completed = computed(() => this.data()?.races.completed ?? 0);
  upcoming = computed(() => this.data()?.races.upcoming ?? 0);

  // @ViewChild gets the <canvas> elements from the HTML
  @ViewChild('raceChart') raceCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('teamChart') teamCanvas!: ElementRef<HTMLCanvasElement>;
  private charts: Chart[] = [];
  private destroyed = false;

  // Runs after the HTML is ready: download the numbers from the backend, then draw
  async ngAfterViewInit() {
    try {
      const data = await api.get<DashboardData>('/dashboard');
      if (this.destroyed) return;
      this.data.set(data);
      this.draw(data);
    } catch (e) {
      this.error.set(describeError(e));
    }
  }

  private draw(data: DashboardData) {
    if (!this.raceCanvas.nativeElement.getContext?.('2d')) return;
    Chart.defaults.color = '#f5f5f5';

    this.charts.push(
      new Chart(this.raceCanvas.nativeElement, {
        type: 'doughnut',
        data: {
          labels: ['Completed', 'Upcoming'],
          datasets: [{ data: [data.races.completed, data.races.upcoming], backgroundColor: ['#e10600', '#facc15'] }],
        },
        options: { maintainAspectRatio: false },
      }),
      new Chart(this.teamCanvas.nativeElement, {
        type: 'bar',
        data: {
          labels: data.teamPoints.map((t) => t.name),
          datasets: [{ label: 'Constructor points', data: data.teamPoints.map((t) => t.points), backgroundColor: '#e10600' }],
        },
        options: { maintainAspectRatio: false, indexAxis: 'y' },
      }),
    );
  }

  // Runs the scheduled reminder job now, so it can be shown without waiting for 08:00 UTC.
  async runReminders() {
    this.jobBusy.set(true);
    this.jobResult.set('');
    try {
      const answer = await api.post<{ job: string; result: JobResult }>('/dashboard/jobs/race-reminders');
      const r = answer.result;
      const mail =
        r.mode === 'off'
          ? 'mail mode is off, so no email was sent'
          : r.mailError
            ? `email problem: ${r.mailError}`
            : r.mode === 'demo'
              ? `${r.emailsSent} email(s) sent to the demo inbox only`
              : `${r.emailsSent} email(s) sent to active users`;
      const when =
        r.daysLeft === null || r.daysLeft === undefined
          ? ''
          : r.daysLeft === 0
            ? ' today'
            : r.daysLeft === 1
              ? ' tomorrow'
              : ` in ${r.daysLeft} days`;
      const which = r.races === 0 ? 'No upcoming race found' : `${r.races} race(s)${when}`;
      this.jobResult.set(`${which} · ${r.notifications} new live notice(s) · ${mail}`);
    } catch (e) {
      this.jobResult.set(describeError(e));
    } finally {
      this.jobBusy.set(false);
    }
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.charts.forEach((chart) => chart.destroy());
  }
}
