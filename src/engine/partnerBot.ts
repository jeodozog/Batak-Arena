import type { Card, GameState, Player, PlayerId } from './types';
import { getWinningPlay } from './rules';
import { chooseBotCard } from './bot';

export function getPartnerId(playerId: PlayerId): PlayerId {
  switch (playerId) {
    case 'south':
      return 'north';
    case 'north':
      return 'south';
    case 'west':
      return 'east';
    case 'east':
      return 'west';
  }
}

export function isSameTeam(a: PlayerId, b: PlayerId): boolean {
  return a === b || getPartnerId(a) === b;
}

/**
 * Eşli ihale modunda ortak elini dikkate alarak botun oynayacağı kartı seçer.
 * Mevcut el zaten ortağın üzerindeyse küçük/fire kartlara öncelik verir.
 */
export function choosePairedBotCard(
  state: GameState,
  player: Player,
  playedCardsHistory: readonly Card[],
  trumpBroken: boolean,
  rng: () => number = Math.random,
): Card {
  const defaultCard = chooseBotCard(
    state,
    player,
    playedCardsHistory,
    trumpBroken,
    rng,
  );

  const trick = state.round.currentTrick;
  const trumpSuit = state.round.trumpSuit ?? 'spades';

  if (trick.length === 0) {
    return defaultCard;
  }

  const winningPlay = getWinningPlay(trick, trumpSuit);
  if (!winningPlay || !isSameTeam(winningPlay.playerId, player.id)) {
    return defaultCard;
  }

  // Ortak eli önde götürüyor: elimizdeki koz olmayan en düşük kartla destekle
  const leadSuit = trick[0].card.suit;
  const sameSuitCards = player.hand.filter((c) => c.suit === leadSuit);
  const candidatePool =
    sameSuitCards.length > 0
      ? sameSuitCards
      : player.hand.filter((c) => c.suit !== trumpSuit);

  if (candidatePool.length === 0) {
    return defaultCard;
  }

  return candidatePool.slice().sort((a, b) => a.rank - b.rank)[0];
}