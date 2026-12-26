/**
 * src/functions.ts
 * Ported from includes/functions.php
 */

import type { Request } from 'express';
import { invoices, patients } from './store.js';

export interface FlashMessage {
  type: 'success' | 'error' | 'info';
  message: string;
}

export function flashSet(req: Request, type: FlashMessage['type'], message: string): void {
  req.session.flash = { type, message };
}

export function flashGet(req: Request): FlashMessage | null {
  const flash = req.session.flash ?? null;
  if (flash) {
    delete req.session.flash;
  }
  return flash;
}

export function generatePatientCode(): string {
  let count = patients.length;
  let code = '';
  do {
    count++;
    code = `DDG-${String(1000 + count).padStart(4, '0')}`;
  } while (patients.some((p) => p.patient_code === code));
  return code;
}

export function generateInvoiceNumber(): string {
  const year = new Date().getFullYear();
  const yearCount = invoices.filter(
    (inv) => inv.created_at.getFullYear() === year
  ).length;
  return `INV-${year}-${String(yearCount + 1).padStart(4, '0')}`;
}

export function formatUgx(amount: number | string): string {
  const num = Number(amount) || 0;
  return `UGX ${Math.round(num).toLocaleString('en-US')}`;
}

export function ucfirst(str: string): string {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}
