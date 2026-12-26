import type { GameModeType } from '../data/arcade';
import type { Card, GameState, Player, PlayerId } from './types';
import { getValidCards } from './rules';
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

export function chooseBotCardForMode(
  mode: GameModeType,
  state: GameState,
  player: Player,
  playedCardsHistory: readonly Card[],
  trumpBroken: boolean,
  defaultChoice: Card,
  rng: () => number = Math.random,
): Card {
  if (mode !== 'paired_auction' || !state.round.trumpSuit) {
    return defaultChoice;
  }

  const candidate = choosePairedBotCard(
    state,
    player,
    playedCardsHistory,
    trumpBroken,
    rng,
  );

  const validCards = getValidCards(
    player.hand,
    state.round.currentTrick,
    state.round.trumpSuit,
    trumpBroken,
  );

  return validCards.some((c) => c.id === candidate.id)
    ? candidate
    : defaultChoice;
}