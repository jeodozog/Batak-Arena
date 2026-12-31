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
 * Eşli ihale modunda ortak elini ve (varsa) masadaki açık eli (dummy)
 * dikkate alarak botun oynayacağı kartı seçer.
 */
export function choosePairedBotCard(
  state: GameState,
  player: Player,
  playedCardsHistory: readonly Card[],
  trumpBroken: boolean,
  rng: () => number = Math.random,
  dummyPlayer?: Player | null,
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
  const leadSuit = trick[0]?.card.suit;

  const dummySameTeam =
    dummyPlayer != null && isSameTeam(dummyPlayer.id, player.id);
  const dummyOpponent =
    dummyPlayer != null && !isSameTeam(dummyPlayer.id, player.id);

  // 1) Rakip takımdaki botlar açık eli (dummy) görerek oyunlarını şekillendirir
  if (dummyOpponent && dummyPlayer) {
    if (trick.length === 0) {
      // Açık elde koz yoksa ve elimizde koz/yüksek kağıt varsa defaultChoice uygundur;
      // açık elde koz varsa rakip botlar koz kırmayı zorlamadan düşük kartla açabilir.
      const dummyHasTrump = dummyPlayer.hand.some((c) => c.suit === trumpSuit);
      if (dummyHasTrump && defaultCard.suit === trumpSuit) {
        const nonTrump = player.hand.filter((c) => c.suit !== trumpSuit);
        if (nonTrump.length > 0) {
          return nonTrump.slice().sort((a, b) => a.rank - b.rank)[0];
        }
      }
      return defaultCard;
    }

    const winningPlay = getWinningPlay(trick, trumpSuit);
    const currentWinnerIsOpponent =
      winningPlay != null && !isSameTeam(winningPlay.playerId, player.id);

    if (leadSuit) {
      const dummyHasLead = dummyPlayer.hand.some((c) => c.suit === leadSuit);
      const dummyHasTrump = dummyPlayer.hand.some((c) => c.suit === trumpSuit);
      const sameSuitCards = player.hand.filter((c) => c.suit === leadSuit);

      // Açık el bu renkte boşsa ve kozla kesme ihtimali varsa, elimizdeki en düşük
      // uyumlu/kozsuz kartı atarak pahalı kartlarımızı koru.
      if (!dummyHasLead && dummyHasTrump && currentWinnerIsOpponent) {
        const pool =
          sameSuitCards.length > 0
            ? sameSuitCards
            : player.hand.filter((c) => c.suit !== trumpSuit);
        if (pool.length > 0) {
          return pool.slice().sort((a, b) => a.rank - b.rank)[0];
        }
      }
    }
  }

  // 2) Ortak elini dikkate alma
  if (trick.length === 0) {
    if (dummySameTeam && dummyPlayer) {
      const dummyHasHighTrump = dummyPlayer.hand.some(
        (c) => c.suit === trumpSuit && c.rank >= 12,
      );
      if (!dummyHasHighTrump && defaultCard.suit === trumpSuit) {
        const nonTrump = player.hand.filter((c) => c.suit !== trumpSuit);
        if (nonTrump.length > 0) {
          return nonTrump.slice().sort((a, b) => a.rank - b.rank)[0];
        }
      }
    }
    return defaultCard;
  }

  const winningPlay = getWinningPlay(trick, trumpSuit);
  if (!winningPlay || !isSameTeam(winningPlay.playerId, player.id)) {
    return defaultCard;
  }

  // Ortak eli önde götürüyor: elimizdeki koz olmayan en düşük kartla destekle
  const sameSuitCards =
    leadSuit != null ? player.hand.filter((c) => c.suit === leadSuit) : [];
  const candidatePool =
    sameSuitCards.length > 0
      ? sameSuitCards
      : player.hand.filter((c) => c.suit !== trumpSuit);

  if (candidatePool.length === 0) {
    return defaultCard;
  }

  return candidatePool.slice().sort((a, b) => a.rank - b.rank)[0];
}