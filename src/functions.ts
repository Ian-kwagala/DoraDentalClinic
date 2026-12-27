/**
 * src/functions.ts
 * -----------------------------------------------------------------------
 * Small shared helpers (ported from includes/functions.php):
 *  - flash messages (one-time success/error banners across a redirect)
 *  - ID generators for patients and invoices
 *  - formatting helpers used by the EJS templates
 */

import type { Request } from 'express';
import { invoices, patients } from './store.js';

// ---------------------------------------------------------------------------
// Flash messages
// ---------------------------------------------------------------------------

/** A one-time message shown on the next page the user sees. */
export interface FlashMessage {
  type: 'success' | 'error' | 'info';
  message: string;
}

/** Stores a flash message in the session (typically right before a redirect). */
export function flashSet(req: Request, type: FlashMessage['type'], message: string): void {
  req.session.flash = { type, message };
}

/**
 * Reads and removes the flash message, so it is displayed only once.
 * Returns null when there is nothing to show.
 */
export function flashGet(req: Request): FlashMessage | null {
  const flash = req.session.flash ?? null;
  if (flash) {
    delete req.session.flash;
  }
  return flash;
}

// ---------------------------------------------------------------------------
// ID generators
// ---------------------------------------------------------------------------

/**
 * Generates the next unused patient code, e.g. "DDG-1001".
 * Starts from the current patient count and keeps incrementing until the
 * code is free, so gaps left by deleted records don't cause duplicates.
 */
export function generatePatientCode(): string {
  let count = patients.length;
  let code = '';
  do {
    count++;
    code = `DDG-${String(1000 + count).padStart(4, '0')}`;
  } while (patients.some((p) => p.patient_code === code));
  return code;
}

/**
 * Generates the next invoice number for the current year, e.g.
 * "INV-2026-0001". Numbering restarts at 0001 every January.
 */
export function generateInvoiceNumber(): string {
  const year = new Date().getFullYear();
  const yearCount = invoices.filter(
    (inv) => inv.created_at.getFullYear() === year
  ).length;
  return `INV-${year}-${String(yearCount + 1).padStart(4, '0')}`;
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

/**
 * Formats an amount as Ugandan shillings, e.g. 150000 → "UGX 150,000".
 * UGX has no minor unit in everyday use, so values are rounded.
 */
export function formatUgx(amount: number | string): string {
  const num = Number(amount) || 0;
  return `UGX ${Math.round(num).toLocaleString('en-US')}`;
}

/** Capitalizes the first letter (PHP's ucfirst), e.g. "dentist" → "Dentist". */
export function ucfirst(str: string): string {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}
