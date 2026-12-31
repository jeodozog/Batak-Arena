import type { GameModeType } from '../data/arcade';
import type { Card, GameState, Player, PlayerId } from './types';
import { getValidCards } from './rules';
import { createMatch, type EngineState } from './state';
import { choosePairedBotCard, getPartnerId } from './partnerBot';
import { getDummyPlayerId } from './partnerDummy';

export interface TeamBidSummary {
  team: 'ns' | 'ew';
  label: string;
  tricks: number;
  target: number;
}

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
      statusMessage:
        'Eşli İhale: Sen + Kuzey, Batı + Doğu ortak. En az ihale 8 (herkes pas geçerse ilk oyuncu 7 ile alır).',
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

export function getTeamTricks(
  players: Record<PlayerId, Player>,
): { ns: number; ew: number } {
  return {
    ns: (players.south?.tricksWon ?? 0) + (players.north?.tricksWon ?? 0),
    ew: (players.west?.tricksWon ?? 0) + (players.east?.tricksWon ?? 0),
  };
}

export function getBidderTeamSummary(
  players: Record<PlayerId, Player>,
  highestBidderId: PlayerId | null,
  highestBid: number,
): TeamBidSummary | null {
  if (!highestBidderId) return null;

  const isNs = highestBidderId === 'south' || highestBidderId === 'north';
  const teamTricks = getTeamTricks(players);

  return {
    team: isNs ? 'ns' : 'ew',
    label: isNs ? 'Sen + Kuzey' : 'Doğu + Batı',
    tricks: isNs ? teamTricks.ns : teamTricks.ew,
    target: highestBid,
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
  dummyPlayer?: Player | null,
): Card {
  if (mode !== 'paired_auction' || !state.round.trumpSuit) {
    return defaultChoice;
  }

  const dummyId = getDummyPlayerId({
    mode: 'paired_auction',
    highestBidderId: state.round.highestBidderId,
    turnId: state.round.turnId,
    phase: state.phase,
  });
  const effectiveDummy =
    dummyPlayer ?? (dummyId ? state.players[dummyId] : undefined);

  const candidate = choosePairedBotCard(
    state,
    player,
    playedCardsHistory,
    trumpBroken,
    rng,
    effectiveDummy,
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

/**
 * Eşli İhale modunda tur sonu puan farklarını takımın toplam eline göre hesaplar.
 * İhale sahibi takım hedefi tutturursa +bid, batarsa -bid; rakip takım aldığı el kadar puan alır.
 */
export function calculatePairedRoundDeltas(
  players: Record<PlayerId, Player>,
  bidderId: PlayerId,
  highestBid: number,
  zeroTrickPenalty = false,
): Record<PlayerId, number> {
  const bidderPartnerId = getPartnerId(bidderId);
  const bidderTeamTricks =
    players[bidderId].tricksWon + players[bidderPartnerId].tricksWon;
  const bidderTeamSucceeded = bidderTeamTricks >= highestBid;

  const deltas: Record<PlayerId, number> = {
    south: 0,
    north: 0,
    west: 0,
    east: 0,
  };

  const allIds: PlayerId[] = ['south', 'north', 'west', 'east'];
  for (const id of allIds) {
    const isBidderTeam = id === bidderId || id === bidderPartnerId;
    if (isBidderTeam) {
      deltas[id] = bidderTeamSucceeded ? highestBid : -highestBid;
    } else {
      const tricks = players[id].tricksWon;
      deltas[id] = tricks === 0 && zeroTrickPenalty ? -5 : tricks;
    }
  }

  return deltas;
}