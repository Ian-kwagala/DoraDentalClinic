/**
 * src/store.ts
 * In-memory database store replacing MySQL/PDO (config/db.php + database/dcms_schema.sql).
 * Pre-seeded with the initial admin account from database/seed_admin1.php.
 */

import bcrypt from 'bcryptjs';
import { ROLE_ADMIN, type StaffRole } from './constants.js';

export interface UserRecord {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: StaffRole;
  is_active: number;
  created_at: Date;
  updated_at: Date | null;
  deleted_at: Date | null;
}

export interface PatientRecord {
  id: number;
  patient_code: string;
  first_name: string;
  last_name: string;
  created_at: Date;
  deleted_at: Date | null;
}

export interface InvoiceRecord {
  id: number;
  invoice_number: string;
  patient_id: number;
  total_due: number;
  status: 'draft' | 'issued' | 'partial' | 'paid' | 'overdue';
  created_at: Date;
}

// MOCKED — in-memory store (ephemeral in AI Studio runtime)
let nextUserId = 1;

export const users: UserRecord[] = [
  {
    id: nextUserId++,
    full_name: 'Dr. Dora',
    email: 'dora@doradentalgem.com',
    password_hash: bcrypt.hashSync('123', 10),
    role: ROLE_ADMIN,
    is_active: 1,
    created_at: new Date(),
    updated_at: null,
    deleted_at: null,
  },
];

export const patients: PatientRecord[] = [];
export const invoices: InvoiceRecord[] = [];

export function findActiveUserByEmail(email: string): UserRecord | undefined {
  const normalized = email.trim().toLowerCase();
  return users.find(
    (u) => u.email.toLowerCase() === normalized && u.deleted_at === null
  );
}

export function findUserByEmail(email: string): UserRecord | undefined {
  const normalized = email.trim().toLowerCase();
  return users.find((u) => u.email.toLowerCase() === normalized);
}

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
