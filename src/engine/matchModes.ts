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

export interface PairedTeamDeltaSummary {
  ns: number;
  ew: number;
  bidderSucceeded: boolean;
  bidderTeam: 'ns' | 'ew';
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
        'Eşli İhale: Kuzey + Güney ve Doğu + Batı ortak. En az ihale 8 (herkes pas geçerse ilk oyuncu 7 ile alır).',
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
    label: isNs ? 'Kuzey + Güney' : 'Doğu + Batı',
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

  const candidate = choosePairedBotCard({
    state,
    player,
    playedCardsHistory,
    trumpBroken,
    fallbackCard: defaultChoice,
    rng,
    dummyPlayer: effectiveDummy,
  });

  const validCards = getValidCards(
    player.hand,
    state.round.currentTrick,
    state.round.trumpSuit,
    trumpBroken,
    true,
  );

  return validCards.some((c) => c.id === candidate.id)
    ? candidate
    : defaultChoice;
}

/**
 * Eşli İhale takım puanlaması:
 * - İhale alan takım: hedef >= ihale ise +ihale, battıysa -ihale.
 * - Rakip takım: aldığı toplam el kadar puan.
 */
export function calculatePairedTeamDeltas(
  players: Record<PlayerId, Player>,
  bidderId: PlayerId,
  highestBid: number,
): PairedTeamDeltaSummary {
  const bidderTeam: 'ns' | 'ew' =
    bidderId === 'south' || bidderId === 'north' ? 'ns' : 'ew';

  const nsTricks = (players.south?.tricksWon ?? 0) + (players.north?.tricksWon ?? 0);
  const ewTricks = (players.west?.tricksWon ?? 0) + (players.east?.tricksWon ?? 0);

  const bidderTricks = bidderTeam === 'ns' ? nsTricks : ewTricks;
  const defenderTricks = bidderTeam === 'ns' ? ewTricks : nsTricks;

  const bidderSucceeded = bidderTricks >= highestBid;
  const bidderDelta = bidderSucceeded ? highestBid : -highestBid;
  const defenderDelta = defenderTricks;

  return {
    ns: bidderTeam === 'ns' ? bidderDelta : defenderDelta,
    ew: bidderTeam === 'ew' ? bidderDelta : defenderDelta,
    bidderSucceeded,
    bidderTeam,
  };
}

/**
 * Takım puanını çift saymamak için takım liderine (NS -> south, EW -> west)
 * net takım farkını yazar; ortağın hanesini 0 tutar.
 */
export function calculatePairedPlayerScoreDeltas(
  players: Record<PlayerId, Player>,
  bidderId: PlayerId,
  highestBid: number,
): Record<PlayerId, number> {
  const team = calculatePairedTeamDeltas(players, bidderId, highestBid);
  return {
    south: team.ns,
    north: 0,
    west: team.ew,
    east: 0,
  };
}

/**
 * Tur özeti uyumluluğu için yardımcı (getPartnerId import'u korundu).
 */
export function getPairedBidderPartnerId(bidderId: PlayerId): PlayerId {
  return getPartnerId(bidderId);
}