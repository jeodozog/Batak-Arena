import type { Card, Player, PlayerId, Rank, Suit } from './types';

export const SUITS: readonly Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

const SUIT_ORDER: Record<Suit, number> = {
  spades: 0,
  hearts: 1,
  clubs: 2,
  diamonds: 3,
};

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  return deck;
}

/**
 * Yerinde (in-place) Fisher-Yates karıştırma.
 * Orijinal desteyi bozmamak için kopya üzerinde çalışır.
 */
export function shuffleDeck(
  deck: readonly Card[],
  rng: () => number = Math.random,
): Card[] {
  const copy = deck.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Oyuncunun elini renge göre gruplayıp değerine göre sıralar.
 * Koz varsa kozu en sola koymak UX açısından rahattır.
 */
export function sortHand(cards: readonly Card[], trumpSuit: Suit | null = null): Card[] {
  return cards.slice().sort((a, b) => {
    if (trumpSuit) {
      const aIsTrump = a.suit === trumpSuit ? 0 : 1;
      const bIsTrump = b.suit === trumpSuit ? 0 : 1;
      if (aIsTrump !== bIsTrump) return aIsTrump - bIsTrump;
    }
    const suitDiff = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
    if (suitDiff !== 0) return suitDiff;
    return b.rank - a.rank;
  });
}

export function getNextPlayerId(
  order: readonly PlayerId[],
  currentId: PlayerId,
  steps = 1,
): PlayerId {
  const idx = order.indexOf(currentId);
  return order[(idx + steps) % order.length];
}

/**
 * Dağıtıcının solundan başlayarak 52 kartı 4 oyuncuya 13'er dağıtır.
 */
export function dealCards(
  players: Record<PlayerId, Player>,
  order: readonly PlayerId[],
  dealerId: PlayerId,
  rng: () => number = Math.random,
): Record<PlayerId, Player> {
  const shuffled = shuffleDeck(createDeck(), rng);
  const startIndex = (order.indexOf(dealerId) + 1) % order.length;

  const hands: Record<PlayerId, Card[]> = {
    south: [],
    west: [],
    north: [],
    east: [],
  };

  for (let i = 0; i < shuffled.length; i++) {
    const recipientId = order[(startIndex + i) % order.length];
    hands[recipientId].push(shuffled[i]);
  }

  const nextPlayers = {} as Record<PlayerId, Player>;
  for (const id of order) {
    const p = players[id];
    nextPlayers[id] = {
      ...p,
      hand: sortHand(hands[id]),
      tricksWon: 0,
      bid: null,
    };
  }

  return nextPlayers;
}

/**
 * Test ve "günün eli" için deterministik PRNG (Mulberry32).
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}