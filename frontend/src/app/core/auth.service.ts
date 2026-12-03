import { HttpInterceptorFn } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { tap } from 'rxjs';
import { Api } from './api.service';

const KEY = 'westlands.token';

function read(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

@Injectable({ providedIn: 'root' })
export class Auth {
  private api = inject(Api);
  readonly token = signal<string | null>(read());
  readonly user = signal<any>(null);
  readonly loggedIn = computed(() => !!this.token());

  login(username: string, password: string) {
    return this.api.post<{ token: string }>('auth/login/', { username, password }).pipe(
      tap((r) => {
        this.token.set(r.token);
        try { localStorage.setItem(KEY, r.token); } catch {}
      }),
    );
  }
  loadMe() {
    if (this.token()) this.api.get('auth/me/').subscribe({ next: (u) => this.user.set(u), error: () => this.logout() });
  }
  logout() {
    this.token.set(null);
    this.user.set(null);
    try { localStorage.removeItem(KEY); } catch {}
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(Auth).token();
  return next(token ? req.clone({ setHeaders: { Authorization: `Token ${token}` } }) : req);
};

export const adminGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  return auth.loggedIn() ? true : inject(Router).parseUrl('/admin/login');
};
