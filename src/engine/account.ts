import type { BadgeId, TableThemeId } from '../data/rewards';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface UserProfile {
  id?: string;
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
  if (isSupabaseConfigured && supabase) {
    void supabase.auth.signOut();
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
  regionId = 1,
  tableNumber = 1,
  missionPassed = false,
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

  // Supabase oturumu varsa arka planda buluta da gönder
  if (isSupabaseConfigured && supabase && user.id) {
    void supabase.rpc('submit_arcade_result', {
      p_stage_id: stageId,
      p_region_id: regionId,
      p_table_number: tableNumber,
      p_tricks: tricks,
      p_score: score,
      p_star_targets: starTargets,
      p_mission_passed: missionPassed,
    });
  }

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
    if (isSupabaseConfigured && supabase && user.id) {
      void supabase.rpc('purchase_reward', {
        p_kind: 'theme',
        p_item_id: themeId,
        p_cost: cost,
      });
    }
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

  if (isSupabaseConfigured && supabase && user.id) {
    void supabase.rpc('purchase_reward', {
      p_kind: 'theme',
      p_item_id: themeId,
      p_cost: cost,
    });
  }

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
    if (isSupabaseConfigured && supabase && user.id) {
      void supabase.rpc('purchase_reward', {
        p_kind: 'badge',
        p_item_id: badgeId,
        p_cost: cost,
      });
    }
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

  if (isSupabaseConfigured && supabase && user.id) {
    void supabase.rpc('purchase_reward', {
      p_kind: 'badge',
      p_item_id: badgeId,
      p_cost: cost,
    });
  }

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

/* ============================================================================
 * SUPABASE BULUT (ASYNC) FONKSİYONLARI — Offline'da localStorage'a düşer
 * ============================================================================ */

export async function signUpWithEmail(
  email: string,
  password: string,
  username: string,
): Promise<{ ok: boolean; user?: UserProfile; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase yapılandırılmamış.' };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { username },
    },
  });

  if (error || !data.user) {
    return { ok: false, error: error?.message ?? 'Kayıt başarısız.' };
  }

  const profile: UserProfile = {
    id: data.user.id,
    username,
    isGuest: false,
  };
  saveUser(profile);
  return { ok: true, user: profile };
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<{ ok: boolean; user?: UserProfile; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase yapılandırılmamış.' };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return { ok: false, error: error?.message ?? 'Giriş başarısız.' };
  }

  const { data: profileRow } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', data.user.id)
    .single();

  const profile: UserProfile = {
    id: data.user.id,
    username:
      profileRow?.username ??
      (data.user.user_metadata?.username as string | undefined) ??
      email.split('@')[0],
    isGuest: false,
  };

  saveUser(profile);
  return { ok: true, user: profile };
}

export async function loadArcadeProgressRemote(
  user: UserProfile | null,
): Promise<ArcadeProgress> {
  const local = loadArcadeProgress(user);
  if (!user || user.isGuest || !user.id || !isSupabaseConfigured || !supabase) {
    return local;
  }

  const [{ data: profileRow, error: profileErr }, { data: stageRows, error: stageErr }] =
    await Promise.all([
      supabase
        .from('profiles')
        .select(
          'spent_stars, unlocked_themes, unlocked_badges, equipped_theme, equipped_badge',
        )
        .eq('id', user.id)
        .single(),
      supabase
        .from('arcade_stage_progress')
        .select('stage_id, stars, best_tricks, best_score')
        .eq('user_id', user.id),
    ]);

  if (profileErr || stageErr || !profileRow) {
    return local;
  }

  const stages: Record<string, StageRecord> = { ...local.stages };
  let completedCount = 0;

  for (const row of stageRows ?? []) {
    stages[row.stage_id] = {
      stars: Math.max(stages[row.stage_id]?.stars ?? 0, row.stars),
      bestTricks: Math.max(stages[row.stage_id]?.bestTricks ?? 0, row.best_tricks),
      bestScore: Math.max(stages[row.stage_id]?.bestScore ?? 0, row.best_score),
    };
    if (row.stars >= 1) {
      completedCount += 1;
    }
  }

  const merged = normalizeProgress({
    stages,
    unlockedStageIndex: Math.max(local.unlockedStageIndex, completedCount),
    spentStars: profileRow.spent_stars ?? local.spentStars,
    unlockedThemes: (profileRow.unlocked_themes as TableThemeId[]) ?? local.unlockedThemes,
    unlockedBadges: (profileRow.unlocked_badges as BadgeId[]) ?? local.unlockedBadges,
    equippedTheme: (profileRow.equipped_theme as TableThemeId) ?? local.equippedTheme,
    equippedBadge: (profileRow.equipped_badge as BadgeId) ?? local.equippedBadge,
  });

  persistProgress(user, merged);
  return merged;
}

export async function loadLeaderboardRemote(
  stageId: string,
): Promise<LeaderboardEntry[]> {
  if (!isSupabaseConfigured || !supabase) {
    return loadLeaderboard(stageId);
  }

  const { data, error } = await supabase.rpc('get_stage_top10', {
    p_stage_id: stageId,
  });

  if (error || !data) {
    return loadLeaderboard(stageId);
  }

  const remoteList: LeaderboardEntry[] = (
    data as Array<{
      username: string;
      score: number;
      tricks: number;
      created_at: string;
    }>
  ).map((row) => ({
    username: row.username,
    score: row.score,
    tricks: row.tricks,
    date: new Date(row.created_at).toLocaleDateString('tr-TR'),
  }));

  try {
    window.localStorage.setItem(
      `${LEADERBOARD_KEY}_${stageId}`,
      JSON.stringify(remoteList),
    );
  } catch {
    // Yok say
  }

  return remoteList;
}