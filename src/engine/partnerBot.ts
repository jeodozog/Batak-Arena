import type { Card, GameState, Player, PlayerId } from './types';
import { getValidCards, getWinningPlay } from './rules';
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
  const trumpSuit = state.round.trumpSuit ?? 'spades';
  const trick = state.round.currentTrick;
  const leadSuit = trick[0]?.card.suit;

  const validCards = getValidCards(player.hand, trick, trumpSuit, trumpBroken);
  const defaultCard = chooseBotCard(
    state,
    player,
    playedCardsHistory,
    trumpBroken,
    rng,
  );

  if (validCards.length <= 1) {
    return validCards[0] ?? defaultCard;
  }

  const pickFromValid = (candidates: readonly Card[]): Card => {
    const filtered = candidates.filter((c) =>
      validCards.some((v) => v.id === c.id),
    );
    return filtered.length > 0 ? filtered[0] : defaultCard;
  };

  const bidderId = state.round.highestBidderId;
  const bidderPartnerId = bidderId ? getPartnerId(bidderId) : null;
  const bidderTeamTricks =
    bidderId && bidderPartnerId
      ? state.players[bidderId].tricksWon + state.players[bidderPartnerId].tricksWon
      : 0;
  const remainingTricks = Math.max(1, 14 - state.round.trickNumber);
  const bidderTeamUnderPressure =
    bidderId != null &&
    isSameTeam(player.id, bidderId) &&
    bidderTeamTricks < state.round.highestBid &&
    bidderTeamTricks + remainingTricks <= state.round.highestBid + 2;

  const dummySameTeam =
    dummyPlayer != null && isSameTeam(dummyPlayer.id, player.id);
  const dummyOpponent =
    dummyPlayer != null && !isSameTeam(dummyPlayer.id, player.id);

  // 1) Rakip takımdaki botlar açık eli (dummy) görerek oyunlarını şekillendirir
  if (dummyOpponent && dummyPlayer) {
    if (trick.length === 0) {
      const dummyHasTrump = dummyPlayer.hand.some((c) => c.suit === trumpSuit);
      if (dummyHasTrump && defaultCard.suit === trumpSuit) {
        const nonTrumpLowest = validCards
          .filter((c) => c.suit !== trumpSuit)
          .slice()
          .sort((a, b) => a.rank - b.rank);
        if (nonTrumpLowest.length > 0) {
          return pickFromValid(nonTrumpLowest);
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
      const sameSuitCards = validCards.filter((c) => c.suit === leadSuit);

      // Açık el bu renkte boşsa ve kozla kesme ihtimali varsa pahalı kartları koru
      if (!dummyHasLead && dummyHasTrump && currentWinnerIsOpponent) {
        const pool =
          sameSuitCards.length > 0
            ? sameSuitCards.slice().sort((a, b) => a.rank - b.rank)
            : validCards
                .filter((c) => c.suit !== trumpSuit)
                .slice()
                .sort((a, b) => a.rank - b.rank);
        if (pool.length > 0) {
          return pickFromValid(pool);
        }
      }
    }
  }

  // 2) Ortak elini ve ihale hedef baskısını dikkate alma
  if (trick.length === 0) {
    if (dummySameTeam && dummyPlayer) {
      const dummyHasHighTrump = dummyPlayer.hand.some(
        (c) => c.suit === trumpSuit && c.rank >= 12,
      );
      if (!dummyHasHighTrump && defaultCard.suit === trumpSuit && !bidderTeamUnderPressure) {
        const nonTrumpLowest = validCards
          .filter((c) => c.suit !== trumpSuit)
          .slice()
          .sort((a, b) => a.rank - b.rank);
        if (nonTrumpLowest.length > 0) {
          return pickFromValid(nonTrumpLowest);
        }
      }
    }
    return defaultCard;
  }

  const winningPlay = getWinningPlay(trick, trumpSuit);
  if (!winningPlay || !isSameTeam(winningPlay.playerId, player.id)) {
    return defaultCard;
  }

  // Ortak eli önde götürüyor: baskı altındaysa en düşük kozsuz kartla koru,
  // değilse en düşük uyumlu/kozsuz kartla destekle.
  const sameSuitCards =
    leadSuit != null ? validCards.filter((c) => c.suit === leadSuit) : [];
  const candidatePool =
    sameSuitCards.length > 0
      ? sameSuitCards.slice().sort((a, b) => a.rank - b.rank)
      : validCards
          .filter((c) => c.suit !== trumpSuit)
          .slice()
          .sort((a, b) => a.rank - b.rank);

  if (candidatePool.length === 0) {
    return defaultCard;
  }

  return pickFromValid(candidatePool);
}