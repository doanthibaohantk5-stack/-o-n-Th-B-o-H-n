import { RADICALS_25 } from '../data/radicals';
import {
  LeaderboardEntry,
  MissedRadicalStat,
  PlayerProfile,
  Radical,
  RadicalProgress,
  RunSummary,
} from '../types/game';

const PROFILES_KEY = 'flappy_skills_profiles_v1';
const ACTIVE_PLAYER_KEY = 'flappy_skills_active_player_v1';
const SOUND_MUTED_KEY = 'flappy_skills_muted_v1';

export type MasteryLevel = 'new' | 'learning' | 'mastered';

export function getMasteryLevel(progress?: RadicalProgress): MasteryLevel {
  if (!progress || progress.attempts === 0) return 'new';
  const accuracy = progress.correct / progress.attempts;
  if (progress.correct >= 3 && accuracy >= 0.75) return 'mastered';
  return 'learning';
}

export function countMasteredRadicals(profile: PlayerProfile | null): number {
  if (!profile) return 0;
  return RADICALS_25.filter((r) => getMasteryLevel(profile.radicalProgress[r.id]) === 'mastered').length;
}

export function getMostMissedRadicals(profile: PlayerProfile | null): MissedRadicalStat[] {
  if (!profile) return [];
  const stats: MissedRadicalStat[] = [];

  for (const radical of RADICALS_25) {
    const prog = profile.radicalProgress[radical.id];
    if (!prog || prog.attempts === 0) continue;
    const wrongCount = Math.max(0, prog.attempts - prog.correct);
    if (wrongCount > 0) {
      stats.push({
        radical,
        wrongCount,
        attempts: prog.attempts,
        accuracy: Math.round((prog.correct / prog.attempts) * 100),
      });
    }
  }

  return stats.sort((a, b) => {
    if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
    return a.accuracy - b.accuracy;
  });
}

export function loadProfiles(): Record<string, PlayerProfile> {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

function saveProfiles(profiles: Record<string, PlayerProfile>) {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage quota errors
  }
}

export function getActivePlayerId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PLAYER_KEY);
  } catch {
    return null;
  }
}

export function setActivePlayerId(playerId: string | null) {
  try {
    if (playerId) {
      localStorage.setItem(ACTIVE_PLAYER_KEY, playerId);
    } else {
      localStorage.removeItem(ACTIVE_PLAYER_KEY);
    }
  } catch {
    // Ignore
  }
}

export function getActivePlayer(): PlayerProfile | null {
  const id = getActivePlayerId();
  if (!id) return null;
  const profiles = loadProfiles();
  const found = profiles[id];
  if (!found) return null;
  return {
    ...found,
    lastScore: found.lastScore ?? found.bestScore ?? 0,
  };
}

export function loginOrRegisterPlayer(
  rawFullName: string,
  pin?: string
): { ok: true; profile: PlayerProfile; isNew: boolean } | { ok: false; error: string } {
  const fullName = rawFullName.trim().replace(/\s+/g, ' ');
  if (fullName.length < 2 || fullName.length > 40) {
    return { ok: false, error: 'Họ và tên phải từ 2 đến 40 ký tự.' };
  }
  const cleanPin = pin?.trim() ?? '';
  if (cleanPin && !/^\d{4}$/.test(cleanPin)) {
    return { ok: false, error: 'Mã PIN (nếu đặt) phải gồm đúng 4 chữ số.' };
  }

  const profiles = loadProfiles();
  const normalizedKey = fullName.toLowerCase();
  const existing = Object.values(profiles).find(
    (p) => p.username.toLowerCase() === normalizedKey
  );

  const now = Date.now();

  if (existing) {
    if (existing.pin && existing.pin !== cleanPin) {
      return {
        ok: false,
        error: 'Hồ sơ này có mã PIN bảo vệ. Vui lòng nhập đúng 4 số PIN.',
      };
    }
    const updated: PlayerProfile = {
      ...existing,
      lastScore: existing.lastScore ?? existing.bestScore ?? 0,
      lastLoginAt: now,
    };
    profiles[existing.id] = updated;
    saveProfiles(profiles);
    setActivePlayerId(updated.id);
    return { ok: true, profile: updated, isNew: false };
  }

  const newId = `player_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const newProfile: PlayerProfile = {
    id: newId,
    username: fullName,
    pin: cleanPin || undefined,
    createdAt: now,
    lastLoginAt: now,
    bestScore: 0,
    lastScore: 0,
    totalGames: 0,
    totalPipesCleared: 0,
    totalQuestions: 0,
    totalCorrect: 0,
    bestStreak: 0,
    radicalProgress: {},
  };

  profiles[newId] = newProfile;
  saveProfiles(profiles);
  setActivePlayerId(newId);
  return { ok: true, profile: newProfile, isNew: true };
}

export async function loginPlayerWithServer(
  rawFullName: string,
  pin?: string
): Promise<
  | { ok: true; profile: PlayerProfile; isNew: boolean; leaderboard?: LeaderboardEntry[] }
  | { ok: false; error: string }
> {
  const fullName = rawFullName.trim().replace(/\s+/g, ' ');
  if (fullName.length < 2 || fullName.length > 40) {
    return { ok: false, error: 'Họ và tên phải từ 2 đến 40 ký tự.' };
  }
  const cleanPin = pin?.trim() ?? '';
  if (cleanPin && !/^\d{4}$/.test(cleanPin)) {
    return { ok: false, error: 'Mã PIN (nếu đặt) phải gồm đúng 4 chữ số.' };
  }

  let serverEntries: LeaderboardEntry[] | undefined;
  let serverPlayer:
    | {
        bestScore: number;
        lastScore: number;
        totalGames: number;
        totalQuestions: number;
        totalCorrect: number;
        bestStreak: number;
      }
    | undefined;

  try {
    const resp = await fetch('/api/players/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: fullName, pin: cleanPin }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      return { ok: false, error: data.error || 'Đăng nhập thất bại.' };
    }
    serverEntries = data.entries;
    serverPlayer = data.player;
  } catch {
    // Fallback to local login if network unavailable
  }

  const localRes = loginOrRegisterPlayer(fullName, cleanPin);
  if (!localRes.ok) {
    return localRes;
  }

  if (serverPlayer) {
    const profiles = loadProfiles();
    const merged: PlayerProfile = {
      ...localRes.profile,
      bestScore: Math.max(localRes.profile.bestScore, serverPlayer.bestScore || 0),
      lastScore:
        localRes.profile.totalGames > 0
          ? localRes.profile.lastScore
          : serverPlayer.lastScore || 0,
      totalGames: Math.max(localRes.profile.totalGames, serverPlayer.totalGames || 0),
      totalQuestions: Math.max(
        localRes.profile.totalQuestions,
        serverPlayer.totalQuestions || 0
      ),
      totalCorrect: Math.max(localRes.profile.totalCorrect, serverPlayer.totalCorrect || 0),
      bestStreak: Math.max(localRes.profile.bestStreak, serverPlayer.bestStreak || 0),
    };
    profiles[merged.id] = merged;
    saveProfiles(profiles);
    return { ok: true, profile: merged, isNew: localRes.isNew, leaderboard: serverEntries };
  }

  return { ...localRes, leaderboard: serverEntries };
}

export function quickSwitchPlayer(playerId: string): PlayerProfile | null {
  const profiles = loadProfiles();
  const target = profiles[playerId];
  if (!target) return null;
  const updated: PlayerProfile = {
    ...target,
    lastScore: target.lastScore ?? target.bestScore ?? 0,
    lastLoginAt: Date.now(),
  };
  profiles[playerId] = updated;
  saveProfiles(profiles);
  setActivePlayerId(playerId);
  return updated;
}

export function logoutPlayer() {
  setActivePlayerId(null);
}

export function recordRadicalAnswerForPlayer(
  playerId: string,
  radicalId: number,
  isCorrect: boolean
): PlayerProfile | null {
  const profiles = loadProfiles();
  const player = profiles[playerId];
  if (!player) return null;

  const prev = player.radicalProgress[radicalId] ?? {
    radicalId,
    attempts: 0,
    correct: 0,
    streak: 0,
    lastReviewedAt: 0,
  };

  const nextProgress: RadicalProgress = {
    radicalId,
    attempts: prev.attempts + 1,
    correct: prev.correct + (isCorrect ? 1 : 0),
    streak: isCorrect ? prev.streak + 1 : 0,
    lastReviewedAt: Date.now(),
  };

  const updated: PlayerProfile = {
    ...player,
    radicalProgress: {
      ...player.radicalProgress,
      [radicalId]: nextProgress,
    },
  };

  profiles[playerId] = updated;
  saveProfiles(profiles);
  return updated;
}

export function recordGameRunForPlayer(
  playerId: string,
  summary: Omit<RunSummary, 'isNewBest'>
): { profile: PlayerProfile; isNewBest: boolean } | null {
  const profiles = loadProfiles();
  const player = profiles[playerId];
  if (!player) return null;

  const isNewBest = summary.score > player.bestScore;
  const updated: PlayerProfile = {
    ...player,
    bestScore: Math.max(player.bestScore, summary.score),
    lastScore: summary.score,
    lastLoginAt: Date.now(),
    totalGames: player.totalGames + 1,
    totalPipesCleared: player.totalPipesCleared + summary.pipesCleared,
    totalQuestions: player.totalQuestions + summary.quizTotal,
    totalCorrect: player.totalCorrect + summary.quizCorrect,
    bestStreak: Math.max(player.bestStreak, summary.maxStreak),
  };

  profiles[playerId] = updated;
  saveProfiles(profiles);
  return { profile: updated, isNewBest };
}

export async function submitRunToServer(
  profile: PlayerProfile,
  run: Omit<RunSummary, 'isNewBest'>
): Promise<LeaderboardEntry[] | null> {
  try {
    const resp = await fetch('/api/players/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: profile.id,
        username: profile.username,
        score: run.score,
        pipesCleared: run.pipesCleared,
        quizCorrect: run.quizCorrect,
        quizTotal: run.quizTotal,
        maxStreak: run.maxStreak,
        masteredCount: countMasteredRadicals(profile),
        missedRadicalIds: run.missedRadicalsInRun,
      }),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    return Array.isArray(data.entries) ? data.entries : null;
  } catch {
    return null;
  }
}

export async function syncLocalProfilesToServer(): Promise<LeaderboardEntry[] | null> {
  const localProfiles = Object.values(loadProfiles());
  if (localProfiles.length === 0) {
    return fetchSharedLeaderboard();
  }
  try {
    const payload = localProfiles.map((p) => ({
      id: p.id,
      username: p.username,
      createdAt: p.createdAt,
      lastLoginAt: p.lastLoginAt,
      bestScore: p.bestScore,
      lastScore: p.lastScore ?? p.bestScore ?? 0,
      totalGames: p.totalGames,
      totalQuestions: p.totalQuestions,
      totalCorrect: p.totalCorrect,
      masteredCount: countMasteredRadicals(p),
      bestStreak: p.bestStreak,
    }));

    const resp = await fetch('/api/players/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profiles: payload }),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    return Array.isArray(data.entries) ? data.entries : null;
  } catch {
    return null;
  }
}

export async function fetchSharedLeaderboard(): Promise<LeaderboardEntry[]> {
  const localEntries = getLoggedInLeaderboard();
  try {
    const resp = await fetch('/api/leaderboard');
    if (!resp.ok) return localEntries;
    const data = await resp.json();
    if (!Array.isArray(data.entries)) return localEntries;

    // Merge any local-only names that haven't synced yet so nothing is ever missing
    const byName = new Map<string, LeaderboardEntry>();
    for (const item of data.entries as LeaderboardEntry[]) {
      byName.set(item.username.trim().toLowerCase(), item);
    }
    for (const local of localEntries) {
      const key = local.username.trim().toLowerCase();
      if (!byName.has(key)) {
        byName.set(key, local);
      }
    }

    return Array.from(byName.values()).sort((a, b) => {
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      if (b.lastScore !== a.lastScore) return b.lastScore - a.lastScore;
      if (b.masteredCount !== a.masteredCount) return b.masteredCount - a.masteredCount;
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      return b.lastLoginAt - a.lastLoginAt;
    });
  } catch {
    return localEntries;
  }
}

export function getLoggedInLeaderboard(): LeaderboardEntry[] {
  const profiles = Object.values(loadProfiles());
  return profiles
    .map((p) => {
      const accuracy =
        p.totalQuestions > 0 ? Math.round((p.totalCorrect / p.totalQuestions) * 100) : 0;
      const masteredCount = countMasteredRadicals(p);
      return {
        playerId: p.id,
        username: p.username,
        bestScore: p.bestScore,
        lastScore: p.lastScore ?? p.bestScore ?? 0,
        accuracy,
        masteredCount,
        bestStreak: p.bestStreak,
        totalGames: p.totalGames,
        lastLoginAt: p.lastLoginAt,
      };
    })
    .sort((a, b) => {
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      if (b.lastScore !== a.lastScore) return b.lastScore - a.lastScore;
      if (b.masteredCount !== a.masteredCount) return b.masteredCount - a.masteredCount;
      return b.accuracy - a.accuracy;
    });
}

export function pickAdaptiveRadical(
  profile: PlayerProfile | null,
  recentRadicalIds: number[]
): Radical {
  const candidates = RADICALS_25.filter((r) => !recentRadicalIds.slice(-4).includes(r.id));
  const pool = candidates.length > 0 ? candidates : RADICALS_25;

  if (!profile) {
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const weighted: { radical: Radical; weight: number }[] = pool.map((radical) => {
    const progress = profile.radicalProgress[radical.id];
    const level = getMasteryLevel(progress);
    let weight = 3;
    if (level === 'new') weight = 5;
    else if (level === 'learning') weight = 4;
    else weight = 1.2;

    if (progress && progress.attempts > 0) {
      const wrongCount = Math.max(0, progress.attempts - progress.correct);
      const acc = progress.correct / progress.attempts;
      if (acc < 0.6 || wrongCount >= 2) weight += 4;
    }
    return { radical, weight };
  });

  const totalWeight = weighted.reduce((acc, item) => acc + item.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const item of weighted) {
    roll -= item.weight;
    if (roll <= 0) return item.radical;
  }
  return pool[0];
}

export function loadSoundMuted(): boolean {
  try {
    return localStorage.getItem(SOUND_MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveSoundMuted(muted: boolean) {
  try {
    localStorage.setItem(SOUND_MUTED_KEY, String(muted));
  } catch {
    // Ignore
  }
}
