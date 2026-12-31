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
    bidOffset: number; // Tahmini ele eklenecek/çıkarılacak pay
    riskFactor: number; // Gerideyken risk alma katsayısı
    randomness: number; // İnsanvari kararsızlık payı
  }
> = {
  cautious: {
    bidOffset: -0.6,
    riskFactor: 0.35,
    randomness: 0.2,
  },
  balanced: {
    bidOffset: 0,
    riskFactor: 0.75,
    randomness: 0.35,
  },
  aggressive: {
    bidOffset: 0.85,
    riskFactor: 1.35,
    randomness: 0.5,
  },
};

/**
 * Verilen bir rengin koz seçilmesi halinde ele sağlayacağı tahmini gücü ölçer.
 */
export function evaluateHandForSuit(hand: readonly Card[], trumpSuit: Suit): number {
  let score = 0;

  for (const suit of SUITS) {
    const cards = hand.filter((c) => c.suit === suit);
    const count = cards.length;
    const hasAce = cards.some((c) => c.rank === 14);
    const hasKing = cards.some((c) => c.rank === 13);
    const hasQueen = cards.some((c) => c.rank === 12);

    if (suit === trumpSuit) {
      // Koz uzunluğu ve yüksek kozlar
      score += count * 0.9;
      if (hasAce) score += 1.0;
      if (hasKing) score += 0.7;
      if (hasQueen) score += 0.4;
    } else {
      // Yan renklerde kesiciler ve boşluk (çakma potansiyeli)
      if (hasAce) score += 0.95;
      if (hasKing && count >= 2) score += 0.55;
      if (hasQueen && count >= 3) score += 0.25;
      if (count === 0) score += 0.65; // Tam boş renk
      if (count === 1 && !hasAce) score += 0.35; // Tekli (erken boşaltılabilir)
    }
  }

  return score;
}

/**
 * Botun elini 4 renge göre değerlendirir ve en uygun kozu + tahmini el sayısını döner.
 */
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

  // Skoru yaklaşık 0..13 el aralığına ölçekle
  const estimatedTricks = Math.max(0, Math.min(13, Math.round(bestScore * 0.85)));

  return {
    bestSuit,
    estimatedTricks,
    suitScores,
  };
}

/**
 * Botun ihale kararını verir.
 * Dönen değer: 0 = Pas, 8..13 = İhale teklifi.
 */
export function chooseBotBid(
  state: GameState,
  player: Player,
  baseMinBid = 8,
  rng: () => number = Math.random,
): number {
  const minBid = getMinValidBid(state.round.highestBid, baseMinBid);
  if (minBid > 13) return 0;

  const personality: BotPersonality = player.personality ?? 'balanced';
  const cfg = PERSONALITY_CONFIG[personality];
  const evalResult = evaluateHand(player.hand);

  // Masadaki en yüksek skora göre geride/önde olma durumu
  const scores = Object.values(state.players).map((p) => p.score);
  const leaderScore = Math.max(...scores);
  const deficit = leaderScore - player.score; // > 0 ise geride

  // Pozisyon etkisi: masada sonlara doğru konuşanlar biraz daha esnek olabilir
  const positionBonus = state.round.bidHistory.length >= 2 ? 0.25 : 0;

  // Gerideyken risk almayı artır (ama çok uçmasın)
  const riskBonus = deficit > 0 ? Math.min(1.5, (deficit / 25) * cfg.riskFactor) : 0;

  const jitter = (rng() - 0.5) * 2 * cfg.randomness;
  const targetBid = Math.round(
    evalResult.estimatedTricks + cfg.bidOffset + positionBonus + riskBonus + jitter,
  );

  // Zaten yüksek bir ihale varsa, el gerçekten çok güçlü değilse pas geç
  if (state.round.highestBid >= 8 && evalResult.estimatedTricks < state.round.highestBid) {
    return 0;
  }

  if (targetBid < minBid) {
    return 0;
  }

  return Math.min(13, targetBid);
}

/**
 * İhaleyi kazanan botun koz rengini seçmesini sağlar.
 */
export function chooseBotTrump(player: Player): Suit {
  return evaluateHand(player.hand).bestSuit;
}

/**
 * Masada daha önce oynanmış kartlardan hangi renklerin koz dışında tükendiğini/çıktığını sayar.
 */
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

/**
 * Botun geçerli kartlar arasından oynayacağı kartı seçer.
 */
export function chooseBotCard(
  state: GameState,
  player: Player,
  playedCardsHistory: readonly Card[],
  trumpBroken: boolean,
  rng: () => number = Math.random,
): Card {
  const trumpSuit = state.round.trumpSuit ?? 'spades';
  const trick = state.round.currentTrick;
  const validCards = getValidCards(player.hand, trick, trumpSuit, trumpBroken);

  if (validCards.length === 1) {
    return validCards[0];
  }

  const personality: BotPersonality = player.personality ?? 'balanced';
  const cfg = PERSONALITY_CONFIG[personality];
  const playedCounts = countPlayedCardsBySuit(playedCardsHistory, trick);

  // 1) Eli başlatan oyuncuysa
  if (trick.length === 0) {
    const nonTrumps = validCards.filter((c) => c.suit !== trumpSuit);
    const pool = nonTrumps.length > 0 ? nonTrumps : validCards;

    // En yüksek kartı (As/Papaz) veya orta-yüksek bir kartı seç
    const sorted = pool.slice().sort((a, b) => b.rank - a.rank);

    // Agresif botlar büyük kartla baskı kurar, temkinliler biraz daha tutucu oynar
    if (personality === 'aggressive') {
      return rng() < 0.8 ? sorted[0] : sorted[Math.min(1, sorted.length - 1)];
    }

    // Rakibin henüz çıkmadığı rengi seçmek daha güvenli
    const safest = sorted.slice().sort((a, b) => {
      const aLeft = 13 - playedCounts[a.suit];
      const bLeft = 13 - playedCounts[b.suit];
      if (bLeft !== aLeft) return bLeft - aLeft;
      return b.rank - a.rank;
    });

    return rng() < 0.75 ? safest[0] : sorted[sorted.length - 1];
  }

  // 2) Masada kart varsa: eli alabiliyor muyuz?
  const leadSuit = trick[0].card.suit;

  const winningCandidates = validCards.filter((card) => {
    const testTrick: TrickPlay[] = [...trick, { playerId: player.id, card }];
    return getWinningPlay(testTrick, trumpSuit)?.playerId === player.id;
  });

  // İhale bizdeyse ve hedefe yakınsak eli almaya daha istekli ol
  const isBidder = state.round.highestBidderId === player.id;
  const needsMoreTricks = isBidder && player.tricksWon < state.round.highestBid;
  const wantToWin =
    winningCandidates.length > 0 &&
    (needsMoreTricks ||
      leadSuit === trumpSuit ||
      rng() < 0.65 + cfg.riskFactor * 0.15);

  if (wantToWin) {
    // Eli almak için en düşük maliyetli (en küçük) kazanan kartı at
    const nonTrumpWinners = winningCandidates.filter((c) => c.suit !== trumpSuit);
    const pool = nonTrumpWinners.length > 0 ? nonTrumpWinners : winningCandidates;
    return pool.slice().sort((a, b) => a.rank - b.rank)[0];
  }

  // 3) Eli alamayacaksak (veya istemiyorsak) en az değerli / fire kartı at
  const nonTrumps = validCards.filter((c) => c.suit !== trumpSuit);
  const discardPool = nonTrumps.length > 0 ? nonTrumps : validCards;
  return discardPool.slice().sort((a, b) => a.rank - b.rank)[0];
}