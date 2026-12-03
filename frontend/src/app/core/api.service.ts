import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Thin wrapper over the Django REST API (served under /api, proxied in development). */
@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  base = '/api';

  get<T = any>(path: string, params: Record<string, any> = {}): Observable<T> {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
    }
    return this.http.get<T>(`${this.base}/${path}`, { params: p });
  }
  post<T = any>(path: string, body: any = {}): Observable<T> {
    return this.http.post<T>(`${this.base}/${path}`, body);
  }
  patch<T = any>(path: string, body: any): Observable<T> {
    return this.http.patch<T>(`${this.base}/${path}`, body);
  }
  put<T = any>(path: string, body: any): Observable<T> {
    return this.http.put<T>(`${this.base}/${path}`, body);
  }
  delete<T = any>(path: string): Observable<T> {
    return this.http.delete<T>(`${this.base}/${path}`);
  }
}

/** Pull a readable message out of a DRF error response. */
export function apiError(e: any): string {
  const d = e?.error;
  if (!d) return 'Network error. Is the backend running?';
  if (typeof d === 'string') return d.slice(0, 200);
  if (d.detail) return d.detail;
  const first = Object.entries(d)[0];
  return first ? `${first[0]}: ${Array.isArray(first[1]) ? first[1][0] : first[1]}` : 'Something went wrong';
}
