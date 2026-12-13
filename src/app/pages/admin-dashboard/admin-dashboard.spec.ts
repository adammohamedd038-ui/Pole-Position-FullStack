import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { auth } from '../../core/auth/auth';
import { AdminDashboard } from './admin-dashboard';

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const dashboard = {
  totals: { drivers: 22, teams: 11, races: 47, circuits: 24, users: 3 },
  races: { completed: 20, upcoming: 27 },
  teamPoints: [{ name: 'Ferrari', points: 300 }],
  recentRaces: [],
  recentActivity: [],
};

// The fake backend answers the two calls this page makes.
function serve(job: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const path = url.pathname.replace('/api/v1', '');
    if (path === '/auth/login') {
      const body = JSON.parse(String(init?.body || '{}'));
      const role = body.email.startsWith('admin') ? 'admin' : 'staff';
      return reply({ accessToken: 'token', user: { id: 1, name: 'Demo ' + role, email: body.email, role } });
    }
    if (path === '/dashboard') return reply(dashboard);
    if (path === '/dashboard/jobs/race-reminders') return reply(job);
    return reply({ error: { message: 'Not found' } }, 404);
  });
}

const jobWithMailProblem = {
  job: 'race-reminders',
  result: {
    races: 1,
    race: 'Monza Grand Prix',
    raceDate: '2026-12-18',
    daysLeft: 4,
    notifications: 1,
    emailsSent: 0,
    mailFailed: 1,
    mailError: 'connect ECONNREFUSED 127.0.0.1:2599',
    mode: 'demo',
    recipients: 3,
    skipped: 0,
    mailConfigured: true,
  },
};

describe('AdminDashboard', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await auth.logout();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('shows the counts the API reports', async () => {
    serve(jobWithMailProblem);
    await auth.login('admin@pole.test', 'Admin123!');
    const fixture = TestBed.createComponent(AdminDashboard);
    fixture.detectChanges();
    // The page loads its numbers in ngAfterViewInit, so let that promise settle.
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('22');
    expect(text).toContain('Drivers');
    expect(text).toContain('Background Jobs');
  });

  it('says which race the reminder picked and why an email failed', async () => {
    serve(jobWithMailProblem);
    await auth.login('admin@pole.test', 'Admin123!');
    const fixture = TestBed.createComponent(AdminDashboard);
    fixture.detectChanges();
    await fixture.whenStable();

    await (fixture.componentInstance as AdminDashboard).runReminders();
    const line = (fixture.componentInstance as AdminDashboard).jobResult();
    expect(line).toContain('1 race(s) in 4 days');
    expect(line).toContain('email problem: connect ECONNREFUSED 127.0.0.1:2599');
  });

  it('reports a clean send without an error', async () => {
    serve({ job: 'race-reminders', result: { ...jobWithMailProblem.result, emailsSent: 1, mailFailed: 0, mailError: null } });
    await auth.login('admin@pole.test', 'Admin123!');
    const fixture = TestBed.createComponent(AdminDashboard);
    fixture.detectChanges();
    await fixture.whenStable();

    await (fixture.componentInstance as AdminDashboard).runReminders();
    const line = (fixture.componentInstance as AdminDashboard).jobResult();
    expect(line).toContain('1 email(s) sent to the demo inbox only');
    expect(line).not.toContain('email problem');
  });

  it('hides the job panel from a staff account', async () => {
    serve(jobWithMailProblem);
    await auth.login('staff@pole.test', 'Staff123!');
    const fixture = TestBed.createComponent(AdminDashboard);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Background Jobs');
  });
});
