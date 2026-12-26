import type { BadgeId, TableThemeId } from '../data/rewards';

export interface UserProfile {
  username: string;
  isGuest: boolean;
}

export interface StageRecord {
  stars: number; // 0..3
  bestTricks: number;
  bestScore: number;
}

export interface LeaderboardEntry {
  username: string;
  score: number;
  tricks: number;
  date: string;
}

export interface ArcadeProgress {
  stages: Record<string, StageRecord>; // stageId -> kayıt
  unlockedStageIndex: number; // 0'dan başlar
  spentStars: number;
  unlockedThemes: TableThemeId[];
  unlockedBadges: BadgeId[];
  equippedTheme: TableThemeId;
  equippedBadge: BadgeId;
}

const USER_KEY = 'batak_arena_user_v1';
const PROGRESS_KEY = 'batak_arena_arcade_progress_v1';
const LEADERBOARD_KEY = 'batak_arena_leaderboard_v1';

const DEFAULT_PROGRESS: ArcadeProgress = {
  stages: {},
  unlockedStageIndex: 0,
  spentStars: 0,
  unlockedThemes: ['emerald'],
  unlockedBadges: ['none'],
  equippedTheme: 'emerald',
  equippedBadge: 'none',
};

export function saveUser(user: UserProfile): void {
  try {
    if (user.isGuest) {
      window.sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
      window.localStorage.setItem(USER_KEY, JSON.stringify(user));
    }
  } catch {
    // Yok say
  }
}

export function loadUser(): UserProfile | null {
  try {
    const raw =
      window.localStorage.getItem(USER_KEY) ??
      window.sessionStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export function logoutUser(): void {
  try {
    window.localStorage.removeItem(USER_KEY);
    window.sessionStorage.removeItem(USER_KEY);
  } catch {
    // Yok say
  }
}

function normalizeProgress(rawObj: Partial<ArcadeProgress> | null): ArcadeProgress {
  if (!rawObj) return { ...DEFAULT_PROGRESS };
  const unlockedThemes: TableThemeId[] = Array.from(
    new Set(['emerald', ...(rawObj.unlockedThemes ?? [])]),
  );
  const unlockedBadges: BadgeId[] = Array.from(
    new Set(['none', ...(rawObj.unlockedBadges ?? [])]),
  );
  return {
    stages: rawObj.stages ?? {},
    unlockedStageIndex: rawObj.unlockedStageIndex ?? 0,
    spentStars: rawObj.spentStars ?? 0,
    unlockedThemes,
    unlockedBadges,
    equippedTheme: unlockedThemes.includes(rawObj.equippedTheme ?? 'emerald')
      ? (rawObj.equippedTheme ?? 'emerald')
      : 'emerald',
    equippedBadge: unlockedBadges.includes(rawObj.equippedBadge ?? 'none')
      ? (rawObj.equippedBadge ?? 'none')
      : 'none',
  };
}

export function getTotalEarnedStars(progress: ArcadeProgress): number {
  return Object.values(progress.stages).reduce((sum, rec) => sum + rec.stars, 0);
}

export function getAvailableStars(progress: ArcadeProgress): number {
  return Math.max(0, getTotalEarnedStars(progress) - progress.spentStars);
}

function persistProgress(user: UserProfile, progress: ArcadeProgress): void {
  if (user.isGuest) return;
  try {
    window.localStorage.setItem(
      `${PROGRESS_KEY}_${user.username}`,
      JSON.stringify(progress),
    );
  } catch {
    // Yok say
  }
}

export function loadArcadeProgress(user: UserProfile | null): ArcadeProgress {
  if (!user || user.isGuest) {
    return { ...DEFAULT_PROGRESS };
  }
  try {
    const raw = window.localStorage.getItem(`${PROGRESS_KEY}_${user.username}`);
    if (!raw) return { ...DEFAULT_PROGRESS };
    return normalizeProgress(JSON.parse(raw) as Partial<ArcadeProgress>);
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveArcadeStageResult(
  user: UserProfile,
  stageId: string,
  stageGlobalIndex: number,
  tricks: number,
  score: number,
  starTargets: [number, number, number],
): ArcadeProgress {
  const earnedStars =
    tricks >= starTargets[2]
      ? 3
      : tricks >= starTargets[1]
        ? 2
        : tricks >= starTargets[0]
          ? 1
          : 0;

  if (user.isGuest) {
    return { ...DEFAULT_PROGRESS };
  }

  const current = loadArcadeProgress(user);
  const prev = current.stages[stageId];

  const updated: ArcadeProgress = {
    ...current,
    stages: {
      ...current.stages,
      [stageId]: {
        stars: Math.max(prev?.stars ?? 0, earnedStars),
        bestTricks: Math.max(prev?.bestTricks ?? 0, tricks),
        bestScore: Math.max(prev?.bestScore ?? 0, score),
      },
    },
    unlockedStageIndex:
      earnedStars >= 1
        ? Math.max(current.unlockedStageIndex, stageGlobalIndex + 1)
        : current.unlockedStageIndex,
  };

  persistProgress(user, updated);

  updateLeaderboard(stageId, {
    username: user.username,
    score,
    tricks,
    date: new Date().toLocaleDateString('tr-TR'),
  });

  return updated;
}

export function buyOrEquipTheme(
  user: UserProfile,
  themeId: TableThemeId,
  cost: number,
): { ok: boolean; error?: string; progress: ArcadeProgress } {
  const current = loadArcadeProgress(user);
  if (user.isGuest) {
    return {
      ok: false,
      error: 'Misafir girişinde mağaza satın alımı kaydedilmez.',
      progress: current,
    };
  }

  const alreadyUnlocked = current.unlockedThemes.includes(themeId);
  if (alreadyUnlocked) {
    const updated: ArcadeProgress = { ...current, equippedTheme: themeId };
    persistProgress(user, updated);
    return { ok: true, progress: updated };
  }

  const available = getAvailableStars(current);
  if (available < cost) {
    return {
      ok: false,
      error: `Yetersiz yıldız. Gerekli: ${cost}, Mevcut: ${available}.`,
      progress: current,
    };
  }

  const updated: ArcadeProgress = {
    ...current,
    spentStars: current.spentStars + cost,
    unlockedThemes: [...current.unlockedThemes, themeId],
    equippedTheme: themeId,
  };
  persistProgress(user, updated);
  return { ok: true, progress: updated };
}

export function buyOrEquipBadge(
  user: UserProfile,
  badgeId: BadgeId,
  cost: number,
): { ok: boolean; error?: string; progress: ArcadeProgress } {
  const current = loadArcadeProgress(user);
  if (user.isGuest) {
    return {
      ok: false,
      error: 'Misafir girişinde mağaza satın alımı kaydedilmez.',
      progress: current,
    };
  }

  const alreadyUnlocked = current.unlockedBadges.includes(badgeId);
  if (alreadyUnlocked) {
    const updated: ArcadeProgress = { ...current, equippedBadge: badgeId };
    persistProgress(user, updated);
    return { ok: true, progress: updated };
  }

  const available = getAvailableStars(current);
  if (available < cost) {
    return {
      ok: false,
      error: `Yetersiz yıldız. Gerekli: ${cost}, Mevcut: ${available}.`,
      progress: current,
    };
  }

  const updated: ArcadeProgress = {
    ...current,
    spentStars: current.spentStars + cost,
    unlockedBadges: [...current.unlockedBadges, badgeId],
    equippedBadge: badgeId,
  };
  persistProgress(user, updated);
  return { ok: true, progress: updated };
}

export function loadLeaderboard(stageId: string): LeaderboardEntry[] {
  try {
    const raw = window.localStorage.getItem(`${LEADERBOARD_KEY}_${stageId}`);
    return raw ? (JSON.parse(raw) as LeaderboardEntry[]) : [];
  } catch {
    return [];
  }
}

function updateLeaderboard(stageId: string, entry: LeaderboardEntry): void {
  const list = loadLeaderboard(stageId);
  list.push(entry);
  list.sort((a, b) => b.score - a.score || b.tricks - a.tricks);
  const top10 = list.slice(0, 10);
  try {
    window.localStorage.setItem(
      `${LEADERBOARD_KEY}_${stageId}`,
      JSON.stringify(top10),
    );
  } catch {
    // Yok say
  }
}