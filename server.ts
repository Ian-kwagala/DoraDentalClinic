/**
 * server.ts
 * -----------------------------------------------------------------------
 * Application entry point: an Express + EJS web server that replaces the
 * original PHP/MySQL DCMS pages. Each route below notes which PHP file it
 * replaces; the old ".php" URLs are kept so existing links still work.
 *
 * Listens on 0.0.0.0 (all interfaces) so it is reachable from AI Studio
 * and containers. Run with `npm start`.
 */

// Load and validate configuration FIRST. This reads .env and exits early
// if required secrets are missing, before any other module runs.
import { MIN_PASSWORD_LENGTH, PORT, SESSION_SECRET } from './src/config.js';

import bcrypt from 'bcryptjs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import session from 'express-session';
import {
  attemptLogin,
  currentUser,
  logInUser,
  logOutUser,
  requireLogin,
  requireRole,
} from './src/auth.js';
import {
  APP_NAME,
  BASE_URL,
  MENU_ITEMS,
  ROLE_ADMIN,
  ROLE_DENTIST,
  ROLE_RECEPTIONIST,
  VALID_ROLES,
  type StaffRole,
} from './src/constants.js';
import { flashGet, flashSet, ucfirst } from './src/functions.js';
import { createUser, findUserByEmail } from './src/store.js';

const app = express();
const HOST = '0.0.0.0';

// Paths to views/ and assets/ are resolved from the directory the server
// is started in (the project root when using `npm start`).
const ROOT_DIR = process.cwd();

// ---------------------------------------------------------------------------
// App configuration & middleware
// ---------------------------------------------------------------------------

// Trust the first proxy (AI Studio / Cloud Run) so req.secure and client
// IPs reflect the original HTTPS request, not the internal hop.
app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(ROOT_DIR, 'views'));

// Parse HTML form posts and JSON request bodies into req.body.
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Serve CSS, JS and images from /assets.
app.use('/assets', express.static(path.join(ROOT_DIR, 'assets')));

// Cookie-based sessions. The signing secret comes from src/config.ts.
// NOTE: the default MemoryStore loses sessions on restart and isn't meant
// for production — switch to a persistent store along with the database.
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,             // don't re-save unchanged sessions
    saveUninitialized: false,  // don't create sessions for anonymous visitors
    proxy: true,               // honour X-Forwarded-Proto for secure cookies
    cookie: {
      httpOnly: true,                // not readable from browser JavaScript
      maxAge: 1000 * 60 * 60 * 8,    // 8 hours ≈ one clinic shift
    },
  })
);

// Ensure session cookies work both over HTTPS (AI Studio preview iframe,
// which needs SameSite=None + Secure) and over plain local HTTP (Lax).
app.use((req, _res, next) => {
  const isHttps =
    req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    req.session.cookie.secure = true;
    req.session.cookie.sameSite = 'none';
  } else {
    req.session.cookie.secure = false;
    req.session.cookie.sameSite = 'lax';
  }
  next();
});

// Variables available in every EJS template without passing them each time.
app.use((req, res, next) => {
  res.locals.appName = APP_NAME;
  res.locals.baseUrl = BASE_URL;
  res.locals.menuItems = MENU_ITEMS;
  res.locals.user = currentUser(req);
  res.locals.ucfirst = ucfirst;
  next();
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

// Entry point (replaces index.php): send users to the dashboard if signed
// in, otherwise to the login page.
app.get(['/', '/index.php'], (req: Request, res: Response) => {
  if (currentUser(req)) {
    res.redirect(`${BASE_URL}/reports/dashboard.php`);
  } else {
    res.redirect(`${BASE_URL}/auth/login.php`);
  }
});

// Login page (replaces auth/login.php) — show the form.
app.get(['/auth/login.php', '/auth/login'], (req: Request, res: Response) => {
  // Already signed in? Skip the form.
  if (currentUser(req)) {
    res.redirect(`${BASE_URL}/reports/dashboard.php`);
    return;
  }
  res.render('login', { error: null, email: '' });
});

// Login form submission — verify credentials and start a session.
app.post(
  ['/auth/login.php', '/auth/login'],
  async (req: Request, res: Response) => {
    if (currentUser(req)) {
      res.redirect(`${BASE_URL}/reports/dashboard.php`);
      return;
    }

    const email = String(req.body?.email ?? '').trim();
    const password = String(req.body?.password ?? '');

    if (email === '' || password === '') {
      res.render('login', {
        error: 'Please enter both email and password.',
        email,
      });
      return;
    }

    try {
      const user = await attemptLogin(email, password);
      if (user) {
        await logInUser(req, user);
        res.redirect(`${BASE_URL}/reports/dashboard.php`);
        return;
      }
      // Same message for unknown email and wrong password, so the form
      // can't be used to discover which staff emails exist.
      res.render('login', {
        error: 'Invalid email or password.',
        email,
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).render('login', {
        error: 'An unexpected error occurred. Please try again.',
        email,
      });
    }
  }
);

// Logout (replaces auth/logout.php).
app.get(
  ['/auth/logout.php', '/auth/logout'],
  async (req: Request, res: Response) => {
    await logOutUser(req, res);
    res.redirect(`${BASE_URL}/auth/login.php`);
  }
);

// Dashboard (replaces reports/dashboard.php) — any signed-in staff member.
app.get(
  ['/reports/dashboard.php', '/reports/dashboard'],
  requireLogin,
  (req: Request, res: Response) => {
    res.render('dashboard', {
      pageTitle: 'Dashboard',
      flash: flashGet(req),
    });
  }
);

// Register staff (replaces auth/register_staff.php) — Admin only. Show the form.
app.get(
  ['/auth/register_staff.php', '/auth/register_staff'],
  requireRole([ROLE_ADMIN]),
  (req: Request, res: Response) => {
    res.render('register_staff', {
      pageTitle: 'Register Staff',
      error: null,
      flash: flashGet(req),
      form: { full_name: '', email: '', role: '' },
    });
  }
);

// Register staff form submission — validate input, then create the account.
app.post(
  ['/auth/register_staff.php', '/auth/register_staff'],
  requireRole([ROLE_ADMIN]),
  async (req: Request, res: Response) => {
    const fullName = String(req.body?.full_name ?? '').trim();
    const email = String(req.body?.email ?? '').trim();
    const password = String(req.body?.password ?? '');
    const role = String(req.body?.role ?? '') as StaffRole;

    // Values to re-fill the form with if validation fails (never the password).
    const form = { full_name: fullName, email, role };

    // All fields required, and the role must be one we recognise.
    if (
      fullName === '' ||
      email === '' ||
      password === '' ||
      !VALID_ROLES.includes(role)
    ) {
      res.render('register_staff', {
        pageTitle: 'Register Staff',
        error: 'Please fill in all fields with a valid role.',
        flash: null,
        form,
      });
      return;
    }

    // Same minimum length that is enforced for the seed admin password.
    if (password.length < MIN_PASSWORD_LENGTH) {
      res.render('register_staff', {
        pageTitle: 'Register Staff',
        error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
        flash: null,
        form,
      });
      return;
    }

    // Emails are unique, including those of soft-deleted accounts.
    if (findUserByEmail(email)) {
      res.render('register_staff', {
        pageTitle: 'Register Staff',
        error: 'That email is already registered.',
        flash: null,
        form,
      });
      return;
    }

    try {
      // Only the bcrypt hash is stored (cost factor 10).
      const passwordHash = await bcrypt.hash(password, 10);
      createUser({ fullName, email, passwordHash, role });
      // Post/Redirect/Get: redirect so refreshing doesn't resubmit the form.
      flashSet(req, 'success', `Staff account created for ${fullName}.`);
      res.redirect(`${BASE_URL}/auth/register_staff.php`);
    } catch (err) {
      console.error('Register staff error:', err);
      res.status(500).render('register_staff', {
        pageTitle: 'Register Staff',
        error: 'Could not create staff account.',
        flash: null,
        form,
      });
    }
  }
);

// ---------------------------------------------------------------------------
// Placeholder routes for modules not built yet (Phases 1–5)
// ---------------------------------------------------------------------------
// They already enforce the correct roles, and return 501 Not Implemented
// until each module is built.

// Patients & Appointments — all staff.
app.all(
  [
    '/patients/list.php',
    '/appointments/calendar.php',
  ],
  requireRole([ROLE_ADMIN, ROLE_DENTIST, ROLE_RECEPTIONIST]),
  (_req: Request, res: Response) => {
    res.status(501).json({ error: 'Not yet migrated' });
  }
);

// Clinical records — admin and dentists only (sensitive medical data).
app.all(
  ['/clinical/dental_chart.php'],
  requireRole([ROLE_ADMIN, ROLE_DENTIST]),
  (_req: Request, res: Response) => {
    res.status(501).json({ error: 'Not yet migrated' });
  }
);

// Billing & notifications — admin and reception (front-desk work).
app.all(
  ['/billing/invoice.php', '/notifications/log.php'],
  requireRole([ROLE_ADMIN, ROLE_RECEPTIONIST]),
  (_req: Request, res: Response) => {
    res.status(501).json({ error: 'Not yet migrated' });
  }
);

// ---------------------------------------------------------------------------
// Start the server
// ---------------------------------------------------------------------------
app.listen(PORT, HOST, () => {
  console.log(`${APP_NAME} running at http://${HOST}:${PORT}`);
});
