const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const compression = require('compression');
const path = require('path');
const fs = require('fs');
const session = require('express-session');
const multer = require('multer');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const IS_DEV = process.env.NODE_ENV !== 'production';

// --- Admin credentials (set ADMIN_PASSWORD in .env for production) ---
const ADMIN_USER = 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

// --- Security ---
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://cdn.jsdelivr.net", "https://cdn.vercel-insights.com"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:"],
      fontSrc: ["'self'"],
      connectSrc: ["'self'", "https://vercel-insights.com", "https://*.vercel-insights.com", "https://cdn.jsdelivr.net"],
      formAction: ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

// --- Performance ---
app.use(compression());

// --- Static files ---
const cacheAge = IS_DEV ? 0 : 60 * 60 * 24 * (parseInt(process.env.STATIC_CACHE_MAX_AGE_DAYS) || 7);
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: cacheAge * 1000,
  etag: true,
  lastModified: true,
}));

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
    cb(null, allowed.includes(file.mimetype));
  },
});

// --- Session ---
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_DEV ? false : true,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  },
}));

// --- Rate limiters ---
const apiLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});

const strictLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, slow down.' },
});

// --- Data ---
const DATA_PATH = path.join(__dirname, 'data', 'data.json');

function loadData() {
  return JSON.parse(fs.readFileSync(DATA_PATH, 'utf-8'));
}

function saveData(data) {
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2) + '\n', 'utf-8');
}

function newId() {
  return crypto.randomBytes(8).toString('hex');
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

// --- Auth helpers ---
function isAdmin(req) {
  return Boolean(req.session && req.session.isAdmin);
}

function requireAdmin(req, res, next) {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Admin login required' });
  next();
}

function requireAdminPage(req, res, next) {
  if (!isAdmin(req)) return res.redirect('/admin/login?return=' + encodeURIComponent(req.originalUrl));
  next();
}

// Make admin state available to all templates
app.use((req, res, next) => {
  res.locals.isAdmin = isAdmin(req);
  res.locals.adminUser = isAdmin(req) ? ADMIN_USER : null;
  next();
});

// --- View engine ---
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// --- Public page routes ---
app.get('/', (req, res) => {
  const data = loadData();
  res.render('pages/index', { data, page: 'home' });
});

app.get('/stats', (req, res) => {
  const data = loadData();
  res.render('pages/stats', { data, page: 'stats' });
});

app.get('/leaderboard', (req, res) => {
  const data = loadData();
  res.render('pages/leaderboard', { data, page: 'leaderboard' });
});

app.get('/ranks', (req, res) => {
  const data = loadData();
  res.render('pages/ranks', { data, page: 'ranks' });
});

app.get('/votes', (req, res) => {
  const data = loadData();
  res.render('pages/votes', { data, page: 'votes' });
});

app.get('/plugins', (req, res) => {
  res.redirect('https://ogbaazigar-store.vercel.app/');
});

app.get('/plugins/:plugin', (req, res) => {
  res.redirect('https://ogbaazigar-store.vercel.app/');
});

app.get('/minigames/:game', (req, res) => {
  const data = loadData();
  const game = data.games.find(g => g.id === req.params.game);
  if (!game) return res.status(404).render('404', { data, page: '404' });
  res.render('pages/minigame', { data, game, page: game.id });
});

// --- API documentation page (hidden from public — admin only) ---
app.get('/api', requireAdminPage, (req, res) => {
  const data = loadData();
  res.render('pages/api', { data, page: 'api' });
});

// --- API routes (rate limited) ---
app.use('/api', apiLimiter);

app.get('/api/status', (req, res) => {
  const data = loadData();
  res.json(data.status);
});

app.get('/api/leaderboard', (req, res) => {
  const data = loadData();
  const mode = req.query.mode || 'overall';
  const lb = data.leaderboard[mode];
  if (!lb) return res.status(400).json({ error: 'Invalid mode. Use: overall, skywars, bedwars, lifesteal, survival, duels, tntrun, tnttag, murder-mystery' });
  res.json(lb);
});

app.get('/api/player/:uuid', (req, res) => {
  res.json({ error: 'Player lookup requires the companion plugin. Endpoint ready.', uuid: req.params.uuid });
});

app.get('/api/minigames', (req, res) => {
  const data = loadData();
  res.json(data.games.map(g => ({ id: g.id, name: g.name, icon: g.icon, players: g.players, color: g.color })));
});

app.get('/api/game/:id', (req, res) => {
  const data = loadData();
  const game = data.games.find(g => g.id === req.params.id);
  if (!game) return res.status(404).json({ error: 'Game not found' });
  res.json(game);
});

// Webhook stubs (rate limited separately)
app.post('/api/webhook/*', strictLimiter, (req, res) => {
  res.json({ status: 'ok', message: 'Webhook received. Requires companion plugin integration.' });
});

// ============================================================================
// ADMIN AUTH
// ============================================================================

// Admin login page
app.get('/admin/login', (req, res) => {
  if (isAdmin(req)) return res.redirect('/admin');
  const data = loadData();
  res.render('pages/admin-login', { data, page: 'admin-login', returnUrl: req.query.return || '/admin' });
});

// Admin login handler
app.post('/admin/login', express.urlencoded({ extended: false }), (req, res) => {
  const { username, password } = req.body;
  const returnUrl = req.body.return || '/admin';
  if (username === ADMIN_USER && password === ADMIN_PASSWORD) {
    req.session.isAdmin = true;
    req.session.adminUser = ADMIN_USER;
    req.session.adminSince = Date.now();
    return res.redirect(returnUrl);
  }
  const data = loadData();
  res.render('pages/admin-login', {
    data,
    page: 'admin-login',
    returnUrl: returnUrl,
    error: 'Invalid username or password',
  });
});

// Admin logout
app.post('/admin/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// ============================================================================
// ADMIN DASHBOARD
// ============================================================================

app.get('/admin', requireAdminPage, (req, res) => {
  const data = loadData();
  res.render('pages/admin', {
    data,
    page: 'admin',
    announcements: data.announcements || [],
    events: data.events || [],
    importantThings: data.importantThings || [],
  });
});

// --- Announcements ---
app.post('/admin/announcements', requireAdmin, upload.single('image'), (req, res) => {
  const data = loadData();
  data.announcements = data.announcements || [];
  const announcement = {
    id: newId(),
    title: req.body.title,
    body: req.body.body,
    image: req.file ? '/uploads/' + req.file.filename : null,
    createdAt: new Date().toISOString(),
  };
  data.announcements.unshift(announcement);
  saveData(data);
  res.redirect('/admin');
});

app.post('/admin/announcements/:id/delete', requireAdmin, (req, res) => {
  const data = loadData();
  data.announcements = (data.announcements || []).filter(a => a.id !== req.params.id);
  saveData(data);
  res.redirect('/admin');
});

// --- Events ---
app.post('/admin/events', requireAdmin, upload.single('image'), (req, res) => {
  const data = loadData();
  data.events = data.events || [];
  const eventItem = {
    id: newId(),
    title: req.body.title,
    date: req.body.date,
    time: req.body.time,
    body: req.body.body,
    image: req.file ? '/uploads/' + req.file.filename : null,
    createdAt: new Date().toISOString(),
  };
  data.events.unshift(eventItem);
  saveData(data);
  res.redirect('/admin');
});

app.post('/admin/events/:id/delete', requireAdmin, (req, res) => {
  const data = loadData();
  data.events = (data.events || []).filter(e => e.id !== req.params.id);
  saveData(data);
  res.redirect('/admin');
});

// --- Important things ---
app.post('/admin/important', requireAdmin, (req, res) => {
  const data = loadData();
  data.importantThings = data.importantThings || [];
  const item = {
    id: newId(),
    title: req.body.title,
    body: req.body.body,
    link: req.body.link || '',
    createdAt: new Date().toISOString(),
  };
  data.importantThings.unshift(item);
  saveData(data);
  res.redirect('/admin');
});

app.post('/admin/important/:id/delete', requireAdmin, (req, res) => {
  const data = loadData();
  data.importantThings = (data.importantThings || []).filter(i => i.id !== req.params.id);
  saveData(data);
  res.redirect('/admin');
});

// --- 404 ---
app.use((req, res) => {
  const data = loadData();
  res.status(404).render('404', { data, page: '404' });
});

// --- Start ---
app.listen(PORT, () => {
  console.log(`GJ SMP website running on http://localhost:${PORT}`);
  console.log(`Admin login: http://localhost:${PORT}/admin/login (user: admin, pass: ${ADMIN_PASSWORD})`);
  if (IS_DEV) console.log('Development mode — caching disabled');
});
