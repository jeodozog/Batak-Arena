import type { Card, Player, PlayerId, Suit, TrickPlay } from './types';
import { SUITS } from './deck';

export const PAIRED_MIN_BID = 8;
export const SINGLE_MIN_BID = 5;
export const PAIRED_NO_BID_FALLBACK = 7;

export interface RuleOptions {
  /** El rengi bittiğinde elde koz varsa koz atma zorunluluğu (varsayılan: true) */
  requireTrumpWhenVoid?: boolean;
  /** Aynı renkte veya kozda masadaki kazananı geçme zorunluluğu (varsayılan: true) */
  enforceOvertake?: boolean;
}

export function getMinValidBid(
  currentHighestBid: number,
  baseMinBid = SINGLE_MIN_BID,
): number {
  if (currentHighestBid <= 0) return baseMinBid;
  return Math.max(baseMinBid, currentHighestBid + 1);
}

export function isValidBid(
  amount: number,
  currentHighestBid: number,
  baseMinBid = SINGLE_MIN_BID,
): boolean {
  if (amount === 0) return true;
  if (!Number.isInteger(amount)) return false;
  const minBid = getMinValidBid(currentHighestBid, baseMinBid);
  return amount >= minBid && amount <= 13;
}

export function getCurrentWinningPlay(
  currentTrick: readonly TrickPlay[],
  trumpSuit: Suit | null,
): TrickPlay | null {
  return getWinningPlay(currentTrick, trumpSuit);
}

export function getValidCards(
  hand: readonly Card[],
  currentTrick: readonly TrickPlay[],
  trumpSuit: Suit | null,
  trumpBroken: boolean,
  allowLeadTrumpWithoutBreak = false,
  options: RuleOptions = {},
): Card[] {
  if (hand.length === 0) return [];

  const requireTrumpWhenVoid = options.requireTrumpWhenVoid ?? true;
  const enforceOvertake = options.enforceOvertake ?? true;

  // El açan oyuncu
  if (currentTrick.length === 0) {
    if (allowLeadTrumpWithoutBreak || trumpBroken || !trumpSuit) {
      return hand.slice();
    }
    const nonTrump = hand.filter((c) => c.suit !== trumpSuit);
    return nonTrump.length > 0 ? nonTrump : hand.slice();
  }

  const leadSuit = currentTrick[0].card.suit;
  const currentWinner = getWinningPlay(currentTrick, trumpSuit);
  const sameSuitCards = hand.filter((c) => c.suit === leadSuit);

  // 1) El rengi elde varsa: renk uymak zorunlu; imkân varsa üstüne çık
  if (sameSuitCards.length > 0) {
    if (enforceOvertake && currentWinner && currentWinner.card.suit === leadSuit) {
      const higherSameSuit = sameSuitCards.filter(
        (c) => c.rank > currentWinner.card.rank,
      );
      if (higherSameSuit.length > 0) {
        return higherSameSuit;
      }
    }
    return sameSuitCards;
  }

  if (!trumpSuit) {
    return hand.slice();
  }

  const trumpCards = hand.filter((c) => c.suit === trumpSuit);
  if (trumpCards.length > 0 && requireTrumpWhenVoid) {
    // 2) El rengi bitti ve çakma zorunlu: masada koz varsa üstüne çık
    if (enforceOvertake && currentWinner && currentWinner.card.suit === trumpSuit) {
      const higherTrumps = trumpCards.filter(
        (c) => c.rank > currentWinner.card.rank,
      );
      if (higherTrumps.length > 0) {
        return higherTrumps;
      }
    }
    return trumpCards;
  }

  return hand.slice();
}

export function isValidMove(
  card: Card,
  hand: readonly Card[],
  currentTrick: readonly TrickPlay[],
  trumpSuit: Suit | null,
  trumpBroken: boolean,
  allowLeadTrumpWithoutBreak = false,
  options: RuleOptions = {},
): boolean {
  const valid = getValidCards(
    hand,
    currentTrick,
    trumpSuit,
    trumpBroken,
    allowLeadTrumpWithoutBreak,
    options,
  );
  return valid.some((c) => c.id === card.id);
}

export function getTrickWinner(
  trick: readonly TrickPlay[],
  trumpSuit: Suit | null,
): PlayerId | null {
  if (trick.length === 0) return null;

  const leadSuit = trick[0].card.suit;
  let winningPlay = trick[0];

  for (let i = 1; i < trick.length; i++) {
    const candidate = trick[i];
    const currentIsTrump =
      trumpSuit !== null && winningPlay.card.suit === trumpSuit;
    const candidateIsTrump =
      trumpSuit !== null && candidate.card.suit === trumpSuit;

    if (candidateIsTrump && !currentIsTrump) {
      winningPlay = candidate;
      continue;
    }

    if (currentIsTrump && !candidateIsTrump) {
      continue;
    }

    if (candidate.card.suit === winningPlay.card.suit) {
      if (candidate.card.rank > winningPlay.card.rank) {
        winningPlay = candidate;
      }
    } else if (!currentIsTrump && candidate.card.suit === leadSuit) {
      winningPlay = candidate;
    }
  }

  return winningPlay.playerId;
}

export function getWinningPlay(
  trick: readonly TrickPlay[],
  trumpSuit: Suit | null,
): TrickPlay | null {
  const winnerId = getTrickWinner(trick, trumpSuit);
  if (!winnerId) return null;
  return trick.find((p) => p.playerId === winnerId) ?? null;
}

export function calculateRoundScoreDelta(
  player: Player,
  highestBidderId: PlayerId,
  highestBid: number,
  zeroTrickPenalty = false,
): number {
  if (player.id === highestBidderId) {
    return player.tricksWon >= highestBid ? highestBid : -highestBid;
  }
  if (player.tricksWon === 0 && zeroTrickPenalty) {
    return -5;
  }
  return player.tricksWon;
}

export function getAllSuits(): readonly Suit[] {
  return SUITS;
}