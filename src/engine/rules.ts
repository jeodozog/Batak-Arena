    import type { Card, Player, PlayerId, Suit, TrickPlay } from './types';

/**
 * Masadaki mevcut elin (trick) o ana kadarki en güçlü hamlesini döndürür.
 * Koz varsa en yüksek koz kazanır; koz yoksa ilk atılan rengin (leadSuit) en yüksek kartı kazanır.
 */
export function getWinningPlay(
  trick: readonly TrickPlay[],
  trumpSuit: Suit,
): TrickPlay | null {
  if (trick.length === 0) return null;

  const leadSuit = trick[0].card.suit;
  let winning = trick[0];

  for (let i = 1; i < trick.length; i++) {
    const candidate = trick[i];
    const currentIsTrump = winning.card.suit === trumpSuit;
    const candidateIsTrump = candidate.card.suit === trumpSuit;

    if (candidateIsTrump && !currentIsTrump) {
      // İlk kez koz çakıldı
      winning = candidate;
    } else if (candidateIsTrump && currentIsTrump) {
      // İkisi de koz: yüksek olan kazanır
      if (candidate.card.rank > winning.card.rank) {
        winning = candidate;
      }
    } else if (!currentIsTrump && candidate.card.suit === leadSuit) {
      // Koz yok: açılış renginin daha yüksek kartı kazanır
      if (candidate.card.rank > winning.card.rank) {
        winning = candidate;
      }
    }
  }

  return winning;
}

/**
 * Elin kazanan oyuncu ID'sini döndürür.
 */
export function getTrickWinner(
  trick: readonly TrickPlay[],
  trumpSuit: Suit,
): PlayerId | null {
  const winningPlay = getWinningPlay(trick, trumpSuit);
  return winningPlay ? winningPlay.playerId : null;
}

/**
 * İhaleli Batak'ta oyuncunun elinden oynayabileceği GEÇERLİ kartları filtreler.
 *
 * Uygulanan standart kurallar:
 * 1. Masada henüz kart yoksa (ilk oyuncu):
 *    - `trumpBroken` false ise (henüz koz bozulmadıysa) koz dışındaki kartlar oynanır.
 *    - Elde kozdan başka kart yoksa koz oynamaya izin verilir.
 * 2. Masada kart varsa (`leadSuit` belli):
 *    a) Oyuncuda `leadSuit` rengi VARSA o renkten oynamak zorundadır.
 *       - Henüz koz çakılmadıysa ve masadaki en yüksek `leadSuit` kartından daha yükseği varsa YÜKSELTMEK zorundadır.
 *       - Yükseltecek kartı yoksa (veya zaten koz çakıldıysa) herhangi bir `leadSuit` kartı oynanabilir.
 *    b) Oyuncuda `leadSuit` YOKSA ve KOZ varsa koz çakmak zorundadır.
 *       - Masada daha önce koz çakıldıysa ve oyuncuda daha yüksek koz varsa ÜSTÜNE ÇAKMAK zorundadır.
 *       - Daha yüksek kozu yoksa elindeki herhangi bir kozu atabilir.
 *    c) Oyuncuda ne `leadSuit` ne de koz varsa elindeki herhangi bir kartı atabilir.
 */
export function getValidCards(
  hand: readonly Card[],
  trick: readonly TrickPlay[],
  trumpSuit: Suit,
  trumpBroken: boolean,
): Card[] {
  if (hand.length === 0) return [];

  // 1) İlk kartı oynayan oyuncu
  if (trick.length === 0) {
    if (trumpBroken) return hand.slice();

    const nonTrumps = hand.filter((c) => c.suit !== trumpSuit);
    return nonTrumps.length > 0 ? nonTrumps : hand.slice();
  }

  // 2) Sıradaki oyuncular
  const leadSuit = trick[0].card.suit;
  const currentWinning = getWinningPlay(trick, trumpSuit)!;
  const isTrickTrumped =
    leadSuit !== trumpSuit && currentWinning.card.suit === trumpSuit;

  const sameSuitCards = hand.filter((c) => c.suit === leadSuit);

  // a) Elde açılış rengi var
  if (sameSuitCards.length > 0) {
    // Masaya henüz koz çakılmadıysa yükseltme zorunlu
    if (!isTrickTrumped) {
      const higherSameSuit = sameSuitCards.filter(
        (c) => c.rank > currentWinning.card.rank,
      );
      if (higherSameSuit.length > 0) {
        return higherSameSuit;
      }
    }
    return sameSuitCards;
  }

  // b) Elde açılış rengi yok -> Koz var mı?
  const trumpCards = hand.filter((c) => c.suit === trumpSuit);
  if (trumpCards.length > 0) {
    // Masada zaten koz varsa üstüne çakmak zorunlu
    if (currentWinning.card.suit === trumpSuit) {
      const higherTrumps = trumpCards.filter(
        (c) => c.rank > currentWinning.card.rank,
      );
      if (higherTrumps.length > 0) {
        return higherTrumps;
      }
    }
    return trumpCards;
  }

  // c) Ne açılış rengi ne koz var -> serbest kart
  return hand.slice();
}

/**
 * Bir hamlenin geçerli olup olmadığını tek satırda kontrol eder.
 */
export function isValidMove(
  card: Card,
  hand: readonly Card[],
  trick: readonly TrickPlay[],
  trumpSuit: Suit,
  trumpBroken: boolean,
): boolean {
  const valid = getValidCards(hand, trick, trumpSuit, trumpBroken);
  return valid.some((c) => c.id === card.id);
}

/**
 * İhale turunda geçerli minimum teklif değerini döndürür.
 * Standart İhaleli Batak'ta ihale 5'ten başlar (istersen 4 olarak da değiştirebilirsin).
 */
export function getMinValidBid(highestBid: number, baseMinBid = 5): number {
  return highestBid === 0 ? baseMinBid : highestBid + 1;
}

/**
 * Bir oyuncunun verdiği teklifin (0 = pas) geçerli olup olmadığını kontrol eder.
 */
export function isValidBid(
  amount: number,
  highestBid: number,
  baseMinBid = 5,
): boolean {
  if (amount === 0) return true; // Pas her zaman geçerlidir
  if (amount > 13) return false;
  return amount >= getMinValidBid(highestBid, baseMinBid);
}

/**
 * Tur sonunda oyuncuların puan değişimini hesaplar.
 * - İhaleyi alan oyuncu: aldığı el >= ihale ise +aldığı el (veya bazı kurallarda +ihale), alamazsa -ihale.
 * - Diğer oyuncular: aldıkları el kadar puan alır (0 alırsa -10 ceza eklemek istersen opsiyonel parametre açık).
 */
export function calculateRoundScoreDelta(
  player: Player,
  highestBidderId: PlayerId,
  highestBid: number,
  zeroTrickPenalty = false,
): number {
  if (player.id === highestBidderId) {
    return player.tricksWon >= highestBid ? player.tricksWon : -highestBid;
  }
  if (zeroTrickPenalty && player.tricksWon === 0) {
    return -10;
  }
  return player.tricksWon;
}