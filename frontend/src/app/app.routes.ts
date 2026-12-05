import { Routes } from '@angular/router';
import { adminGuard } from './core/auth.service';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./store/store-layout').then((m) => m.StoreLayout),
    children: [
      { path: '', loadComponent: () => import('./store/tyres.page').then((m) => m.TyresPage), title: 'Tyres | Express Services Auto Care Westlands' },
      { path: 'product/:id', loadComponent: () => import('./store/product.page').then((m) => m.ProductPage) },
      { path: 'parts', loadComponent: () => import('./store/parts.page').then((m) => m.PartsPage), title: 'Spare parts | Express Services Auto Care Westlands' },
      { path: 'services', loadComponent: () => import('./store/services.page').then((m) => m.ServicesPage), title: 'Workshop services | Express Services Auto Care Westlands' },
      { path: 'cart', loadComponent: () => import('./store/checkout.page').then((m) => m.CheckoutPage), title: 'Cart & checkout | Express Services Auto Care Westlands' },
      { path: 'track', loadComponent: () => import('./store/track.page').then((m) => m.TrackPage), title: 'Track | Express Services Auto Care Westlands' },
    ],
  },
  { path: 'admin/login', loadComponent: () => import('./admin/login.page').then((m) => m.LoginPage), title: 'Staff login' },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () => import('./admin/admin-layout').then((m) => m.AdminLayout),
    children: [
      { path: '', loadComponent: () => import('./admin/dashboard.page').then((m) => m.DashboardPage), title: 'Dashboard' },
      { path: 'orders', loadComponent: () => import('./admin/orders.page').then((m) => m.OrdersPage), title: 'Orders & quotes' },
      { path: 'inventory', loadComponent: () => import('./admin/inventory.page').then((m) => m.InventoryPage), title: 'Inventory' },
      { path: 'workshop', loadComponent: () => import('./admin/workshop.page').then((m) => m.WorkshopPage), title: 'Workshop' },
      { path: 'imports', loadComponent: () => import('./admin/imports.page').then((m) => m.ImportsPage), title: 'Imports' },
      { path: 'customers', loadComponent: () => import('./admin/customers.page').then((m) => m.CustomersPage), title: 'Customers' },
      { path: 'finance', loadComponent: () => import('./admin/finance.page').then((m) => m.FinancePage), title: 'Finance' },
      { path: 'reports', loadComponent: () => import('./admin/reports.page').then((m) => m.ReportsPage), title: 'Reports' },
    ],
  },
  { path: '**', redirectTo: '' },
];
