import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', title: 'Inicio', loadComponent: () => import('./pages/home.component').then((m) => m.HomeComponent) },
  { path: 'orders', title: 'Pedidos', loadComponent: () => import('./pages/orders.component').then((m) => m.OrdersComponent) },
  { path: 'shifts', title: 'Turnos', loadComponent: () => import('./pages/shifts.component').then((m) => m.ShiftsComponent) },
  { path: 'alarms', title: 'Alarmas', loadComponent: () => import('./pages/alarms.component').then((m) => m.AlarmsComponent) },
  { path: 'audit', title: 'Auditoría', loadComponent: () => import('./pages/audit.component').then((m) => m.AuditComponent) },
  { path: '**', redirectTo: '' },
];
