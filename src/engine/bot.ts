import type {
  BotPersonality,
  Card,
  GameState,
  Player,
  Suit,
  TrickPlay,
} from './types';
import { getMinValidBid, getValidCards, getWinningPlay } from './rules';
import { SUITS } from './deck';

export interface HandEvaluation {
  bestSuit: Suit;
  estimatedTricks: number;
  suitScores: Record<Suit, number>;
}

const PERSONALITY_CONFIG: Record<
  BotPersonality,
  {
    bidOffset: number;
    partnerBaseTricks: number;
    riskFactor: number;
    randomness: number;
    pairedAggression: number;
    pairedCap: number;
  }
> = {
  cautious: {
    bidOffset: -0.45,
    partnerBaseTricks: 2.5,
    riskFactor: 0.45,
    randomness: 0.3,
    pairedAggression: 0.42,
    pairedCap: 10,
  },
  balanced: {
    bidOffset: 0.0,
    partnerBaseTricks: 3.1,
    riskFactor: 0.78,
    randomness: 0.42,
    pairedAggression: 0.65,
    pairedCap: 11,
  },
  aggressive: {
    bidOffset: 0.55,
    partnerBaseTricks: 3.6,
    riskFactor: 1.2,
    randomness: 0.55,
    pairedAggression: 0.82,
    pairedCap: 12,
  },
};

export function evaluateHandForSuit(hand: readonly Card[], trumpSuit: Suit): number {
  let score = 0;

  for (const suit of SUITS) {
    const cards = hand.filter((c) => c.suit === suit);
    const count = cards.length;
    const hasAce = cards.some((c) => c.rank === 14);
    const hasKing = cards.some((c) => c.rank === 13);
    const hasQueen = cards.some((c) => c.rank === 12);

    if (suit === trumpSuit) {
      score += count * 0.85;
      if (hasAce) score += 0.95;
      if (hasKing) score += 0.65;
      if (hasQueen) score += 0.35;
    } else {
      if (hasAce) score += 0.9;
      if (hasKing && count >= 2) score += 0.5;
      if (hasQueen && count >= 3) score += 0.22;
      if (count === 0) score += 0.55;
      if (count === 1 && !hasAce) score += 0.28;
    }
  }

  return score;
}

export function evaluateHand(hand: readonly Card[]): HandEvaluation {
  const suitScores = {} as Record<Suit, number>;
  let bestSuit: Suit = 'spades';
  let bestScore = -Infinity;

  for (const suit of SUITS) {
    const s = evaluateHandForSuit(hand, suit);
    suitScores[suit] = s;
    if (s > bestScore) {
      bestScore = s;
      bestSuit = suit;
    }
  }

  const estimatedTricks = Math.max(0, Math.min(13, Math.round(bestScore * 0.8)));

  return {
    bestSuit,
    estimatedTricks,
    suitScores,
  };
}

export function chooseBotBid(
  state: GameState,
  player: Player,
  baseMinBid = 8,
  rng: () => number = Math.random,
  isPairedAuction = false,
): number {
  const minBid = getMinValidBid(state.round.highestBid, baseMinBid);
  if (minBid > 13) return 0;

  const personality: BotPersonality = player.personality ?? 'balanced';
  const cfg = PERSONALITY_CONFIG[personality];
  const evalResult = evaluateHand(player.hand);

  const scores = Object.values(state.players).map((p) => p.score);
  const leaderScore = Math.max(...scores);
  const deficit = leaderScore - player.score;

  const positionBonus = state.round.bidHistory.length >= 2 ? 0.3 : 0.1;
  const riskBonus =
    deficit > 8 ? Math.min(1.4, ((deficit - 8) / 25) * cfg.riskFactor) : 0;
  const jitter = (rng() - 0.5) * 2 * cfg.randomness;

  if (isPairedAuction) {
    const partnerSwing = (rng() - 0.45) * 1.1;
    const partnerEstimate = Math.max(
      1.8,
      Math.min(4.2, cfg.partnerBaseTricks + partnerSwing),
    );
    const rawEstimate =
      evalResult.estimatedTricks +
      partnerEstimate +
      cfg.bidOffset +
      positionBonus +
      riskBonus +
      jitter;

    const cappedEstimate = Math.min(cfg.pairedCap, rawEstimate);
    const openThreshold = Math.max(minBid, 8);

    if (state.round.highestBid === 0) {
      if (cappedEstimate >= openThreshold) {
        return Math.max(openThreshold, Math.min(13, Math.round(cappedEstimate)));
      }
      if (rng() < cfg.pairedAggression * 0.3 && evalResult.estimatedTricks >= 3) {
        return openThreshold;
      }
      return 0;
    }

    if (cappedEstimate < minBid - 0.15) {
      return 0;
    }
    if (minBid >= 11 && rng() > cfg.pairedAggression * 0.7) {
      return 0;
    }
    return Math.max(minBid, Math.min(cfg.pairedCap, Math.round(cappedEstimate)));
  }

  const targetBid = Math.round(
    evalResult.estimatedTricks + cfg.bidOffset + positionBonus + riskBonus + jitter,
  );

  if (targetBid < minBid) {
    return 0;
  }

  return Math.min(13, targetBid);
}

export function chooseBotTrump(player: Player): Suit {
  return evaluateHand(player.hand).bestSuit;
}

function countPlayedCardsBySuit(
  playedCards: readonly Card[],
  currentTrick: readonly TrickPlay[],
): Record<Suit, number> {
  const counts: Record<Suit, number> = {
    spades: 0,
    hearts: 0,
    diamonds: 0,
    clubs: 0,
  };

  for (const c of playedCards) counts[c.suit] += 1;
  for (const play of currentTrick) counts[play.card.suit] += 1;

  return counts;
}

export function chooseBotCard(
  state: GameState,
  player: Player,
  playedCardsHistory: readonly Card[],
  trumpBroken: boolean,
  rng: () => number = Math.random,
  allowLeadTrumpWithoutBreak = false,
): Card {
  const trumpSuit = state.round.trumpSuit ?? 'spades';
  const trick = state.round.currentTrick;
  const validCards = getValidCards(
    player.hand,
    trick,
    trumpSuit,
    trumpBroken,
    allowLeadTrumpWithoutBreak,
  );

  if (validCards.length === 1) {
    return validCards[0];
  }

  const personality: BotPersonality = player.personality ?? 'balanced';
  const cfg = PERSONALITY_CONFIG[personality];
  const playedCounts = countPlayedCardsBySuit(playedCardsHistory, trick);

  if (trick.length === 0) {
    const nonTrumps = validCards.filter((c) => c.suit !== trumpSuit);
    const pool = nonTrumps.length > 0 ? nonTrumps : validCards;
    const sorted = pool.slice().sort((a, b) => b.rank - a.rank);

    if (personality === 'aggressive') {
      return rng() < 0.78 ? sorted[0] : sorted[Math.min(1, sorted.length - 1)];
    }

    const safest = sorted.slice().sort((a, b) => {
      const aLeft = 13 - playedCounts[a.suit];
      const bLeft = 13 - playedCounts[b.suit];
      if (bLeft !== aLeft) return bLeft - aLeft;
      return b.rank - a.rank;
    });

    return rng() < 0.75 ? safest[0] : sorted[sorted.length - 1];
  }

  const leadSuit = trick[0].card.suit;

  const winningCandidates = validCards.filter((card) => {
    const testTrick: TrickPlay[] = [...trick, { playerId: player.id, card }];
    return getWinningPlay(testTrick, trumpSuit)?.playerId === player.id;
  });

  const isBidder = state.round.highestBidderId === player.id;
  const needsMoreTricks = isBidder && player.tricksWon < state.round.highestBid;
  const wantToWin =
    winningCandidates.length > 0 &&
    (needsMoreTricks ||
      leadSuit === trumpSuit ||
      rng() < 0.65 + cfg.riskFactor * 0.15);

  if (wantToWin) {
    const nonTrumpWinners = winningCandidates.filter((c) => c.suit !== trumpSuit);
    const pool = nonTrumpWinners.length > 0 ? nonTrumpWinners : winningCandidates;
    return pool.slice().sort((a, b) => a.rank - b.rank)[0];
  }

  const nonTrumps = validCards.filter((c) => c.suit !== trumpSuit);
  const discardPool = nonTrumps.length > 0 ? nonTrumps : validCards;
  return discardPool.slice().sort((a, b) => a.rank - b.rank)[0];
}