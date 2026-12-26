/**
 * server.ts
 * Express + EJS Node.js server migrated from the original PHP/MySQL DCMS app.
 * Listens on 0.0.0.0:3000 for AI Studio.
 */

import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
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
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const ROOT_DIR = process.cwd();

app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(ROOT_DIR, 'views'));

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use('/assets', express.static(path.join(ROOT_DIR, 'assets')));

app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    proxy: true,
    cookie: {
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 8,
    },
  })
);

// Ensure session cookies work both over HTTPS (AI Studio preview iframe) and local HTTP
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

// Shared template locals
app.use((req, res, next) => {
  res.locals.appName = APP_NAME;
  res.locals.baseUrl = BASE_URL;
  res.locals.menuItems = MENU_ITEMS;
  res.locals.user = currentUser(req);
  res.locals.ucfirst = ucfirst;
  next();
});

// Entry point (replaces index.php)
app.get(['/', '/index.php'], (req: Request, res: Response) => {
  if (currentUser(req)) {
    res.redirect(`${BASE_URL}/reports/dashboard.php`);
  } else {
    res.redirect(`${BASE_URL}/auth/login.php`);
  }
});

// Login page (replaces auth/login.php)
app.get(['/auth/login.php', '/auth/login'], (req: Request, res: Response) => {
  if (currentUser(req)) {
    res.redirect(`${BASE_URL}/reports/dashboard.php`);
    return;
  }
  res.render('login', { error: null, email: '' });
});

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

// Logout (replaces auth/logout.php)
app.get(
  ['/auth/logout.php', '/auth/logout'],
  async (req: Request, res: Response) => {
    await logOutUser(req, res);
    res.redirect(`${BASE_URL}/auth/login.php`);
  }
);

// Dashboard (replaces reports/dashboard.php)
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

// Register staff (replaces auth/register_staff.php) — Admin only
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

app.post(
  ['/auth/register_staff.php', '/auth/register_staff'],
  requireRole([ROLE_ADMIN]),
  async (req: Request, res: Response) => {
    const fullName = String(req.body?.full_name ?? '').trim();
    const email = String(req.body?.email ?? '').trim();
    const password = String(req.body?.password ?? '');
    const role = String(req.body?.role ?? '') as StaffRole;

    const form = { full_name: fullName, email, role };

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

    if (password.length < 8) {
      res.render('register_staff', {
        pageTitle: 'Register Staff',
        error: 'Password must be at least 8 characters.',
        flash: null,
        form,
      });
      return;
    }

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
      const passwordHash = await bcrypt.hash(password, 10);
      createUser({ fullName, email, passwordHash, role });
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

// Stub routes for unimplemented Phase 1-5 modules linked in sidebar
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

app.all(
  ['/clinical/dental_chart.php'],
  requireRole([ROLE_ADMIN, ROLE_DENTIST]),
  (_req: Request, res: Response) => {
    res.status(501).json({ error: 'Not yet migrated' });
  }
);

app.all(
  ['/billing/invoice.php', '/notifications/log.php'],
  requireRole([ROLE_ADMIN, ROLE_RECEPTIONIST]),
  (_req: Request, res: Response) => {
    res.status(501).json({ error: 'Not yet migrated' });
  }
);

app.listen(PORT, HOST, () => {
  console.log(`${APP_NAME} running at http://${HOST}:${PORT}`);
});
