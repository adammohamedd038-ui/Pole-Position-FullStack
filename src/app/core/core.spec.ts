import { vi } from 'vitest';
import { api, ApiError, describeError } from './api';
import { auth } from './auth/auth';
import { raceStatus } from './data/utils';

// A fake answer from the backend
function reply(body: unknown, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => vi.restoreAllMocks());

describe('Helpers', () => {
  it('knows if a race is completed', () => {
    expect(raceStatus('2000-01-01')).toBe('Completed');
    expect(raceStatus('2999-01-01')).toBe('Upcoming');
  });
});

describe('API client', () => {
  it('sends the filters as query parameters and skips empty ones', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply({ data: [] }));
    await api.get('/drivers', { q: 'max', page: 2, team: '' });
    const url = String(spy.mock.calls[0][0]);
    expect(url).toContain('/api/v1/drivers?');
    expect(url).toContain('q=max');
    expect(url).toContain('page=2');
    expect(url).not.toContain('team=');
  });

  it('turns an error answer into an ApiError with the backend message', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply({ error: { message: 'Driver not found' } }, 404));
    await expect(api.get('/drivers/99')).rejects.toMatchObject({ status: 404, message: 'Driver not found' });
  });

  it('shows the first validation detail as the message', () => {
    const error = new ApiError(400, 'Validation failed', [{ field: 'password', message: 'Password needs a number' }]);
    expect(describeError(error)).toBe('password: Password needs a number');
  });

  it('reports a friendly error when the server cannot be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(api.get('/drivers')).rejects.toMatchObject({ status: 0 });
  });
});

describe('Authentication', () => {
  beforeEach(async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply(null, 204));
    await auth.logout();
    vi.restoreAllMocks();
  });

  const admin = { accessToken: 'token', user: { id: 1, name: 'Demo Admin', email: 'admin@pole.test', role: 'admin' } };

  it('rejects a wrong password and nobody is logged in', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply({ error: { message: 'Invalid email or password' } }, 401));
    await expect(auth.login('admin@pole.test', 'wrong')).rejects.toBeInstanceOf(ApiError);
    expect(auth.user).toBeNull();
  });

  it('logs in the admin and uses the token for the next requests', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) =>
      String(input).includes('/auth/login') ? reply(admin) : reply({ drivers: [], teams: [] }),
    );
    await auth.login('admin@pole.test', 'Admin123!');
    expect(auth.isAdmin()).toBe(true);
    expect(auth.isStaff()).toBe(true);

    await api.get('/dashboard');
    const lastCall = spy.mock.calls[spy.mock.calls.length - 1];
    expect((lastCall[1]?.headers as Record<string, string>)['Authorization']).toBe('Bearer token');
  });

  it('a new account is a normal user', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) =>
      String(input).includes('/auth/register')
        ? reply({ accessToken: 'token', user: { id: 9, name: 'Test', email: 'new@pole.test', role: 'user' } }, 201)
        : reply({ drivers: [], teams: [] }),
    );
    await auth.signup('Test', 'new@pole.test', 'Password1');
    expect(auth.user?.role).toBe('user');
    expect(auth.isStaff()).toBe(false);
  });
});

describe('DataService and AuthService (the names Task 4 asks for)', () => {
  it('DataService sends the request through the same API client', async () => {
    const { data } = await import('./data/data.service');
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply({ data: [] }));
    await data.get('/circuits', { page: 3 });
    expect(String(spy.mock.calls[0][0])).toContain('/api/v1/circuits?page=3');
    vi.restoreAllMocks();
  });

  it('DataService uploads a picture as multipart form data', async () => {
    const { data } = await import('./data/data.service');
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply({ id: 1 }));
    const form = new FormData();
    form.append('image', new Blob(['x'], { type: 'image/png' }), 'p.png');
    await data.upload('/drivers/1/image', form);
    const [, options] = spy.mock.calls[0];
    const sent = (options ?? {}) as RequestInit;
    expect(String(spy.mock.calls[0][0])).toContain('/api/v1/drivers/1/image');
    expect(sent.method).toBe('POST');
    expect(sent.body).toBe(form);
    expect((sent.headers as Record<string, string> | undefined)?.['Content-Type']).toBeUndefined();
    vi.restoreAllMocks();
  });

  it('AuthService reports the role of the logged in user', async () => {
    const { authService } = await import('./auth/auth.service');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      reply({ accessToken: 'token', user: { id: 2, name: 'Demo Staff', email: 'staff@pole.test', role: 'staff' } }),
    );
    await authService.login('staff@pole.test', 'secret');
    expect(authService.user?.email).toBe('staff@pole.test');
    expect(authService.isStaff()).toBe(true);
    expect(authService.isAdmin()).toBe(false);
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply(null, 204));
    await authService.logout();
    expect(authService.user).toBeNull();
  });
});
