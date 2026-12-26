/**
 * src/constants.ts
 * Ported from config/constants.php and sidebar menu configuration in includes/header.php
 */

export const APP_NAME = "Dora's Dental Gem";
export const BASE_URL = '';

export const ROLE_ADMIN = 'admin' as const;
export const ROLE_DENTIST = 'dentist' as const;
export const ROLE_RECEPTIONIST = 'receptionist' as const;

export type StaffRole = typeof ROLE_ADMIN | typeof ROLE_DENTIST | typeof ROLE_RECEPTIONIST;

export const VALID_ROLES: readonly StaffRole[] = [
  ROLE_ADMIN,
  ROLE_DENTIST,
  ROLE_RECEPTIONIST,
];

export interface MenuItem {
  label: string;
  href: string;
  icon: string;
  roles: readonly StaffRole[];
}

export const MENU_ITEMS: readonly MenuItem[] = [
  { label: 'Dashboard',        href: '/reports/dashboard.php',    icon: 'layout-dashboard', roles: ['admin', 'dentist', 'receptionist'] },
  { label: 'Patients',         href: '/patients/list.php',        icon: 'users',            roles: ['admin', 'dentist', 'receptionist'] },
  { label: 'Appointments',     href: '/appointments/calendar.php',icon: 'calendar',         roles: ['admin', 'dentist', 'receptionist'] },
  { label: 'Clinical Records', href: '/clinical/dental_chart.php',icon: 'stethoscope',      roles: ['admin', 'dentist'] },
  { label: 'Billing',          href: '/billing/invoice.php',      icon: 'receipt',          roles: ['admin', 'receptionist'] },
  { label: 'Notifications',    href: '/notifications/log.php',    icon: 'bell',             roles: ['admin', 'receptionist'] },
  { label: 'Reports',          href: '/reports/dashboard.php',    icon: 'bar-chart-3',      roles: ['admin'] },
];
