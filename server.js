const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 4000;
const DATA_FILE = path.join(__dirname, 'data', 'apps.json');
const SETTINGS_FILE = path.join(__dirname, 'data', 'settings.json');
const CATEGORIES_FILE = path.join(__dirname, 'data', 'categories.json');
const LOGO_PATH = path.join(__dirname, 'public', 'assets', 'logo.png');
const ICONS_DIR = path.join(__dirname, 'public', 'assets', 'icons');

if (!fs.existsSync(ICONS_DIR)) fs.mkdirSync(ICONS_DIR, { recursive: true });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

/* ---------- apps store ---------- */
function readApps() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (e) {
    return [];
  }
}
function writeApps(apps) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(apps, null, 2), 'utf-8');
}

/* ---------- settings store (hub name/tagline/logo version) ---------- */
function readSettings() {
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (e) {
    return { name: 'Du Hưng Hub', tagline: 'portal.internal / shared', logoVersion: 1 };
  }
}
function writeSettings(settings) {
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf-8');
}

/* ---------- categories store (static list, read-only via API) ---------- */
function readCategories() {
  try {
    const raw = fs.readFileSync(CATEGORIES_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (e) {
    return [];
  }
}

const VALID_STATUS = ['online', 'internal', 'external'];

function hostFromUrl(url) {
  try {
    const u = new URL(url);
    return u.host + (u.pathname !== '/' ? u.pathname : '');
  } catch (e) {
    return url;
  }
}

function sanitizeCategory(category) {
  const cats = readCategories().map(c => c.key);
  return cats.includes(category) ? category : (cats[0] || 'website');
}
function sanitizeStatus(status) {
  return VALID_STATUS.includes(status) ? status : 'online';
}

/* ================= CATEGORIES API ================= */
app.get('/api/categories', (req, res) => {
  res.json(readCategories());
});

/* ================= APPS API ================= */

// GET all apps
app.get('/api/apps', (req, res) => {
  res.json(readApps());
});

// POST a new app (shared by everyone hitting this server)
app.post('/api/apps', (req, res) => {
  const { name, desc, url, category, tag, status } = req.body || {};

  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Thiếu tên phần mềm' });
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch (e) {
    return res.status(400).json({ error: 'URL không hợp lệ' });
  }

  const apps = readApps();
  const newApp = {
    id: 'app-' + Date.now(),
    name: name.trim(),
    desc: (desc || '').trim(),
    url: parsedUrl.toString(),
    host: hostFromUrl(parsedUrl.toString()),
    category: sanitizeCategory(category),
    tag: (tag || '').trim().slice(0, 24),
    status: sanitizeStatus(status),
    icon: null,
    image: null,
    iconVersion: 0,
    locked: false
  };
  apps.push(newApp);
  writeApps(apps);
  res.status(201).json(newApp);
});

// PUT: edit an existing app (name/desc/url/category/tag/status can be changed, even for locked/default apps)
app.put('/api/apps/:id', (req, res) => {
  const { name, desc, url, category, tag, status } = req.body || {};
  const apps = readApps();
  const target = apps.find(a => a.id === req.params.id);

  if (!target) {
    return res.status(404).json({ error: 'Không tìm thấy phần mềm' });
  }
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Thiếu tên phần mềm' });
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch (e) {
    return res.status(400).json({ error: 'URL không hợp lệ' });
  }

  target.name = name.trim();
  target.desc = (desc || '').trim();
  target.url = parsedUrl.toString();
  target.host = hostFromUrl(parsedUrl.toString());
  target.category = sanitizeCategory(category);
  target.tag = (tag || '').trim().slice(0, 24);
  target.status = sanitizeStatus(status);

  writeApps(apps);
  res.json(target);
});

// DELETE an app (locked/default apps cannot be removed via API)
app.delete('/api/apps/:id', (req, res) => {
  const apps = readApps();
  const target = apps.find(a => a.id === req.params.id);

  if (!target) {
    return res.status(404).json({ error: 'Không tìm thấy phần mềm' });
  }
  if (target.locked) {
    return res.status(403).json({ error: 'Không thể xóa phần mềm mặc định' });
  }

  removeIconFiles(target.id);
  const remaining = apps.filter(a => a.id !== req.params.id);
  writeApps(remaining);
  res.json({ ok: true });
});

/* ================= PER-APP ICON API ================= */

const EXT_BY_MIME = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg'
};

function removeIconFiles(appId) {
  try {
    const files = fs.readdirSync(ICONS_DIR);
    files.forEach(f => {
      if (f.startsWith(appId + '.')) {
        fs.unlinkSync(path.join(ICONS_DIR, f));
      }
    });
  } catch (e) { /* ignore */ }
}

const uploadIcon = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
  fileFilter: (req, file, cb) => {
    if (!EXT_BY_MIME[file.mimetype]) {
      return cb(new Error('Chỉ chấp nhận file ảnh (PNG, JPG, WEBP, SVG)'));
    }
    cb(null, true);
  }
});

// POST a new icon/logo for one specific app card
app.post('/api/apps/:id/icon', (req, res) => {
  uploadIcon.single('icon')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Tải icon thất bại' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Không có file nào được gửi lên' });
    }
    const apps = readApps();
    const target = apps.find(a => a.id === req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'Không tìm thấy phần mềm' });
    }
    try {
      removeIconFiles(target.id);
      const ext = EXT_BY_MIME[req.file.mimetype];
      const fileName = `${target.id}.${ext}`;
      fs.writeFileSync(path.join(ICONS_DIR, fileName), req.file.buffer);

      target.image = `/assets/icons/${fileName}`;
      target.iconVersion = (target.iconVersion || 0) + 1;
      writeApps(apps);
      res.json({ ok: true, image: target.image, iconVersion: target.iconVersion });
    } catch (e) {
      res.status(500).json({ error: 'Không thể lưu icon lên server' });
    }
  });
});

// DELETE a custom icon for one app (reverts to initial-letter avatar)
app.delete('/api/apps/:id/icon', (req, res) => {
  const apps = readApps();
  const target = apps.find(a => a.id === req.params.id);
  if (!target) {
    return res.status(404).json({ error: 'Không tìm thấy phần mềm' });
  }
  removeIconFiles(target.id);
  target.image = null;
  target.iconVersion = (target.iconVersion || 0) + 1;
  writeApps(apps);
  res.json({ ok: true });
});

/* ================= SETTINGS + HUB LOGO API ================= */

// GET hub settings (name, tagline, logo version for cache-busting)
app.get('/api/settings', (req, res) => {
  res.json(readSettings());
});

// PUT hub name/tagline
app.put('/api/settings', (req, res) => {
  const { name, tagline } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Thiếu tên hub' });
  }
  const settings = readSettings();
  settings.name = name.trim();
  settings.tagline = (tagline || '').trim();
  writeSettings(settings);
  res.json(settings);
});

// POST a new logo image (overwrites public/assets/logo.png)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 }, // 3MB
  fileFilter: (req, file, cb) => {
    if (!/^image\/(png|jpeg|jpg|webp|svg\+xml)$/.test(file.mimetype)) {
      return cb(new Error('Chỉ chấp nhận file ảnh (PNG, JPG, WEBP, SVG)'));
    }
    cb(null, true);
  }
});

app.post('/api/logo', (req, res) => {
  upload.single('logo')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Tải logo thất bại' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Không có file nào được gửi lên' });
    }
    try {
      fs.writeFileSync(LOGO_PATH, req.file.buffer);
      const settings = readSettings();
      settings.logoVersion = (settings.logoVersion || 1) + 1;
      writeSettings(settings);
      res.json({ ok: true, logoVersion: settings.logoVersion });
    } catch (e) {
      res.status(500).json({ error: 'Không thể lưu logo lên server' });
    }
  });
});

app.listen(PORT, () => {
  console.log(`Du Hung Hub is running at http://localhost:${PORT}`);
});
