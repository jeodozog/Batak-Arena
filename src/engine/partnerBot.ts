import type { Card, GameState, Player, PlayerId, Suit } from './types';
import { getValidCards, getWinningPlay } from './rules';
import { PARTNER_OF } from './partnerDummy';

export interface PairedBotContext {
  state: GameState;
  player: Player;
  playedCardsHistory: readonly Card[];
  trumpBroken: boolean;
  fallbackCard: Card;
  rng?: () => number;
  dummyPlayer?: Player;
}

function getPartnerId(playerId: PlayerId): PlayerId {
  return PARTNER_OF[playerId];
}

function isSameTeam(a: PlayerId, b: PlayerId): boolean {
  return a === b || PARTNER_OF[a] === b;
}

function countSuitCards(cards: readonly Card[], suit: Suit): number {
  let count = 0;
  for (const card of cards) {
    if (card.suit === suit) count += 1;
  }
  return count;
}

function countHighCardsOutsideTrump(
  cards: readonly Card[],
  trumpSuit: Suit,
): number {
  let count = 0;
  for (const card of cards) {
    if (card.suit !== trumpSuit && card.rank >= 13) count += 1;
  }
  return count;
}

function shouldLeadTrumpWithoutBreakInPaired(
  state: GameState,
  player: Player,
  trumpCards: readonly Card[],
  trumpSuit: Suit,
  trumpBroken: boolean,
  rng: () => number,
  dummyPlayer?: Player,
): boolean {
  if (trumpBroken || trumpCards.length === 0) return false;

  const bidderId = state.round.highestBidderId;
  if (!bidderId) return false;

  const playerIsBidderTeam = isSameTeam(player.id, bidderId);
  const partner = state.players[getPartnerId(player.id)];
  const ownTrumpCount = trumpCards.length;
  const partnerTrumpCount = partner ? countSuitCards(partner.hand, trumpSuit) : 0;
  const dummyTrumpCount = dummyPlayer ? countSuitCards(dummyPlayer.hand, trumpSuit) : 0;
  const combinedTrumpEstimate = ownTrumpCount + Math.max(partnerTrumpCount, dummyTrumpCount);

  const ownSideHonors = countHighCardsOutsideTrump(player.hand, trumpSuit);
  const hasStrongTrumpLead = trumpCards.some((c) => c.rank >= 13);

  // 1) İhale takımı: koz çekerek rakipleri savunmasız bırakmak
  if (playerIsBidderTeam) {
    const bidder = state.players[bidderId];
    const teamTricks =
      bidder.tricksWon + state.players[getPartnerId(bidderId)].tricksWon;
    const remainingTricks = Math.max(1, 14 - state.round.trickNumber);
    const neededTricks = Math.max(0, state.round.highestBid - teamTricks);
    const behindPace = neededTricks >= remainingTricks - 1;

    if (combinedTrumpEstimate >= 5 && (hasStrongTrumpLead || ownTrumpCount >= 3)) {
      return rng() < 0.72;
    }

    if (behindPace && ownTrumpCount >= 2 && ownSideHonors <= 1) {
      return rng() < 0.58;
    }

    // Açık el kontrolünde çift taraflı koz baskısı varsa
    if (dummyPlayer && dummyTrumpCount >= 2 && ownTrumpCount >= 2) {
      return rng() < 0.65;
    }

    return false;
  }

  // 2) Savunma takımı: yan renklerde tutacak kart yoksa kozla tempoyu kesmek
  const hasNoSideStoppers = ownSideHonors === 0;
  if (ownTrumpCount >= 3 && hasNoSideStoppers) {
    return rng() < 0.52;
  }

  if (ownTrumpCount >= 4 && hasStrongTrumpLead) {
    return rng() < 0.4;
  }

  return false;
}

/**
 * Eşli ihale modunda ortaklık, açık el (dummy) ve koz kırılmadan koz açma
 * mantığını dikkate alarak kart seçer.
 */
export function choosePairedBotCard(ctx: PairedBotContext): Card {
  const {
    state,
    player,
    playedCardsHistory,
    trumpBroken,
    fallbackCard,
    rng = Math.random,
    dummyPlayer,
  } = ctx;

  const trumpSuit = state.round.trumpSuit;
  if (!trumpSuit) return fallbackCard;

  const trick = state.round.currentTrick;
  const allowLeadTrumpWithoutBreak = true;
  const validCards = getValidCards(
    player.hand,
    trick,
    trumpSuit,
    trumpBroken,
    allowLeadTrumpWithoutBreak,
  );

  if (validCards.length === 0) return fallbackCard;
  if (validCards.length === 1) return validCards[0];

  // El açılışı: koz kırılmamışsa hangi durumlarda kozla açmak mantıklı?
  if (trick.length === 0) {
    const trumpCards = validCards.filter((c) => c.suit === trumpSuit);
    if (
      trumpCards.length > 0 &&
      shouldLeadTrumpWithoutBreakInPaired(
        state,
        player,
        trumpCards,
        trumpSuit,
        trumpBroken,
        rng,
        dummyPlayer,
      )
    ) {
      // Güçlü koz varsa en yükseğiyle çek, yoksa en küçüğüyle yokla
      const sortedTrumps = trumpCards.slice().sort((a, b) => b.rank - a.rank);
      if (sortedTrumps[0].rank >= 13) {
        return sortedTrumps[0];
      }
      return sortedTrumps[sortedTrumps.length - 1];
    }

    return fallbackCard;
  }

  const partnerId = getPartnerId(player.id);
  const currentWinner = getWinningPlay(trick, trumpSuit);

  // Ortağın eli zaten öndeyse puanlı kartı (özellikle kozu) boşa harcama
  if (currentWinner && isSameTeam(currentWinner.playerId, partnerId)) {
    const nonTrumpValid = validCards.filter((c) => c.suit !== trumpSuit);
    const pool = nonTrumpValid.length > 0 ? nonTrumpValid : validCards;
    const sortedAsc = pool.slice().sort((a, b) => a.rank - b.rank);

    // Ortak kozla öndeyse en küçük kartı ver
    if (currentWinner.card.suit === trumpSuit) {
      return sortedAsc[0];
    }

    // Ortak yan renkte öndeyse ve elimizde aynı renkten yüksek kart varsa
    // gereksiz çakmadan kaçın
    const leadSuit = trick[0].card.suit;
    const sameLead = validCards.filter((c) => c.suit === leadSuit);
    if (sameLead.length > 0) {
      return sameLead.slice().sort((a, b) => a.rank - b.rank)[0];
    }

    return sortedAsc[0];
  }

  // Rakip öndeyse ve fallbackCard koz kırılmadan açılmış bir kartsa
  // oynanmış kart geçmişine göre en düşük geçerli kartı tercih et
  const playedTrumpCount = playedCardsHistory.filter((c) => c.suit === trumpSuit).length;
  if (playedTrumpCount >= 10 && fallbackCard.suit === trumpSuit) {
    const winningTrumps = validCards.filter((c) => {
      if (c.suit !== trumpSuit) return false;
      const testTrick = [...trick, { playerId: player.id, card: c }];
      return getWinningPlay(testTrick, trumpSuit)?.playerId === player.id;
    });
    if (winningTrumps.length > 0) {
      return winningTrumps.slice().sort((a, b) => a.rank - b.rank)[0];
    }
  }

  return fallbackCard;
}