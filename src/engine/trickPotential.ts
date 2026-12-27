import type { Card, Suit } from './types';

export type MissionDifficulty = 'easy' | 'normal' | 'hard';

export function estimateMaxTricks(hand: Card[], trumpSuit: Suit): number {
  const bySuit: Record<Suit, number[]> = {
    spades: [],
    hearts: [],
    diamonds: [],
    clubs: [],
  };

  for (const card of hand) {
    bySuit[card.suit].push(card.rank);
  }
  for (const s of Object.keys(bySuit) as Suit[]) {
    bySuit[s].sort((a, b) => b - a);
  }

  let tricks = 0;
  const trumps = bySuit[trumpSuit];

  if (trumps.includes(14)) tricks += 1;
  if (trumps.includes(13)) tricks += trumps.length >= 2 ? 1 : 0.65;
  if (trumps.includes(12)) tricks += trumps.length >= 3 ? 0.9 : 0.45;
  if (trumps.length >= 4) tricks += (trumps.length - 3) * 0.85;

  let voidBonus = 0;
  for (const s of Object.keys(bySuit) as Suit[]) {
    if (s === trumpSuit) continue;
    const ranks = bySuit[s];
    if (ranks.length === 0) {
      voidBonus += 1;
      continue;
    }
    if (ranks.includes(14)) tricks += 1;
    if (ranks.includes(13) && ranks.length >= 2) tricks += 0.75;
    if (ranks.includes(12) && ranks.length >= 3) tricks += 0.35;
    if (ranks.length === 1 && trumps.length >= 2) voidBonus += 0.6;
  }

  const usableVoid = Math.min(voidBonus, Math.max(0, trumps.length - 1));
  const total = Math.round(tricks + usableVoid);
  return Math.max(4, Math.min(13, total));
}

export function buildDynamicStarTargets(
  maxTricks: number,
  difficulty: MissionDifficulty = 'normal',
): [number, number, number] {
  const floorByDifficulty: Record<MissionDifficulty, number> = {
    easy: 3,
    normal: 4,
    hard: 5,
  };

  const shift = difficulty === 'hard' ? 1 : 0;
  const threeStar = Math.max(
    floorByDifficulty[difficulty],
    Math.min(13, maxTricks + shift),
  );
  const twoStar = Math.max(threeStar - 1, 2);
  const oneStar = Math.max(threeStar - 2, 2);

  return [oneStar, twoStar, threeStar];
}