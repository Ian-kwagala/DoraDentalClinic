/**
 * src/store.ts
 * -----------------------------------------------------------------------
 * In-memory data store that stands in for the MySQL database
 * (config/db.php + database/dcms_schema.sql) while the app runs in
 * AI Studio / development.
 *
 * IMPORTANT: everything here lives in process memory only — all data is
 * lost when the server restarts. Replace these arrays with real database
 * queries (see database/dcms_schema.sql) before using the system for
 * actual patient data.
 *
 * The record shapes below mirror the columns of the matching SQL tables
 * so the later switch to MySQL is mostly mechanical.
 */

import bcrypt from 'bcryptjs';
import {
  ADMIN_EMAIL,
  ADMIN_NAME,
  ADMIN_PASSWORD,
  ADMIN_PASSWORD_GENERATED,
} from './config.js';
import { ROLE_ADMIN, type StaffRole } from './constants.js';

// ---------------------------------------------------------------------------
// Record types (mirror the `users`, `patients` and `invoices` tables)
// ---------------------------------------------------------------------------

/** A staff member who can log in (table: users). */
export interface UserRecord {
  id: number;
  full_name: string;
  email: string;
  /** bcrypt hash — the plain-text password is never stored. */
  password_hash: string;
  role: StaffRole;
  /** 1 = may log in, 0 = account disabled by an admin. */
  is_active: number;
  created_at: Date;
  updated_at: Date | null;
  /** Soft-delete marker: non-null means the account was removed. */
  deleted_at: Date | null;
}

/** Minimal patient record (table: patients). Expanded in Phase 1. */
export interface PatientRecord {
  id: number;
  /** Human-friendly ID shown to staff, e.g. "DDG-1001". */
  patient_code: string;
  first_name: string;
  last_name: string;
  created_at: Date;
  deleted_at: Date | null;
}

/** Minimal invoice record (table: invoices). Expanded in the billing phase. */
export interface InvoiceRecord {
  id: number;
  /** Format: INV-<year>-<sequence>, e.g. "INV-2026-0001". */
  invoice_number: string;
  patient_id: number;
  /** Amount owed, in Ugandan shillings (UGX). */
  total_due: number;
  status: 'draft' | 'issued' | 'partial' | 'paid' | 'overdue';
  created_at: Date;
}

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

/** Auto-increment counter for user IDs (like AUTO_INCREMENT in MySQL). */
let nextUserId = 1;

/**
 * All staff accounts. Seeded with the initial administrator, whose
 * credentials come from the environment (see src/config.ts) rather than
 * being hard-coded here.
 */
export const users: UserRecord[] = [
  {
    id: nextUserId++,
    full_name: ADMIN_NAME,
    email: ADMIN_EMAIL,
    password_hash: bcrypt.hashSync(ADMIN_PASSWORD, 10),
    role: ROLE_ADMIN,
    is_active: 1,
    created_at: new Date(),
    updated_at: null,
    deleted_at: null,
  },
];

// When no ADMIN_PASSWORD was configured (development only), show the
// generated password once so the developer can sign in.
if (ADMIN_PASSWORD_GENERATED) {
  console.warn(
    `[store] No ADMIN_PASSWORD set. Generated a one-time admin password for this run:\n` +
      `        email:    ${ADMIN_EMAIL}\n` +
      `        password: ${ADMIN_PASSWORD}\n` +
      `        Set ADMIN_PASSWORD in .env to keep a stable password.`
  );
}

/** All patients (empty until Phase 1 — Patient Management — is built). */
export const patients: PatientRecord[] = [];

/** All invoices (empty until the billing module is built). */
export const invoices: InvoiceRecord[] = [];

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/**
 * Finds a user who has NOT been soft-deleted. Used by login, so removed
 * accounts can no longer sign in. Email matching is case-insensitive.
 */
export function findActiveUserByEmail(email: string): UserRecord | undefined {
  const normalized = email.trim().toLowerCase();
  return users.find(
    (u) => u.email.toLowerCase() === normalized && u.deleted_at === null
  );
}

/**
 * Finds any user with this email, including soft-deleted ones. Used when
 * registering staff so an email can never be reused (matches the UNIQUE
 * constraint on users.email in the SQL schema).
 */
export function findUserByEmail(email: string): UserRecord | undefined {
  const normalized = email.trim().toLowerCase();
  return users.find((u) => u.email.toLowerCase() === normalized);
}

/**
 * Inserts a new staff account. The caller must hash the password first —
 * this function never sees plain-text passwords.
 */
export function createUser(params: {
  fullName: string;
  email: string;
  passwordHash: string;
  role: StaffRole;
}): UserRecord {
  const record: UserRecord = {
    id: nextUserId++,
    full_name: params.fullName,
    email: params.email,
    password_hash: params.passwordHash,
    role: params.role,
    is_active: 1,
    created_at: new Date(),
    updated_at: null,
    deleted_at: null,
  };
  users.push(record);
  return record;
}
