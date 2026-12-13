import { ApplicationConfig, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { auth } from './core/auth/auth';
import { live } from './core/live/live';

// Before the first page opens: restore the login (if any) and start the live notifications.
// If the server is asleep (free hosting) we wait at most 6 seconds, then show the site anyway.
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideAppInitializer(() => {
      live.connect();
      return Promise.race([auth.restore(), new Promise<void>((resolve) => setTimeout(resolve, 6000))]);
    }),
  ],
};
