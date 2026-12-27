/**
 * src/config.ts
 * -----------------------------------------------------------------------
 * Central place for reading and validating environment configuration.
 *
 * Every other module should import settings from here instead of reading
 * `process.env` directly, so that:
 *   - the `.env` file is loaded exactly once, before anything else runs;
 *   - missing or unsafe secrets are caught at startup (fail fast) rather
 *     than silently weakening security at runtime.
 *
 * Replaces the hard-coded values that previously lived in
 * config/constants.php, config/db.php and database/seed_admin1.php.
 */

import crypto from 'node:crypto';

// ---------------------------------------------------------------------------
// 1. Load the .env file (if present)
// ---------------------------------------------------------------------------
// Node 22 can parse .env files natively, so no `dotenv` dependency is needed.
// Values already present in the real environment are NOT overwritten, which
// lets hosting platforms inject secrets without editing the file.
try {
  process.loadEnvFile();
} catch {
  // No .env file — that's fine; we fall back to the real environment.
}

/** True when running in production (set NODE_ENV=production when deploying). */
export const IS_PRODUCTION = process.env.NODE_ENV === 'production';

/** Minimum password length, shared by the seed admin and staff registration. */
export const MIN_PASSWORD_LENGTH = 8;

/** Port the HTTP server listens on. */
export const PORT = Number(process.env.PORT) || 3000;

/**
 * Prints a fatal configuration error and stops the process.
 * Used for problems that would make the app insecure if we carried on.
 */
function fail(message: string): never {
  console.error(`\n[config] FATAL: ${message}\n`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 2. Session secret
// ---------------------------------------------------------------------------
// The secret signs the session cookie. If it changes, every user is logged
// out; if it is guessable, attackers can forge sessions.
const PLACEHOLDER_SECRETS = new Set(['', 'change-me-in-production']);
const rawSessionSecret = (process.env.SESSION_SECRET ?? '').trim();

function resolveSessionSecret(): string {
  if (!PLACEHOLDER_SECRETS.has(rawSessionSecret)) {
    if (rawSessionSecret.length < 32) {
      fail('SESSION_SECRET must be at least 32 characters long.');
    }
    return rawSessionSecret;
  }

  // Production must never run with a missing/placeholder secret.
  if (IS_PRODUCTION) {
    fail(
      'SESSION_SECRET is missing or still set to the placeholder value. ' +
        'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
    );
  }

  // Development convenience: use a temporary random secret, but warn that
  // sessions will be lost whenever the server restarts.
  console.warn(
    '[config] WARNING: SESSION_SECRET not set — using a temporary random secret. ' +
      'All users will be logged out when the server restarts. Set SESSION_SECRET in .env.'
  );
  return crypto.randomBytes(32).toString('hex');
}

export const SESSION_SECRET = resolveSessionSecret();

// ---------------------------------------------------------------------------
// 3. Initial administrator account
// ---------------------------------------------------------------------------
// The first admin is created at startup so someone can log in and register
// the rest of the staff. Credentials come from the environment instead of
// being hard-coded in source control.
export const ADMIN_NAME = (process.env.ADMIN_NAME ?? 'Dr. Dora').trim();
export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL ?? 'dora@doradentalgem.com')
  .trim()
  .toLowerCase();

function resolveAdminPassword(): { password: string; generated: boolean } {
  const provided = process.env.ADMIN_PASSWORD ?? '';

  if (provided !== '') {
    // Apply the same rule enforced on the Register Staff form.
    if (provided.length < MIN_PASSWORD_LENGTH) {
      fail(`ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
    }
    return { password: provided, generated: false };
  }

  if (IS_PRODUCTION) {
    fail('ADMIN_PASSWORD must be set in production.');
  }

  // Development: generate a strong one-off password so there is never a
  // known default credential. It is printed once at startup (see store.ts).
  return { password: crypto.randomBytes(12).toString('base64url'), generated: true };
}

const adminPassword = resolveAdminPassword();

/** Plain-text seed admin password. Only used once, to hash it at startup. */
export const ADMIN_PASSWORD = adminPassword.password;

/** True when ADMIN_PASSWORD was not supplied and a random one was generated. */
export const ADMIN_PASSWORD_GENERATED = adminPassword.generated;
