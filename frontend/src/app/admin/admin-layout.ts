import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../core/auth.service';

@Component({
  selector: 'admin-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="min-h-screen bg-panel lg:grid lg:grid-cols-[220px_1fr]">
      <aside class="bg-asphalt text-slate-300 lg:sticky lg:top-0 lg:h-screen">
        <div class="flex items-center justify-between px-4 py-4 lg:block">
          <a routerLink="/admin" class="display text-2xl leading-none text-white">Express Services <span class="text-orange-400">Admin</span></a>
          <div class="flex gap-3 text-sm lg:hidden"><a routerLink="/" class="hover:text-white">Shop</a><button (click)="logout()" class="hover:text-white">Log out</button></div>
        </div>
        <nav class="flex gap-1 overflow-x-auto px-2 pb-3 text-sm lg:flex-col lg:overflow-visible">
          @for (l of links; track l.path) {
            <a [routerLink]="l.path" routerLinkActive="!bg-asphalt-2 !text-orange-300" [routerLinkActiveOptions]="{ exact: l.path === '/admin' }" class="shrink-0 rounded-md px-3 py-2 font-medium hover:text-white">{{ l.label }}</a>
          }
        </nav>
        <div class="hidden px-4 pt-6 text-sm lg:block">
          <p class="text-slate-500">Signed in as {{ auth.user()?.username }}</p>
          <a routerLink="/" class="mt-2 block hover:text-white">View shop</a>
          <a href="/django-admin/" class="mt-1 block hover:text-white">Django admin</a>
          <button (click)="logout()" class="mt-1 hover:text-white">Log out</button>
        </div>
      </aside>
      <main class="min-w-0 px-4 py-6 sm:px-6"><router-outlet /></main>
    </div>
  `,
})
export class AdminLayout {
  auth = inject(Auth);
  private router = inject(Router);
  links = [
    { path: '/admin', label: 'Dashboard' },
    { path: '/admin/orders', label: 'Orders & quotes' },
    { path: '/admin/workshop', label: 'Workshop' },
    { path: '/admin/inventory', label: 'Inventory' },
    { path: '/admin/imports', label: 'Imports' },
    { path: '/admin/customers', label: 'Customers' },
    { path: '/admin/finance', label: 'Finance' },
    { path: '/admin/reports', label: 'Reports' },
  ];
  constructor() {
    this.auth.loadMe();
  }
  logout() {
    this.auth.logout();
    this.router.navigateByUrl('/admin/login');
  }
}
