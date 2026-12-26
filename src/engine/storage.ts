import type { EngineState } from './state';

const MATCH_STORAGE_KEY = 'batak_arena_match_v1';
const STATS_STORAGE_KEY = 'batak_arena_stats_v1';

export interface PlayerStats {
  matchesPlayed: number;
  matchesWon: number;
  roundsPlayed: number;
  bestScore: number;
}

const DEFAULT_STATS: PlayerStats = {
  matchesPlayed: 0,
  matchesWon: 0,
  roundsPlayed: 0,
  bestScore: 0,
};

export function saveMatchState(state: EngineState): void {
  try {
    window.localStorage.setItem(MATCH_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Gizli sekme veya kota aşımında sessizce geç
  }
}

export function loadMatchState(): EngineState | null {
  try {
    const raw = window.localStorage.getItem(MATCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EngineState;
    if (!parsed?.game?.players?.south || !parsed?.game?.round) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearMatchState(): void {
  try {
    window.localStorage.removeItem(MATCH_STORAGE_KEY);
  } catch {
    // Yok say
  }
}

export function loadPlayerStats(): PlayerStats {
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    return { ...DEFAULT_STATS, ...(JSON.parse(raw) as Partial<PlayerStats>) };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function recordMatchResult(state: EngineState): PlayerStats {
  const current = loadPlayerStats();
  const scores = Object.values(state.game.players).map((p) => p.score);
  const myScore = state.game.players.south.score;
  const maxScore = Math.max(...scores);
  const won = myScore === maxScore && myScore >= state.game.targetScore;

  const updated: PlayerStats = {
    matchesPlayed: current.matchesPlayed + 1,
    matchesWon: current.matchesWon + (won ? 1 : 0),
    roundsPlayed: current.roundsPlayed + state.game.round.roundNumber,
    bestScore: Math.max(current.bestScore, myScore),
  };

  try {
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Yok say
  }

  return updated;
}