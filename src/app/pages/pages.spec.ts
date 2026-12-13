import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { auth } from '../core/auth/auth';
import { staffGuard } from '../core/auth/guards';
import { DriverDetails } from './driver-details/driver-details';
import { Drivers } from './drivers/drivers';
import { Signup } from './signup/signup';

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

// Fake backend: the key is the path after /api/v1. Unknown paths answer 404.
function serve(routes: Record<string, unknown>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
    const path = new URL(String(input)).pathname.replace('/api/v1', '');
    return path in routes ? reply(routes[path]) : reply({ error: { message: 'Not found' } }, 404);
  });
}

function create<T>(component: Type<T>) {
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  return fixture;
}

function fakeRoute(id: string) {
  return { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id }) } } };
}

const drivers = Array.from({ length: 6 }, (_, i) => ({
  id: i + 1, name: 'Driver ' + (i + 1), number: i + 10, team: 'Ferrari', teamId: 3, country: 'Italy', points: 100 - i,
}));
const filters = { teams: ['Ferrari'], driverCountries: ['Italy'], teamCountries: [], raceLocations: [], circuitCountries: [], circuitTypes: [] };

describe('Pages', () => {
  beforeEach(async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    await auth.logout();
    vi.restoreAllMocks();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => vi.restoreAllMocks());

  it('shows the drivers that the backend sends', async () => {
    serve({ '/drivers': { data: drivers, page: 1, size: 6, total: 22, totalPages: 4 }, '/meta/filters': filters });
    const fixture = create(Drivers);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.driver-card').length).toBe(6);
    });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('22 results');
  });

  it('sends the search text and both filters to the backend', async () => {
    const spy = serve({ '/drivers': { data: [], page: 1, size: 6, total: 0, totalPages: 0 }, '/meta/filters': filters });
    const page = create(Drivers).componentInstance;
    page.search = 'norris';
    page.team = 'McLaren';
    page.country = 'United Kingdom';
    await page.load();
    const url = String(spy.mock.calls[spy.mock.calls.length - 1][0]);
    expect(url).toContain('q=norris');
    expect(url).toContain('team=McLaren');
    expect(url).toContain('country=United+Kingdom');
  });

  it('shows the driver of the id', async () => {
    serve({
      '/drivers/4': drivers[3],
      '/standings': { drivers: [{ position: 7, id: 4, name: 'Driver 4', points: 97 }], teams: [] },
      '/comments': [],
    });
    TestBed.overrideProvider(ActivatedRoute, fakeRoute('4'));
    const fixture = create(DriverDetails);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Driver 4');
    });
  });

  it('shows a message for a wrong id', async () => {
    serve({});
    TestBed.overrideProvider(ActivatedRoute, fakeRoute('999'));
    const fixture = create(DriverDetails);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Driver not found');
    });
  });

  it('does not sign up when passwords differ', async () => {
    const spy = serve({});
    const page = create(Signup).componentInstance;
    page.password = 'Password1';
    page.confirm = 'Password2';
    await page.submit();
    expect(spy).not.toHaveBeenCalled();
    expect(auth.user).toBeNull();
  });

  it('blocks visitors from staff pages', () => {
    expect(TestBed.runInInjectionContext(() => staffGuard())).not.toBe(true);
  });

  it('lets staff open staff pages', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) =>
      String(input).includes('/auth/login')
        ? reply({ accessToken: 't', user: { id: 2, name: 'Demo Staff', email: 'staff@pole.test', role: 'staff' } })
        : reply({ drivers: [], teams: [] }),
    );
    await auth.login('staff@pole.test', 'Staff123!');
    expect(TestBed.runInInjectionContext(() => staffGuard())).toBe(true);
  });
});
