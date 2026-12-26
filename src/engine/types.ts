export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export type PlayerId = 'south' | 'west' | 'north' | 'east';

export type BotPersonality = 'cautious' | 'balanced' | 'aggressive';

export type GamePhase =
  | 'bidding'
  | 'trump_selection'
  | 'playing'
  | 'round_over'
  | 'match_over';

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
}

export interface TrickPlay {
  playerId: PlayerId;
  card: Card;
}

export interface BidEntry {
  playerId: PlayerId;
  amount: number;
}

export interface Player {
  id: PlayerId;
  name: string;
  isHuman: boolean;
  personality?: BotPersonality;
  hand: Card[];
  score: number;
  tricksWon: number;
  bid: number | null;
}

export interface RoundState {
  roundNumber: number;
  dealerId: PlayerId;
  turnId: PlayerId;
  highestBidderId: PlayerId | null;
  highestBid: number;
  trumpSuit: Suit | null;
  leadSuit: Suit | null;
  currentTrick: TrickPlay[];
  trickNumber: number;
  bidHistory: BidEntry[];
}

export interface GameState {
  seed?: number;
  targetScore: number;
  players: Record<PlayerId, Player>;
  playerOrder: PlayerId[];
  phase: GamePhase;
  round: RoundState;
}