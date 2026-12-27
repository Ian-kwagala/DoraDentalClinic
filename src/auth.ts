/**
 * src/auth.ts
 * -----------------------------------------------------------------------
 * Authentication and authorization helpers (ported from includes/auth.php).
 *
 *  - attemptLogin   → checks an email/password pair against the store
 *  - logInUser      → starts a fresh session for a verified user
 *  - logOutUser     → destroys the session and its cookie
 *  - requireLogin   → Express middleware: must be signed in
 *  - requireRole    → Express middleware: must be signed in AND have a role
 */

import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { BASE_URL, type StaffRole } from './constants.js';
import { flashSet, type FlashMessage } from './functions.js';
import { findActiveUserByEmail } from './store.js';

/**
 * The subset of a user record kept in the session. Deliberately excludes
 * the password hash so it is never stored in session data.
 */
export interface SessionUser {
  id: number;
  full_name: string;
  email: string;
  role: StaffRole;
}

// Tell TypeScript which custom fields we store on `req.session`.
declare module 'express-session' {
  interface SessionData {
    user?: SessionUser;
    flash?: FlashMessage;
  }
}

/**
 * Verifies login credentials.
 * Returns the session-safe user on success, or null on any failure. The
 * caller shows one generic error for every failure case so attackers
 * can't tell which emails exist.
 */
export async function attemptLogin(
  email: string,
  password: string
): Promise<SessionUser | null> {
  const user = findActiveUserByEmail(email);
  if (!user) {
    return null; // unknown or soft-deleted account
  }
  if (user.is_active !== 1) {
    return null; // account disabled by an admin
  }
  const matches = await bcrypt.compare(password, user.password_hash);
  if (!matches) {
    return null; // wrong password
  }
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
  };
}

/**
 * Signs a verified user in.
 * The session ID is regenerated first to prevent session-fixation attacks
 * (an attacker planting a known session ID before the victim logs in).
 */
export function logInUser(req: Request, user: SessionUser): Promise<void> {
  return new Promise((resolve, reject) => {
    // Capture HTTPS status before regenerate() replaces the session object.
    const isHttps =
      req.secure || req.headers['x-forwarded-proto'] === 'https';
    req.session.regenerate((err) => {
      if (err) return reject(err);
      // Re-apply cookie flags on the new session (same rules as server.ts):
      // HTTPS → Secure + SameSite=None so it works inside the AI Studio
      // preview iframe; plain HTTP → SameSite=Lax for local development.
      if (isHttps) {
        req.session.cookie.secure = true;
        req.session.cookie.sameSite = 'none';
      } else {
        req.session.cookie.secure = false;
        req.session.cookie.sameSite = 'lax';
      }
      req.session.user = user;
      // Persist before redirecting so the next request sees the login.
      req.session.save((saveErr) => {
        if (saveErr) return reject(saveErr);
        resolve();
      });
    });
  });
}

/** Returns the signed-in user, or null if nobody is logged in. */
export function currentUser(req: Request): SessionUser | null {
  return req.session.user ?? null;
}

/** Ends the session on the server and removes the cookie from the browser. */
export function logOutUser(req: Request, res: Response): Promise<void> {
  return new Promise((resolve) => {
    req.session.destroy(() => {
      // 'connect.sid' is express-session's default cookie name.
      res.clearCookie('connect.sid');
      resolve();
    });
  });
}

/** Middleware: redirects anonymous visitors to the login page. */
export function requireLogin(req: Request, res: Response, next: NextFunction): void {
  if (!currentUser(req)) {
    res.redirect(`${BASE_URL}/auth/login.php`);
    return;
  }
  next();
}

/**
 * Middleware factory: only lets through users whose role is in
 * `allowedRoles`. Anonymous users go to login; signed-in users without
 * permission are sent back to the dashboard with an error message.
 *
 * Usage: app.get('/path', requireRole([ROLE_ADMIN]), handler)
 */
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
