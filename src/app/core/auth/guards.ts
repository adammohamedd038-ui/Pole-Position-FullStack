// A guard runs before opening a page: true = open it, otherwise redirect.
// (The backend checks the role again on every request, this only saves the user a useless page.)
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { auth } from './auth';

export function loginGuard() {
  return auth.user ? true : inject(Router).createUrlTree(['/login']);
}

export function staffGuard() {
  return auth.isStaff() ? true : inject(Router).createUrlTree(['/login']);
}
