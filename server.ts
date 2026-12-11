import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_DEV = process.env.NODE_ENV === 'development';

function resolveDataDir(): string {
  const preferred = path.resolve(process.cwd(), 'data');
  try {
    if (!fs.existsSync(preferred)) {
      fs.mkdirSync(preferred, { recursive: true });
    }
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'flappy-skills-data');
    if (!fs.existsSync(fallback)) {
      fs.mkdirSync(fallback, { recursive: true });
    }
    return fallback;
  }
}

const DATA_DIR = resolveDataDir();
const DATA_FILE = path.join(DATA_DIR, 'players.json');

// In-memory fallback signing key if ADMIN_TOKEN_SECRET env var is not configured
const TOKEN_SIGNING_SECRET =
  process.env.ADMIN_TOKEN_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface ServerPlayerRecord {
  id: string;
  username: string;
  normalizedName: string;
  pinHash?: string;
  createdAt: number;
  lastLoginAt: number;
  loginCount: number;
  bestScore: number;
  lastScore: number;
  totalGames: number;
  totalQuestions: number;
  totalCorrect: number;
  masteredCount: number;
  bestStreak: number;
}

interface LoginEventRecord {
  id: string;
  playerId: string;
  username: string;
  isNew: boolean;
  timestamp: number;
}

interface RunHistoryRecord {
  id: string;
  playerId: string;
  username: string;
  score: number;
  pipesCleared: number;
  quizCorrect: number;
  quizTotal: number;
  maxStreak: number;
  missedRadicalIds: number[];
  playedAt: number;
}

interface AdminAuthRecord {
  salt: string;
  hash: string;
  claimedAt: number;
}

interface StoreSchema {
  players: Record<string, ServerPlayerRecord>;
  loginEvents: LoginEventRecord[];
  runHistory: RunHistoryRecord[];
  adminAuth: AdminAuthRecord | null;
}

interface PublicLeaderboardEntry {
  playerId: string;
  username: string;
  bestScore: number;
  lastScore: number;
  accuracy: number;
  masteredCount: number;
  bestStreak: number;
  totalGames: number;
  lastLoginAt: number;
}

function hashSecretScrypt(secret: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function verifySecretScrypt(secret: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(secret, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashPin(pin: string): string {
  const { salt, hash } = hashSecretScrypt(pin);
  return `${salt}:${hash}`;
}

function verifyPin(pin: string, storedHash: string): boolean {
  if (storedHash.includes(':')) {
    const [salt, hash] = storedHash.split(':');
    return verifySecretScrypt(pin, salt, hash);
  }
  const legacyHash = crypto.createHash('sha256').update(`flappy_skills_pin_${pin}`).digest('hex');
  const a = Buffer.from(legacyHash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function createAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      iat: Date.now(),
      exp: Date.now() + 12 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const initial: StoreSchema = {
      players: {},
      loginEvents: [],
      runHistory: [],
      adminAuth: null,
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), 'utf8');
  }
}

function readStore(): StoreSchema {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreSchema>;
    return {
      players: parsed?.players && typeof parsed.players === 'object' ? parsed.players : {},
      loginEvents: Array.isArray(parsed?.loginEvents) ? parsed.loginEvents : [],
      runHistory: Array.isArray(parsed?.runHistory) ? parsed.runHistory : [],
      adminAuth: parsed?.adminAuth ?? null,
    };
  } catch {
    return { players: {}, loginEvents: [], runHistory: [], adminAuth: null };
  }
}

function writeStore(store: StoreSchema) {
  ensureDataFile();
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

function toLeaderboardEntries(players: Record<string, ServerPlayerRecord>): PublicLeaderboardEntry[] {
  return Object.values(players)
    .map((p) => {
      const accuracy =
        p.totalQuestions > 0 ? Math.round((p.totalCorrect / p.totalQuestions) * 100) : 0;
      return {
        playerId: p.id,
        username: p.username,
        bestScore: p.bestScore,
        lastScore: p.lastScore,
        accuracy,
        masteredCount: p.masteredCount,
        bestStreak: p.bestStreak,
        totalGames: p.totalGames,
        lastLoginAt: p.lastLoginAt,
      };
    })
    .sort((a, b) => {
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      if (b.lastScore !== a.lastScore) return b.lastScore - a.lastScore;
      if (b.masteredCount !== a.masteredCount) return b.masteredCount - a.masteredCount;
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      return b.lastLoginAt - a.lastLoginAt;
    });
}

function sanitizePlayer(p: ServerPlayerRecord) {
  return {
    id: p.id,
    username: p.username,
    hasPin: Boolean(p.pinHash),
    createdAt: p.createdAt,
    lastLoginAt: p.lastLoginAt,
    loginCount: p.loginCount ?? 1,
    bestScore: p.bestScore,
    lastScore: p.lastScore,
    totalGames: p.totalGames,
    totalQuestions: p.totalQuestions,
    totalCorrect: p.totalCorrect,
    masteredCount: p.masteredCount,
    bestStreak: p.bestStreak,
  };
}

function sanitizeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Yêu cầu xác thực quản trị viên.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Phiên quản trị không hợp lệ hoặc đã hết hạn.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  // Public leaderboard
  app.get('/api/leaderboard', (_req, res) => {
    const store = readStore();
    res.json({ entries: toLeaderboardEntries(store.players) });
  });

  // Player login / register
  app.post('/api/players/login', (req, res) => {
    const rawName = typeof req.body?.username === 'string' ? req.body.username : '';
    const fullName = rawName.trim().replace(/\s+/g, ' ');
    const rawPin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';

    if (fullName.length < 2 || fullName.length > 40) {
      res.status(400).json({ error: 'Họ và tên phải từ 2 đến 40 ký tự.' });
      return;
    }
    if (rawPin && !/^\d{4}$/.test(rawPin)) {
      res.status(400).json({ error: 'Mã PIN (nếu đặt) phải gồm đúng 4 chữ số.' });
      return;
    }

    const store = readStore();
    const normalized = fullName.toLowerCase();
    const existing = Object.values(store.players).find((p) => p.normalizedName === normalized);
    const now = Date.now();

    if (existing) {
      if (existing.pinHash && !verifyPin(rawPin, existing.pinHash)) {
        res.status(401).json({
          error: 'Hồ sơ này có mã PIN bảo vệ. Vui lòng nhập đúng 4 số PIN.',
        });
        return;
      }
      const updated: ServerPlayerRecord = {
        ...existing,
        lastLoginAt: now,
        loginCount: (existing.loginCount ?? 1) + 1,
      };
      store.players[existing.id] = updated;
      store.loginEvents.unshift({
        id: `log_${now}_${crypto.randomBytes(2).toString('hex')}`,
        playerId: existing.id,
        username: existing.username,
        isNew: false,
        timestamp: now,
      });
      if (store.loginEvents.length > 500) store.loginEvents.length = 500;
      writeStore(store);

      res.json({
        player: sanitizePlayer(updated),
        isNew: false,
        entries: toLeaderboardEntries(store.players),
      });
      return;
    }

    const id = `srv_${now}_${crypto.randomBytes(3).toString('hex')}`;
    const created: ServerPlayerRecord = {
      id,
      username: fullName,
      normalizedName: normalized,
      pinHash: rawPin ? hashPin(rawPin) : undefined,
      createdAt: now,
      lastLoginAt: now,
      loginCount: 1,
      bestScore: 0,
      lastScore: 0,
      totalGames: 0,
      totalQuestions: 0,
      totalCorrect: 0,
      masteredCount: 0,
      bestStreak: 0,
    };

    store.players[id] = created;
    store.loginEvents.unshift({
      id: `log_${now}_${crypto.randomBytes(2).toString('hex')}`,
      playerId: id,
      username: fullName,
      isNew: true,
      timestamp: now,
    });
    if (store.loginEvents.length > 500) store.loginEvents.length = 500;
    writeStore(store);

    res.json({
      player: sanitizePlayer(created),
      isNew: true,
      entries: toLeaderboardEntries(store.players),
    });
  });

  // Record a completed game run
  app.post('/api/players/run', (req, res) => {
    const rawName = typeof req.body?.username === 'string' ? req.body.username : '';
    const fullName = rawName.trim().replace(/\s+/g, ' ');
    if (fullName.length < 2 || fullName.length > 40) {
      res.status(400).json({ error: 'Tên người chơi không hợp lệ.' });
      return;
    }

    const score = Math.max(0, Math.min(999999, Math.floor(Number(req.body?.score) || 0)));
    const pipesCleared = Math.max(0, Math.min(5000, Math.floor(Number(req.body?.pipesCleared) || 0)));
    const quizCorrect = Math.max(0, Math.min(5000, Math.floor(Number(req.body?.quizCorrect) || 0)));
    const quizTotal = Math.max(quizCorrect, Math.min(5000, Math.floor(Number(req.body?.quizTotal) || 0)));
    const maxStreak = Math.max(0, Math.min(5000, Math.floor(Number(req.body?.maxStreak) || 0)));
    const masteredCount = Math.max(0, Math.min(25, Math.floor(Number(req.body?.masteredCount) || 0)));
    const rawMissed = Array.isArray(req.body?.missedRadicalIds) ? req.body.missedRadicalIds : [];
    const missedRadicalIds = rawMissed
      .map((n: unknown) => Math.floor(Number(n)))
      .filter((n: number) => Number.isInteger(n) && n >= 1 && n <= 25)
      .slice(0, 100);

    const store = readStore();
    const normalized = fullName.toLowerCase();
    const existing = Object.values(store.players).find((p) => p.normalizedName === normalized);
    const now = Date.now();

    let targetPlayer: ServerPlayerRecord;
    if (existing) {
      targetPlayer = {
        ...existing,
        lastLoginAt: now,
        bestScore: Math.max(existing.bestScore, score),
        lastScore: score,
        totalGames: existing.totalGames + 1,
        totalQuestions: existing.totalQuestions + quizTotal,
        totalCorrect: existing.totalCorrect + quizCorrect,
        masteredCount: Math.max(existing.masteredCount, masteredCount),
        bestStreak: Math.max(existing.bestStreak, maxStreak),
      };
      store.players[existing.id] = targetPlayer;
    } else {
      const id = `srv_${now}_${crypto.randomBytes(3).toString('hex')}`;
      targetPlayer = {
        id,
        username: fullName,
        normalizedName: normalized,
        createdAt: now,
        lastLoginAt: now,
        loginCount: 1,
        bestScore: score,
        lastScore: score,
        totalGames: 1,
        totalQuestions: quizTotal,
        totalCorrect: quizCorrect,
        masteredCount,
        bestStreak: maxStreak,
      };
      store.players[id] = targetPlayer;
    }

    store.runHistory.unshift({
      id: `run_${now}_${crypto.randomBytes(3).toString('hex')}`,
      playerId: targetPlayer.id,
      username: targetPlayer.username,
      score,
      pipesCleared,
      quizCorrect,
      quizTotal,
      maxStreak,
      missedRadicalIds,
      playedAt: now,
    });
    if (store.runHistory.length > 1000) store.runHistory.length = 1000;

    writeStore(store);
    res.json({
      player: sanitizePlayer(targetPlayer),
      entries: toLeaderboardEntries(store.players),
    });
  });

  // Sync local browser profiles
  app.post('/api/players/sync', (req, res) => {
    const list = Array.isArray(req.body?.profiles) ? req.body.profiles : [];
    const store = readStore();
    let changed = false;

    for (const item of list.slice(0, 50)) {
      const rawName = typeof item?.username === 'string' ? item.username : '';
      const fullName = rawName.trim().replace(/\s+/g, ' ');
      if (fullName.length < 2 || fullName.length > 40) continue;

      const normalized = fullName.toLowerCase();
      const existing = Object.values(store.players).find((p) => p.normalizedName === normalized);

      const bestScore = Math.max(0, Math.floor(Number(item?.bestScore) || 0));
      const lastScore = Math.max(0, Math.floor(Number(item?.lastScore) || bestScore));
      const totalGames = Math.max(0, Math.floor(Number(item?.totalGames) || 0));
      const totalQuestions = Math.max(0, Math.floor(Number(item?.totalQuestions) || 0));
      const totalCorrect = Math.max(0, Math.min(totalQuestions, Math.floor(Number(item?.totalCorrect) || 0)));
      const masteredCount = Math.max(0, Math.min(25, Math.floor(Number(item?.masteredCount) || 0)));
      const bestStreak = Math.max(0, Math.floor(Number(item?.bestStreak) || 0));
      const lastLoginAt = Math.max(0, Math.floor(Number(item?.lastLoginAt) || Date.now()));

      if (existing) {
        const nextBest = Math.max(existing.bestScore, bestScore);
        const nextGames = Math.max(existing.totalGames, totalGames);
        const nextMastered = Math.max(existing.masteredCount, masteredCount);
        const nextStreak = Math.max(existing.bestStreak, bestStreak);
        if (
          nextBest !== existing.bestScore ||
          nextGames !== existing.totalGames ||
          nextMastered !== existing.masteredCount ||
          nextStreak !== existing.bestStreak
        ) {
          store.players[existing.id] = {
            ...existing,
            bestScore: nextBest,
            lastScore: existing.totalGames >= totalGames ? existing.lastScore : lastScore,
            totalGames: nextGames,
            totalQuestions: Math.max(existing.totalQuestions, totalQuestions),
            totalCorrect: Math.max(existing.totalCorrect, totalCorrect),
            masteredCount: nextMastered,
            bestStreak: nextStreak,
            lastLoginAt: Math.max(existing.lastLoginAt, lastLoginAt),
          };
          changed = true;
        }
      } else {
        const id = `srv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        store.players[id] = {
          id,
          username: fullName,
          normalizedName: normalized,
          createdAt: Math.floor(Number(item?.createdAt) || Date.now()),
          lastLoginAt,
          loginCount: 1,
          bestScore,
          lastScore,
          totalGames,
          totalQuestions,
          totalCorrect,
          masteredCount,
          bestStreak,
        };
        changed = true;
      }
    }

    if (changed) {
      writeStore(store);
    }
    res.json({ entries: toLeaderboardEntries(store.players) });
  });

  // =========================================================================
  // OWNER-ONLY ADMIN API ROUTES
  // =========================================================================

  app.get('/api/admin/status', (_req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    const store = readStore();
    res.json({
      configured: Boolean(envPasscode || store.adminAuth),
      viaEnv: Boolean(envPasscode),
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    if (envPasscode) {
      res.status(409).json({
        error: 'Mật khẩu quản trị đã được cấu hình qua biến môi trường ADMIN_PASSCODE.',
      });
      return;
    }

    const store = readStore();
    if (store.adminAuth) {
      res.status(409).json({ error: 'Tài khoản quản trị đã được thiết lập trước đó.' });
      return;
    }

    const rawPasscode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (rawPasscode.length < 4 || rawPasscode.length > 64) {
      res.status(400).json({ error: 'Mật khẩu quản trị phải từ 4 đến 64 ký tự.' });
      return;
    }

    const { salt, hash } = hashSecretScrypt(rawPasscode);
    store.adminAuth = { salt, hash, claimedAt: Date.now() };
    writeStore(store);

    res.json({ token: createAdminToken() });
  });

  app.post('/api/admin/login', (req, res) => {
    const rawPasscode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!rawPasscode) {
      res.status(400).json({ error: 'Vui lòng nhập mật khẩu quản trị.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    if (envPasscode) {
      const a = Buffer.from(rawPasscode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'Mật khẩu quản trị không đúng.' });
        return;
      }
      res.json({ token: createAdminToken() });
      return;
    }

    const store = readStore();
    if (!store.adminAuth) {
      res.status(404).json({ error: 'Chưa thiết lập mật khẩu quản trị lần đầu.' });
      return;
    }

    if (!verifySecretScrypt(rawPasscode, store.adminAuth.salt, store.adminAuth.hash)) {
      res.status(401).json({ error: 'Mật khẩu quản trị không đúng.' });
      return;
    }

    res.json({ token: createAdminToken() });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const store = readStore();
    const playersList = Object.values(store.players)
      .map(sanitizePlayer)
      .sort((a, b) => b.lastLoginAt - a.lastLoginAt);

    const missedCounts = new Map<number, number>();
    for (const run of store.runHistory) {
      for (const radId of run.missedRadicalIds || []) {
        missedCounts.set(radId, (missedCounts.get(radId) ?? 0) + 1);
      }
    }

    const topMissedRadicals = Array.from(missedCounts.entries())
      .map(([radicalId, count]) => ({ radicalId, count }))
      .sort((a, b) => b.count - a.count);

    const totalLogins = playersList.reduce((sum, p) => sum + (p.loginCount || 1), 0);
    const totalRuns = playersList.reduce((sum, p) => sum + p.totalGames, 0);
    const totalQuestions = playersList.reduce((sum, p) => sum + p.totalQuestions, 0);
    const totalCorrect = playersList.reduce((sum, p) => sum + p.totalCorrect, 0);

    res.json({
      summary: {
        totalPlayers: playersList.length,
        totalLogins,
        totalRuns,
        overallAccuracy:
          totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0,
      },
      players: playersList,
      loginEvents: store.loginEvents,
      runHistory: store.runHistory,
      topMissedRadicals,
    });
  });

  app.delete('/api/admin/players/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const store = readStore();
    if (!store.players[id]) {
      res.status(404).json({ error: 'Không tìm thấy người chơi.' });
      return;
    }
    delete store.players[id];
    store.loginEvents = store.loginEvents.filter((e) => e.playerId !== id);
    store.runHistory = store.runHistory.filter((r) => r.playerId !== id);
    writeStore(store);
    res.json({ ok: true });
  });

  app.delete('/api/admin/runs/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const store = readStore();
    const before = store.runHistory.length;
    store.runHistory = store.runHistory.filter((r) => r.id !== id);
    if (store.runHistory.length === before) {
      res.status(404).json({ error: 'Không tìm thấy lượt chơi.' });
      return;
    }
    writeStore(store);
    res.json({ ok: true });
  });

  app.post('/api/admin/reset', requireAdmin, (_req, res) => {
    const store = readStore();
    store.players = {};
    store.loginEvents = [];
    store.runHistory = [];
    writeStore(store);
    res.json({ ok: true });
  });

  app.get('/api/admin/export.csv', requireAdmin, (_req, res) => {
    const store = readStore();
    const headers = [
      'Ho va ten',
      'So lan dang nhap',
      'So luot choi',
      'Diem cao nhat',
      'Diem gan nhat',
      'Ti le dung (%)',
      'Bo thu thanh thao (/25)',
      'Chuoi dai nhat',
      'Dang nhap gan nhat',
    ];

    const rows = Object.values(store.players)
      .sort((a, b) => b.bestScore - a.bestScore)
      .map((p) => {
        const acc =
          p.totalQuestions > 0 ? Math.round((p.totalCorrect / p.totalQuestions) * 100) : 0;
        const lastLoginStr = new Date(p.lastLoginAt).toISOString();
        return [
          p.username,
          p.loginCount ?? 1,
          p.totalGames,
          p.bestScore,
          p.lastScore,
          acc,
          p.masteredCount,
          p.bestStreak,
          lastLoginStr,
        ]
          .map(sanitizeCsvCell)
          .join(',');
      });

    const csv = `\uFEFF${headers.map(sanitizeCsvCell).join(',')}\n${rows.join('\n')}`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="flappy-skills-report.csv"');
    res.send(csv);
  });

  if (IS_DEV) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Flappy Skills server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
