import type { GameModeType } from '../data/arcade';
import type { Card, Player, PlayerId } from './types';
import { createMatch, type EngineState } from './state';
import { choosePairedBotCard } from './partnerBot';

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

  if (mode === 'paired_auction') {
    return {
      ...base,
      statusMessage: 'Eşli İhale: Sen + Kuzey, Batı + Doğu ortak. İhale başlıyor.',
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

export function selectModeBotCard(
  mode: GameModeType,
  state: EngineState['game'],
  player: Player,
  playedCardsHistory: readonly Card[],
  trumpBroken: boolean,
  defaultChoice: Card,
  rng: () => number = Math.random,
): Card {
  if (mode !== 'paired_auction') {
    return defaultChoice;
  }
  return choosePairedBotCard(state, player, playedCardsHistory, trumpBroken, rng);
}