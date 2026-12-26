/**
 * src/auth.ts
 * Ported from includes/auth.php
 */

import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { BASE_URL, type StaffRole } from './constants.js';
import { flashSet, type FlashMessage } from './functions.js';
import { findActiveUserByEmail } from './store.js';

export interface SessionUser {
  id: number;
  full_name: string;
  email: string;
  role: StaffRole;
}

declare module 'express-session' {
  interface SessionData {
    user?: SessionUser;
    flash?: FlashMessage;
  }
}

export async function attemptLogin(
  email: string,
  password: string
): Promise<SessionUser | null> {
  const user = findActiveUserByEmail(email);
  if (!user) {
    return null;
  }
  if (user.is_active !== 1) {
    return null;
  }
  const matches = await bcrypt.compare(password, user.password_hash);
  if (!matches) {
    return null;
  }
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
  };
}

export function logInUser(req: Request, user: SessionUser): Promise<void> {
  return new Promise((resolve, reject) => {
    const isHttps =
      req.secure || req.headers['x-forwarded-proto'] === 'https';
    req.session.regenerate((err) => {
      if (err) return reject(err);
      if (isHttps) {
        req.session.cookie.secure = true;
        req.session.cookie.sameSite = 'none';
      } else {
        req.session.cookie.secure = false;
        req.session.cookie.sameSite = 'lax';
      }
      req.session.user = user;
      req.session.save((saveErr) => {
        if (saveErr) return reject(saveErr);
        resolve();
      });
    });
  });
}

export function currentUser(req: Request): SessionUser | null {
  return req.session.user ?? null;
}

export function logOutUser(req: Request, res: Response): Promise<void> {
  return new Promise((resolve) => {
    req.session.destroy(() => {
      res.clearCookie('connect.sid');
      resolve();
    });
  });
}

export function requireLogin(req: Request, res: Response, next: NextFunction): void {
  if (!currentUser(req)) {
    res.redirect(`${BASE_URL}/auth/login.php`);
    return;
  }
  next();
}

export function requireRole(allowedRoles: readonly StaffRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = currentUser(req);
    if (!user) {
      res.redirect(`${BASE_URL}/auth/login.php`);
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      flashSet(req, 'error', "You don't have permission to access that page.");
      res.redirect(`${BASE_URL}/reports/dashboard.php`);
      return;
    }
    next();
  };
}
