import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { apiError } from '../core/api.service';
import { Auth } from '../core/auth.service';

@Component({
  selector: 'login-page',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="grid min-h-screen place-items-center bg-asphalt px-4">
      <form class="w-full max-w-sm rounded-xl bg-white p-6" (submit)="$event.preventDefault(); submit()">
        <p class="display text-2xl font-extrabold">Staff login</p>
        <p class="text-sm text-slate-500">Express Services Auto Care Westlands management</p>
        <label class="field mt-5">Username<input class="input" name="u" [(ngModel)]="u" autocomplete="username" /></label>
        <label class="field mt-3">Password<input type="password" class="input" name="p" [(ngModel)]="p" autocomplete="current-password" /></label>
        @if (error()) { <p class="mt-3 text-sm text-brake">{{ error() }}</p> }
        <button class="btn-primary mt-5 w-full" [disabled]="busy()">Sign in</button>
        <a routerLink="/" class="mt-4 block text-center text-sm text-slate-500 hover:underline">Back to the shop</a>
      </form>
    </div>
  `,
})
export class LoginPage {
  private auth = inject(Auth);
  private router = inject(Router);
  u = '';
  p = '';
  busy = signal(false);
  error = signal('');
  submit() {
    this.busy.set(true);
    this.auth.login(this.u, this.p).subscribe({
      next: () => this.router.navigateByUrl('/admin'),
      error: (e) => { this.busy.set(false); this.error.set(e.status === 400 ? 'Wrong username or password' : apiError(e)); },
    });
  }
}
