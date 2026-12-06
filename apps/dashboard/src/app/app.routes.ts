import type { Routes } from '@angular/router';

const docs = () => import('./pages/docs').then((m) => m.Docs);

export const routes: Routes = [
  { path: '', loadComponent: docs, title: 'Pay Guard by Spread Apps · Payment webhooks explained in plain English' },
  { path: 'docs', loadComponent: docs, title: 'Docs · Pay Guard' },
  { path: 'dashboard', loadComponent: () => import('./dashboard/dashboard').then((m) => m.Dashboard), title: 'Dashboard · Pay Guard' },
  { path: '**', redirectTo: '' },
];
