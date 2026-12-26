import type {
  Card,
  GameState,
  Player,
  PlayerId,
  RoundState,
  Suit,
} from './types';
import type { GameModeType } from '../data/arcade';
import {
  createSeededRng,
  dealCards,
  getNextPlayerId,
  sortHand,
} from './deck';
import {
  calculateRoundScoreDelta,
  getTrickWinner,
  isValidBid,
  isValidMove,
} from './rules';
import { chooseBotBid, chooseBotCard, chooseBotTrump } from './bot';
import { chooseBotCardForMode } from './matchModes';

export const PLAYER_ORDER: readonly PlayerId[] = ['south', 'west', 'north', 'east'];

export interface EngineState {
  game: GameState;
  trumpBroken: boolean;
  playedCardsHistory: Card[];
  consecutivePasses: number;
  lastTrickWinnerId: PlayerId | null;
  lastRoundDeltas: Record<PlayerId, number> | null;
  statusMessage: string;
}

function createInitialPlayers(): Record<PlayerId, Player> {
  return {
    south: {
      id: 'south',
      name: 'Sen',
      isHuman: true,
      hand: [],
      score: 0,
      tricksWon: 0,
      bid: null,
    },
    west: {
      id: 'west',
      name: 'Batı (Temkinli)',
      isHuman: false,
      personality: 'cautious',
      hand: [],
      score: 0,
      tricksWon: 0,
      bid: null,
    },
    north: {
      id: 'north',
      name: 'Kuzey (Dengeli)',
      isHuman: false,
      personality: 'balanced',
      hand: [],
      score: 0,
      tricksWon: 0,
      bid: null,
    },
    east: {
      id: 'east',
      name: 'Doğu (Agresif)',
      isHuman: false,
      personality: 'aggressive',
      hand: [],
      score: 0,
      tricksWon: 0,
      bid: null,
    },
  };
}

function createRoundState(
  roundNumber: number,
  dealerId: PlayerId,
): RoundState {
  const firstBidderId = getNextPlayerId(PLAYER_ORDER, dealerId, 1);
  return {
    roundNumber,
    dealerId,
    turnId: firstBidderId,
    highestBidderId: null,
    highestBid: 0,
    trumpSuit: null,
    leadSuit: null,
    currentTrick: [],
    trickNumber: 1,
    bidHistory: [],
  };
}

/**
- Yeni bir maç başlatır ve ilk eli dağıtır.
 */
export function createMatch(
  targetScore = 51,
  seed?: number,
): EngineState {
  const rng = seed !== undefined ? createSeededRng(seed) : Math.random;
  const basePlayers = createInitialPlayers();
  const dealerId: PlayerId = 'east';
  const dealtPlayers = dealCards(basePlayers, PLAYER_ORDER, dealerId, rng);
  const round = createRoundState(1, dealerId);

  return {
    game: {
      seed,
      targetScore,
      players: dealtPlayers,
      playerOrder: PLAYER_ORDER.slice(),
      phase: 'bidding',
      round,
    },
    trumpBroken: false,
    playedCardsHistory: [],
    consecutivePasses: 0,
    lastTrickWinnerId: null,
    lastRoundDeltas: null,
    statusMessage: `Tur 1: İhale sırası ${dealtPlayers[round.turnId].name} oyuncusunda.`,
  };
}

/**
- İhale teklifi (0 = pas, 5..13 = ihale) işler.
 */
export function submitBid(
  engine: EngineState,
  playerId: PlayerId,
  amount: number,
  baseMinBid = 5,
  rng: () => number = Math.random,
): EngineState {
  const { game } = engine;
  const { round, players } = game;

  if (game.phase !== 'bidding') return engine;
  if (round.turnId !== playerId) return engine;
  if (!isValidBid(amount, round.highestBid, baseMinBid)) return engine;

  const isPass = amount === 0;
  const nextHighestBid = isPass ? round.highestBid : amount;
  const nextHighestBidderId = isPass ? round.highestBidderId : playerId;
  const nextPasses = isPass ? engine.consecutivePasses + 1 : 0;

  const updatedPlayers: Record<PlayerId, Player> = {
    ...players,
    [playerId]: {
      ...players[playerId],
      bid: amount,
    },
  };

  const bidHistory = [...round.bidHistory, { playerId, amount }];
  const actorName = players[playerId].name;

  // 1) Herkes pas dediyse (4 ardışık pas ve hiç ihale yoksa) -> yeniden dağıt
  if (nextPasses >= 4 && nextHighestBidderId === null) {
    const nextDealer = getNextPlayerId(PLAYER_ORDER, round.dealerId, 1);
    const redealt = dealCards(players, PLAYER_ORDER, nextDealer, rng);
    const nextRound = createRoundState(round.roundNumber, nextDealer);

    return {
      game: {
        ...game,
        players: redealt,
        round: nextRound,
      },
      trumpBroken: false,
      playedCardsHistory: [],
      consecutivePasses: 0,
      lastTrickWinnerId: null,
      lastRoundDeltas: null,
      statusMessage: 'Herkes pas dedi. Dağıtıcı değişti ve kartlar yeniden dağıtıldı.',
    };
  }

  // 2) Bir ihale açıldıktan sonra diğer 3 oyuncu pas dediyse -> ihale biter, koz seçimine geç
  const biddingFinished =
    nextHighestBidderId !== null && nextPasses >= 3;

  if (biddingFinished) {
    const winner = updatedPlayers[nextHighestBidderId];
    return {
      game: {
        ...game,
        players: updatedPlayers,
        phase: 'trump_selection',
        round: {
          ...round,
          turnId: nextHighestBidderId,
          highestBidderId: nextHighestBidderId,
          highestBid: nextHighestBid,
          bidHistory,
        },
      },
      trumpBroken: false,
      playedCardsHistory: [],
      consecutivePasses: 0,
      lastTrickWinnerId: null,
      lastRoundDeltas: null,
      statusMessage: `${winner.name} ihaleyi ${nextHighestBid} ile aldı. Koz seçimi bekleniyor.`,
    };
  }

  // 3) İhale devam ediyor
  const nextTurnId = getNextPlayerId(PLAYER_ORDER, playerId, 1);
  return {
    game: {
      ...game,
      players: updatedPlayers,
      round: {
        ...round,
        turnId: nextTurnId,
        highestBidderId: nextHighestBidderId,
        highestBid: nextHighestBid,
        bidHistory,
      },
    },
    trumpBroken: false,
    playedCardsHistory: engine.playedCardsHistory,
    consecutivePasses: nextPasses,
    lastTrickWinnerId: engine.lastTrickWinnerId,
    lastRoundDeltas: engine.lastRoundDeltas,
    statusMessage: isPass
      ? `${actorName} pas dedi.`
      : `${actorName} ${amount} ihale verdi.`,
  };
}

/**
- İhaleyi kazanan oyuncunun koz rengini seçmesini sağlar ve 1. ele geçer.
 */
export function selectTrump(
  engine: EngineState,
  playerId: PlayerId,
  trumpSuit: Suit,
): EngineState {
  const { game } = engine;
  const { round, players } = game;

  if (game.phase !== 'trump_selection') return engine;
  if (round.highestBidderId !== playerId) return engine;

  const sortedPlayers = {} as Record<PlayerId, Player>;
  for (const id of PLAYER_ORDER) {
    sortedPlayers[id] = {
      ...players[id],
      hand: sortHand(players[id].hand, trumpSuit),
    };
  }

  return {
    game: {
      ...game,
      players: sortedPlayers,
      phase: 'playing',
      round: {
        ...round,
        trumpSuit,
        turnId: playerId,
        leadSuit: null,
        currentTrick: [],
        trickNumber: 1,
      },
    },
    trumpBroken: false,
    playedCardsHistory: [],
    consecutivePasses: 0,
    lastTrickWinnerId: null,
    lastRoundDeltas: null,
    statusMessage: `Koz seçildi: ${trumpSuit}. İlk eli ${players[playerId].name} açıyor.`,
  };
}

/**
- Oyuncunun elinden bir kart oynar; el (4 kart) tamamlanırsa kazananı yazar ve turu/maçı kontrol eder.
 */
export function playCard(
  engine: EngineState,
  playerId: PlayerId,
  cardId: string,
  zeroTrickPenalty = false,
): EngineState {
  const { game } = engine;
  const { round, players } = game;

  if (game.phase !== 'playing') return engine;
  if (round.turnId !== playerId) return engine;
  if (!round.trumpSuit) return engine;

  const player = players[playerId];
  const card = player.hand.find((c) => c.id === cardId);
  if (!card) return engine;

  if (
    !isValidMove(
      card,
      player.hand,
      round.currentTrick,
      round.trumpSuit,
      engine.trumpBroken,
    )
  ) {
    return engine;
  }

  const nextHand = player.hand.filter((c) => c.id !== cardId);
  const nextTrick = [...round.currentTrick, { playerId, card }];
  const nextLeadSuit = round.leadSuit ?? card.suit;
  const nextTrumpBroken = engine.trumpBroken || card.suit === round.trumpSuit;

  const updatedPlayers: Record<PlayerId, Player> = {
    ...players,
    [playerId]: {
      ...player,
      hand: nextHand,
    },
  };

  // El henüz tamamlanmadı (4 karttan az)
  if (nextTrick.length < 4) {
    const nextTurnId = getNextPlayerId(PLAYER_ORDER, playerId, 1);
    return {
      ...engine,
      trumpBroken: nextTrumpBroken,
      game: {
        ...game,
        players: updatedPlayers,
        round: {
          ...round,
          turnId: nextTurnId,
          leadSuit: nextLeadSuit,
          currentTrick: nextTrick,
        },
      },
      statusMessage: `${player.name} ${card.id} oynadı.`,
    };
  }

  // El tamamlandı -> kazananı belirle
  const winnerId = getTrickWinner(nextTrick, round.trumpSuit)!;
  const winner = updatedPlayers[winnerId];
  updatedPlayers[winnerId] = {
    ...winner,
    tricksWon: winner.tricksWon + 1,
  };

  const nextHistory = [
    ...engine.playedCardsHistory,
    ...nextTrick.map((p) => p.card),
  ];

  // 13. el bittiyse -> tur sonu puanlaması
  if (round.trickNumber >= 13) {
    const bidderId = round.highestBidderId!;
    const deltas = {} as Record<PlayerId, number>;
    let matchOver = false;

    for (const id of PLAYER_ORDER) {
      const delta = calculateRoundScoreDelta(
        updatedPlayers[id],
        bidderId,
        round.highestBid,
        zeroTrickPenalty,
      );
      deltas[id] = delta;
      const newScore = updatedPlayers[id].score + delta;
      updatedPlayers[id] = {
        ...updatedPlayers[id],
        score: newScore,
      };
      if (newScore >= game.targetScore) {
        matchOver = true;
      }
    }

    return {
      game: {
        ...game,
        players: updatedPlayers,
        phase: matchOver ? 'match_over' : 'round_over',
        round: {
          ...round,
          currentTrick: nextTrick,
          leadSuit: nextLeadSuit,
        },
      },
      trumpBroken: nextTrumpBroken,
      playedCardsHistory: nextHistory,
      consecutivePasses: 0,
      lastTrickWinnerId: winnerId,
      lastRoundDeltas: deltas,
      statusMessage: matchOver
        ? `Maç bitti! ${winner.name} son eli aldı.`
        : `Tur ${round.roundNumber} bitti! Son eli ${winner.name} aldı.`,
    };
  }

  // Yeni ele (trickNumber + 1) geç
  return {
    game: {
      ...game,
      players: updatedPlayers,
      round: {
        ...round,
        turnId: winnerId,
        leadSuit: null,
        currentTrick: [],
        trickNumber: round.trickNumber + 1,
      },
    },
    trumpBroken: nextTrumpBroken,
    playedCardsHistory: nextHistory,
    consecutivePasses: 0,
    lastTrickWinnerId: winnerId,
    lastRoundDeltas: engine.lastRoundDeltas,
    statusMessage: `Eli ${winner.name} aldı. ${round.trickNumber + 1}. el başlıyor.`,
  };
}

/**
- Tur sonu ekranından sonra bir sonraki tura geçer.
 */
export function startNextRound(
  engine: EngineState,
  rng: () => number = Math.random,
): EngineState {
  if (engine.game.phase !== 'round_over') return engine;

  const nextDealer = getNextPlayerId(
    PLAYER_ORDER,
    engine.game.round.dealerId,
    1,
  );
  const dealt = dealCards(engine.game.players, PLAYER_ORDER, nextDealer, rng);
  const nextRoundNumber = engine.game.round.roundNumber + 1;
  const nextRound = createRoundState(nextRoundNumber, nextDealer);

  return {
    game: {
      ...engine.game,
      players: dealt,
      phase: 'bidding',
      round: nextRound,
    },
    trumpBroken: false,
    playedCardsHistory: [],
    consecutivePasses: 0,
    lastTrickWinnerId: null,
    lastRoundDeltas: null,
    statusMessage: `Tur ${nextRoundNumber} başladı. İhale sırası ${dealt[nextRound.turnId].name} oyuncusunda.`,
  };
}

/**
- Sıradaki oyuncu botsa tek bir bot hamlesi (ihale, koz seçimi veya kart atma) çalıştırır.
- UI tarafında setTimeout ile çağırarak masada tempo yaratabilirsin.
 */
export function stepBotTurn(
  engine: EngineState,
  mode: GameModeType = 'single_auction',
  baseMinBid = 5,
  zeroTrickPenalty = false,
  rng: () => number = Math.random,
): EngineState {
  const { game } = engine;
  const actor = game.players[game.round.turnId];

  if (!actor || actor.isHuman) return engine;

  if (game.phase === 'bidding') {
    const bid = chooseBotBid(game, actor, baseMinBid, rng);
    return submitBid(engine, actor.id, bid, baseMinBid, rng);
  }

  if (game.phase === 'trump_selection') {
    const suit = chooseBotTrump(actor);
    return selectTrump(engine, actor.id, suit);
  }

  if (game.phase === 'playing') {
    const baseCard = chooseBotCard(
      game,
      actor,
      engine.playedCardsHistory,
      engine.trumpBroken,
      rng,
    );
    const chosenCard = chooseBotCardForMode(
      mode,
      game,
      actor,
      engine.playedCardsHistory,
      engine.trumpBroken,
      baseCard,
      rng,
    );
    return playCard(engine, actor.id, chosenCard.id, zeroTrickPenalty);
  }

  return engine;
}