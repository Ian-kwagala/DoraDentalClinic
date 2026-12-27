/**
 * src/constants.ts
 * -----------------------------------------------------------------------
 * Fixed application values that don't change between environments
 * (ported from config/constants.php and the sidebar menu that used to be
 * built in includes/header.php).
 *
 * Environment-specific settings and secrets belong in src/config.ts.
 */

/** Display name used in page titles, the sidebar and the login screen. */
export const APP_NAME = "Dora's Dental Gem";

/**
 * Prefix for every internal link and redirect. Empty when the app is served
 * from the domain root; set to e.g. '/dcms' if hosted under a sub-path.
 */
export const BASE_URL = '';

// ---------------------------------------------------------------------------
// Staff roles (match the ENUM on users.role in database/dcms_schema.sql)
// ---------------------------------------------------------------------------
export const ROLE_ADMIN = 'admin' as const;
export const ROLE_DENTIST = 'dentist' as const;
export const ROLE_RECEPTIONIST = 'receptionist' as const;

/** Union type of all valid role strings. */
export type StaffRole = typeof ROLE_ADMIN | typeof ROLE_DENTIST | typeof ROLE_RECEPTIONIST;

/** Used to validate the role submitted on the Register Staff form. */
export const VALID_ROLES: readonly StaffRole[] = [
  ROLE_ADMIN,
  ROLE_DENTIST,
  ROLE_RECEPTIONIST,
];

// ---------------------------------------------------------------------------
// Sidebar navigation
// ---------------------------------------------------------------------------

/** One entry in the sidebar menu. */
export interface MenuItem {
  /** Text shown in the sidebar; also compared with pageTitle to highlight the active link. */
  label: string;
  /** Path relative to BASE_URL. */
  href: string;
  /** Lucide icon name (https://lucide.dev/icons). */
  icon: string;
  /** Roles that can see this link. NOTE: hiding a link is cosmetic — the
   *  route itself must still be protected with requireRole() in server.ts. */
  roles: readonly StaffRole[];
}

/**
 * Sidebar menu, filtered per user in views/partials/header.ejs.
 * The .php paths are kept from the original PHP app so old bookmarks work.
 */
export const MENU_ITEMS: readonly MenuItem[] = [
  { label: 'Dashboard',        href: '/reports/dashboard.php',    icon: 'layout-dashboard', roles: ['admin', 'dentist', 'receptionist'] },
  { label: 'Patients',         href: '/patients/list.php',        icon: 'users',            roles: ['admin', 'dentist', 'receptionist'] },
  { label: 'Appointments',     href: '/appointments/calendar.php',icon: 'calendar',         roles: ['admin', 'dentist', 'receptionist'] },
  { label: 'Clinical Records', href: '/clinical/dental_chart.php',icon: 'stethoscope',      roles: ['admin', 'dentist'] },
  { label: 'Billing',          href: '/billing/invoice.php',      icon: 'receipt',          roles: ['admin', 'receptionist'] },
  { label: 'Notifications',    href: '/notifications/log.php',    icon: 'bell',             roles: ['admin', 'receptionist'] },
  // TODO: Reports currently points at the dashboard until the reports module is built.
  { label: 'Reports',          href: '/reports/dashboard.php',    icon: 'bar-chart-3',      roles: ['admin'] },
];
