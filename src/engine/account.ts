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
}

const USER_KEY = 'batak_arena_user_v1';
const PROGRESS_KEY = 'batak_arena_arcade_progress_v1';
const LEADERBOARD_KEY = 'batak_arena_leaderboard_v1';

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

export function loadArcadeProgress(user: UserProfile | null): ArcadeProgress {
  if (!user || user.isGuest) {
    return { stages: {}, unlockedStageIndex: 0 };
  }
  try {
    const raw = window.localStorage.getItem(`${PROGRESS_KEY}_${user.username}`);
    if (!raw) return { stages: {}, unlockedStageIndex: 0 };
    return JSON.parse(raw) as ArcadeProgress;
  } catch {
    return { stages: {}, unlockedStageIndex: 0 };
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
    return { stages: {}, unlockedStageIndex: 0 };
  }

  const current = loadArcadeProgress(user);
  const prev = current.stages[stageId];

  const updated: ArcadeProgress = {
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

  try {
    window.localStorage.setItem(
      `${PROGRESS_KEY}_${user.username}`,
      JSON.stringify(updated),
    );
  } catch {
    // Yok say
  }

  // Top 10 Liderlik Tablosu Güncellemesi
  updateLeaderboard(stageId, {
    username: user.username,
    score,
    tricks,
    date: new Date().toLocaleDateString('tr-TR'),
  });

  return updated;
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