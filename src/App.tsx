import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, Suit } from './engine/types';
import { getMinValidBid, getValidCards } from './engine/rules';
import {
  createMatch,
  PLAYER_ORDER,
  playCard,
  selectTrump,
  startNextRound,
  stepBotTurn,
  submitBid,
  type EngineState,
} from './engine/state';
import {
  clearMatchState,
  loadMatchState,
  loadPlayerStats,
  recordMatchResult,
  saveMatchState,
  type PlayerStats,
} from './engine/storage';
import './App.css';

const SUIT_META: Record<Suit, { symbol: string; label: string; isRed: boolean }> = {
  spades: { symbol: '♠', label: 'Maça', isRed: false },
  hearts: { symbol: '♥', label: 'Kupa', isRed: true },
  diamonds: { symbol: '♦', label: 'Karo', isRed: true },
  clubs: { symbol: '♣', label: 'Sinek', isRed: false },
};

function formatRank(rank: Card['rank']): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

function App() {
  const [engine, setEngine] = useState<EngineState>(
    () => loadMatchState() ?? createMatch(51),
  );
  const [isScoreDrawerOpen, setIsScoreDrawerOpen] = useState(false);
  const [stats, setStats] = useState<PlayerStats>(() => loadPlayerStats());
  const recordedMatchRef = useRef(false);

  const { game, trumpBroken, statusMessage, lastRoundDeltas } = engine;
  const { round, players, phase } = game;

  const currentActor = players[round.turnId];
  const humanPlayer = players.south;

  // Her hamlede maç durumunu localStorage'a yaz
  useEffect(() => {
    saveMatchState(engine);
  }, [engine]);

  // Maç bittiğinde istatistiği bir kez kaydet
  useEffect(() => {
    if (phase === 'match_over' && !recordedMatchRef.current) {
      recordedMatchRef.current = true;
      setStats(recordMatchResult(engine));
    }
  }, [phase, engine]);

  // Bot sırası geldiğinde masada akıcılık için 550 ms gecikmeyle tek adım oynat
  useEffect(() => {
    if (phase === 'round_over' || phase === 'match_over') return;
    if (currentActor.isHuman) return;

    const timer = window.setTimeout(() => {
      setEngine((prev) => stepBotTurn(prev));
    }, 550);

    return () => window.clearTimeout(timer);
  }, [
    phase,
    currentActor.isHuman,
    round.turnId,
    round.trickNumber,
    round.currentTrick.length,
    round.bidHistory.length,
  ]);

  const validCardIds = useMemo(() => {
    if (phase !== 'playing' || round.turnId !== 'south' || !round.trumpSuit) {
      return new Set<string>();
    }
    const valid = getValidCards(
      humanPlayer.hand,
      round.currentTrick,
      round.trumpSuit,
      trumpBroken,
    );
    return new Set(valid.map((c) => c.id));
  }, [
    phase,
    round.turnId,
    round.trumpSuit,
    round.currentTrick,
    humanPlayer.hand,
    trumpBroken,
  ]);

  const minBid = getMinValidBid(round.highestBid);
  const bidOptions = useMemo(() => {
    const list: number[] = [];
    for (let b = minBid; b <= 13; b++) list.push(b);
    return list;
  }, [minBid]);

  const handleHumanBid = (amount: number) => {
    setEngine((prev) => submitBid(prev, 'south', amount));
  };

  const handleHumanTrump = (suit: Suit) => {
    setEngine((prev) => selectTrump(prev, 'south', suit));
  };

  const handleHumanPlayCard = (cardId: string) => {
    setEngine((prev) => playCard(prev, 'south', cardId));
  };

  const handleRestartMatch = () => {
    recordedMatchRef.current = false;
    clearMatchState();
    setEngine(createMatch(51));
  };

  const handleNextRound = () => {
    setEngine((prev) => startNextRound(prev));
  };

  const trumpMeta = round.trumpSuit ? SUIT_META[round.trumpSuit] : null;

  return (
    <div className="batak-shell">
      <header className="batak-header">
        <div>
          <div className="batak-meta">
            <span>Tur {round.roundNumber}</span>
            <span>•</span>
            <span>El {round.trickNumber}/13</span>
            <span>•</span>
            <span>Hedef: {game.targetScore}</span>
          </div>
          <p className="batak-status">{statusMessage}</p>
        </div>

        <div className="batak-header-actions">
          <div className="batak-trump-badge">
            Koz:{' '}
            {trumpMeta ? (
              <strong>
                {trumpMeta.symbol} {trumpMeta.label}
              </strong>
            ) : (
              <span>Belirsiz</span>
            )}
          </div>
          <div className="batak-header-buttons">
            <button
              type="button"
              aria-expanded={isScoreDrawerOpen}
              onClick={() => setIsScoreDrawerOpen((open) => !open)}
            >
              Skor
            </button>
            <button type="button" onClick={handleRestartMatch}>
              Yeni Maç
            </button>
          </div>
        </div>
      </header>

      <main className="batak-main">
        <section className="batak-table">
          <PlayerBadge
            player={players.north}
            isTurn={
              phase !== 'round_over' &&
              phase !== 'match_over' &&
              round.turnId === 'north'
            }
            isBidder={round.highestBidderId === 'north'}
            highestBid={round.highestBid}
          />

          <div className="batak-middle-row">
            <PlayerBadge
              player={players.west}
              isTurn={
                phase !== 'round_over' &&
                phase !== 'match_over' &&
                round.turnId === 'west'
              }
              isBidder={round.highestBidderId === 'west'}
              highestBid={round.highestBid}
            />

            <div className="batak-trick-zone">
              {PLAYER_ORDER.map((pid) => {
                const play = round.currentTrick.find((t) => t.playerId === pid);
                return (
                  <div key={pid} className="batak-trick-slot">
                    {play ? (
                      <CardFace card={play.card} />
                    ) : (
                      <span>{players[pid].name.split(' ')[0]}</span>
                    )}
                  </div>
                );
              })}
            </div>

            <PlayerBadge
              player={players.east}
              isTurn={
                phase !== 'round_over' &&
                phase !== 'match_over' &&
                round.turnId === 'east'
              }
              isBidder={round.highestBidderId === 'east'}
              highestBid={round.highestBid}
            />
          </div>

          {phase === 'bidding' && round.turnId === 'south' && (
            <div className="batak-panel">
              <span>İhalen (Min {minBid > 13 ? '-' : minBid}):</span>
              <button type="button" onClick={() => handleHumanBid(0)}>
                Pas
              </button>
              {bidOptions.map((bid) => (
                <button
                  key={bid}
                  type="button"
                  onClick={() => handleHumanBid(bid)}
                >
                  {bid}
                </button>
              ))}
            </div>
          )}

          {phase === 'trump_selection' && round.highestBidderId === 'south' && (
            <div className="batak-panel">
              <span>Koz Seç:</span>
              {(Object.keys(SUIT_META) as Suit[]).map((suit) => (
                <button
                  key={suit}
                  type="button"
                  onClick={() => handleHumanTrump(suit)}
                >
                  {SUIT_META[suit].symbol} {SUIT_META[suit].label}
                </button>
              ))}
            </div>
          )}

          {(phase === 'round_over' || phase === 'match_over') && (
            <div className="batak-panel">
              <div>
                <strong>
                  {phase === 'match_over'
                    ? 'Maç Tamamlandı'
                    : `Tur ${round.roundNumber} Özeti`}
                </strong>
                {lastRoundDeltas && (
                  <div className="batak-deltas">
                    {PLAYER_ORDER.map((id) => {
                      const d = lastRoundDeltas[id];
                      return (
                        <span key={id}>
                          {players[id].name.split(' ')[0]}: {d >= 0 ? `+${d}` : d}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {phase === 'round_over' ? (
                <button type="button" onClick={handleNextRound}>
                  Sonraki Tur
                </button>
              ) : (
                <button type="button" onClick={handleRestartMatch}>
                  Tekrar Oyna
                </button>
              )}
            </div>
          )}
        </section>
      </main>

      {/* Açılır Kapanır Skor Çekmecesi */}
      {isScoreDrawerOpen && (
        <div
          className="batak-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Skor Tablosu"
          onClick={() => setIsScoreDrawerOpen(false)}
        >
          <aside
            className="batak-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="batak-drawer-head">
              <h2>Skor Tablosu</h2>
              <button
                type="button"
                onClick={() => setIsScoreDrawerOpen(false)}
              >
                Kapat
              </button>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Oyuncu</th>
                  <th>İhale</th>
                  <th>El</th>
                  <th>Puan</th>
                </tr>
              </thead>
              <tbody>
                {PLAYER_ORDER.map((id) => {
                  const p = players[id];
                  const isBidder = round.highestBidderId === id;
                  return (
                    <tr key={id}>
                      <td>
                        {p.name.split(' ')[0]}
                        {isBidder && ' ★'}
                      </td>
                      <td>{p.bid === null ? '-' : p.bid === 0 ? 'Pas' : p.bid}</td>
                      <td>{p.tricksWon}</td>
                      <td>{p.score}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="batak-stats-grid">
              <div>
                <span>Maç</span>
                <strong>{stats.matchesPlayed}</strong>
              </div>
              <div>
                <span>Galibiyet</span>
                <strong>{stats.matchesWon}</strong>
              </div>
              <div>
                <span>En İyi</span>
                <strong>{stats.bestScore}</strong>
              </div>
            </div>
          </aside>
        </div>
      )}

      <footer className="batak-hand-area">
        <div className="batak-hand-info">
          <span>
            Elin ({humanPlayer.hand.length} kart) — Aldığın el:{' '}
            <strong>{humanPlayer.tricksWon}</strong>
            {round.highestBidderId === 'south' && ` / Hedef: ${round.highestBid}`}
          </span>
          {phase === 'playing' && round.turnId === 'south' && (
            <strong>Sıra sende: Geçerli bir kart seç</strong>
          )}
        </div>

        <div className="batak-hand-cards">
          {humanPlayer.hand.map((card) => {
            const isPlayable =
              phase === 'playing' &&
              round.turnId === 'south' &&
              validCardIds.has(card.id);
            const dimmed =
              phase === 'playing' && round.turnId === 'south' && !isPlayable;

            return (
              <button
                key={card.id}
                type="button"
                disabled={!isPlayable}
                onClick={() => handleHumanPlayCard(card.id)}
                className={`batak-card-btn ${isPlayable ? 'playable' : ''} ${
                  dimmed ? 'dimmed' : ''
                }`}
              >
                <CardFace card={card} />
              </button>
            );
          })}
        </div>
      </footer>
    </div>
  );
}

function PlayerBadge({
  player,
  isTurn,
  isBidder,
  highestBid,
}: {
  player: { name: string; score: number; tricksWon: number; bid: number | null };
  isTurn: boolean;
  isBidder: boolean;
  highestBid: number;
}) {
  return (
    <div className={`batak-player ${isTurn ? 'active-turn' : ''}`}>
      <div className="batak-player-top">
        <span>{player.name.split(' ')[0]}</span>
        {isBidder && <span>★{highestBid}</span>}
      </div>
      <div className="batak-player-sub">
        El: {player.tricksWon} • Puan: {player.score}
      </div>
    </div>
  );
}

function CardFace({ card }: { card: Card }) {
  const meta = SUIT_META[card.suit];
  return (
    <div className={`batak-card ${meta.isRed ? 'red' : 'black'}`}>
      <div className="batak-card-corner">
        {formatRank(card.rank)}
        {meta.symbol}
      </div>
      <div className="batak-card-center">{meta.symbol}</div>
      <div className="batak-card-corner bottom">
        {formatRank(card.rank)}
        {meta.symbol}
      </div>
    </div>
  );
}

export default App;