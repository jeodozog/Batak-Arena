import type { GameModeType } from '../data/arcade';
import type { PlayerId } from './types';
import { createMatch, type EngineState } from './state';

export function createMatchForMode(
  mode: GameModeType,
  targetScore: number,
  seed?: number,
): EngineState {
  const base = createMatch(targetScore, seed);

  if (mode === 'koz_maca') {
    return {
      ...base,
      game: {
        ...base.game,
        phase: 'playing',
        round: {
          ...base.game.round,
          highestBidderId: null,
          highestBid: 0,
          trumpSuit: 'spades',
          turnId: 'south',
        },
      },
      statusMessage: 'Koz Maça: Sabit koz Maça (♠). İlk eli sen başlatıyorsun.',
    };
  }

  return base;
}

export function getTeamScores(
  scores: Record<PlayerId, number>,
): { ns: number; ew: number } {
  return {
    ns: (scores.south ?? 0) + (scores.north ?? 0),
    ew: (scores.west ?? 0) + (scores.east ?? 0),
  };
}