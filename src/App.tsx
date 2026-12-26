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
import { createMatchForMode, getTeamScores } from './engine/matchModes';
import { evaluateArcadeMission } from './engine/missions';
import {
  clearMatchState,
  loadMatchState,
  loadPlayerStats,
  recordMatchResult,
  saveMatchState,
  type PlayerStats,
} from './engine/storage';
import {
  buyOrEquipBadge,
  buyOrEquipTheme,
  loadArcadeProgress,
  loadUser,
  logoutUser,
  saveArcadeStageResult,
  saveUser,
  type ArcadeProgress,
  type UserProfile,
} from './engine/account';
import type { ArcadeStage } from './data/arcade';
import type { BadgeId, TableThemeId } from './data/rewards';
import {
  ArcadeMapScreen,
  AuthScreen,
  LobbyScreen,
  QuickSetupScreen,
  StarShopScreen,
  type QuickMatchConfig,
} from './components/LobbyScreens';
import './App.css';

type Screen = 'auth' | 'lobby' | 'arcade_map' | 'quick_setup' | 'shop' | 'game';

interface ActiveSession {
  kind: 'quick' | 'arcade';
  config: QuickMatchConfig;
  stage?: ArcadeStage;
  stageGlobalIndex?: number;
}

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
  const initialUser = loadUser();
  const [user, setUser] = useState<UserProfile | null>(initialUser);
  const [screen, setScreen] = useState<Screen>(initialUser ? 'lobby' : 'auth');
  const [progress, setProgress] = useState<ArcadeProgress>(() =>
    loadArcadeProgress(initialUser),
  );
  const [shopFeedback, setShopFeedback] = useState('');
  const [session, setSession] = useState<ActiveSession>({
    kind: 'quick',
    config: {
      mode: 'single_auction',
      endType: 'score',
      targetScore: 51,
      maxRounds: 5,
    },
  });

  const [engine, setEngine] = useState<EngineState>(
    () => loadMatchState() ?? createMatch(51),
  );
  const [isScoreDrawerOpen, setIsScoreDrawerOpen] = useState(false);
  const [stats, setStats] = useState<PlayerStats>(() => loadPlayerStats());
  const [earnedStageStars, setEarnedStageStars] = useState<number | null>(null);
  const recordedMatchRef = useRef(false);
  const recordedArcadeRef = useRef(false);

  const { game, trumpBroken, statusMessage, lastRoundDeltas } = engine;
  const { round, players, phase } = game;

  const currentActor = players[round.turnId];
  const humanPlayer = players.south;
  const themeClass = `theme-${progress.equippedTheme}`;

  useEffect(() => {
    if (user && !user.isGuest && screen === 'game') {
      saveMatchState(engine);
    }
  }, [engine, user, screen]);

  useEffect(() => {
    if (
      session.kind === 'quick' &&
      phase === 'match_over' &&
      !recordedMatchRef.current &&
      user &&
      !user.isGuest
    ) {
      recordedMatchRef.current = true;
      setStats(recordMatchResult(engine));
    }
  }, [phase, engine, session.kind, user]);

  useEffect(() => {
    if (
      session.kind === 'arcade' &&
      session.stage !== undefined &&
      session.stageGlobalIndex !== undefined &&
      phase === 'round_over' &&
      !recordedArcadeRef.current &&
      user
    ) {
      recordedArcadeRef.current = true;
      const tricks = players.south.tricksWon;
      const score = players.south.score;
      const targets = session.stage.starTargets;
      const stars =
        tricks >= targets[2]
          ? 3
          : tricks >= targets[1]
            ? 2
            : tricks >= targets[0]
              ? 1
              : 0;
      setEarnedStageStars(stars);

      const nextProgress = saveArcadeStageResult(
        user,
        session.stage.id,
        session.stageGlobalIndex,
        tricks,
        score,
        targets,
      );
      setProgress(nextProgress);
    }
  }, [phase, session, players.south, user]);

  useEffect(() => {
    if (screen !== 'game') return;
    if (phase === 'round_over' || phase === 'match_over') return;
    if (currentActor.isHuman) return;

    const timer = window.setTimeout(() => {
      const activeMode =
        session.kind === 'arcade' ? 'single_auction' : session.config.mode;
      setEngine((prev) => stepBotTurn(prev, activeMode));
    }, 550);

    return () => window.clearTimeout(timer);
  }, [
    screen,
    phase,
    currentActor.isHuman,
    round.turnId,
    round.trickNumber,
    round.currentTrick.length,
    round.bidHistory.length,
    session,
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

  const handleLogin = (profile: UserProfile) => {
    saveUser(profile);
    setUser(profile);
    setProgress(loadArcadeProgress(profile));
    setShopFeedback('');
    setScreen('lobby');
  };

  const handleLogout = () => {
    logoutUser();
    setUser(null);
    setProgress(loadArcadeProgress(null));
    setShopFeedback('');
    setScreen('auth');
  };

  const handleSelectTheme = (themeId: TableThemeId, cost: number) => {
    if (!user) return;
    const res = buyOrEquipTheme(user, themeId, cost);
    setProgress(res.progress);
    setShopFeedback(res.ok ? 'Masa teması güncellendi.' : (res.error ?? ''));
  };

  const handleSelectBadge = (badgeId: BadgeId, cost: number) => {
    if (!user) return;
    const res = buyOrEquipBadge(user, badgeId, cost);
    setProgress(res.progress);
    setShopFeedback(res.ok ? 'Profil rozeti güncellendi.' : (res.error ?? ''));
  };

  const handleStartQuickMatch = (config: QuickMatchConfig) => {
    recordedMatchRef.current = false;
    recordedArcadeRef.current = false;
    setEarnedStageStars(null);
    setSession({ kind: 'quick', config });
    const nextEngine = createMatchForMode(
      config.mode,
      config.endType === 'score' ? config.targetScore : 999,
    );
    setEngine(nextEngine);
    setScreen('game');
  };

  const handleStartArcadeStage = (stage: ArcadeStage, globalIndex: number) => {
    recordedMatchRef.current = false;
    recordedArcadeRef.current = false;
    setEarnedStageStars(null);
    const nextSession: ActiveSession = {
      kind: 'arcade',
      config: {
        mode: 'single_auction',
        endType: 'rounds',
        targetScore: 999,
        maxRounds: 1,
      },
      stage,
      stageGlobalIndex: globalIndex,
    };
    setSession(nextSession);
    const baseEngine = createMatch(999, stage.seed);
    setEngine({
      ...baseEngine,
      game: {
        ...baseEngine.game,
        phase: 'playing',
        round: {
          ...baseEngine.game.round,
          highestBidderId: 'south',
          highestBid: stage.starTargets[0],
          trumpSuit: stage.trumpSuit,
          turnId: 'south',
        },
      },
      statusMessage: `${stage.regionId}. Bölge • ${stage.title} — ${stage.missionLabel}`,
    });
    setScreen('game');
  };

  const handleRestartMatch = () => {
    recordedMatchRef.current = false;
    recordedArcadeRef.current = false;
    setEarnedStageStars(null);
    if (
      session.kind === 'arcade' &&
      session.stage &&
      session.stageGlobalIndex !== undefined
    ) {
      handleStartArcadeStage(session.stage, session.stageGlobalIndex);
      return;
    }
    clearMatchState();
    setEngine(
      createMatchForMode(
        session.config.mode,
        session.config.endType === 'score' ? session.config.targetScore : 999,
      ),
    );
  };

  const handleNextRound = () => {
    if (
      session.config.endType === 'rounds' &&
      round.roundNumber >= session.config.maxRounds
    ) {
      setEngine((prev) => ({
        ...prev,
        game: { ...prev.game, phase: 'match_over' },
      }));
      return;
    }
    setEngine((prev) => startNextRound(prev));
  };

  if (screen === 'auth' || !user) {
    return (
      <div className={`batak-shell lobby-shell ${themeClass}`}>
        <AuthScreen onLogin={handleLogin} />
      </div>
    );
  }

  if (screen === 'lobby') {
    return (
      <div className={`batak-shell lobby-shell ${themeClass}`}>
        <LobbyScreen
          user={user}
          progress={progress}
          onOpenArcade={() => setScreen('arcade_map')}
          onOpenQuickSetup={() => setScreen('quick_setup')}
          onOpenShop={() => {
            setShopFeedback('');
            setScreen('shop');
          }}
          onLogout={handleLogout}
        />
      </div>
    );
  }

  if (screen === 'shop') {
    return (
      <div className={`batak-shell lobby-shell ${themeClass}`}>
        <StarShopScreen
          user={user}
          progress={progress}
          onBack={() => setScreen('lobby')}
          onSelectTheme={handleSelectTheme}
          onSelectBadge={handleSelectBadge}
          feedback={shopFeedback}
        />
      </div>
    );
  }

  if (screen === 'arcade_map') {
    return (
      <div className={`batak-shell lobby-shell ${themeClass}`}>
        <ArcadeMapScreen
          user={user}
          progress={progress}
          onBack={() => setScreen('lobby')}
          onStartStage={handleStartArcadeStage}
        />
      </div>
    );
  }

  if (screen === 'quick_setup') {
    return (
      <div className={`batak-shell lobby-shell ${themeClass}`}>
        <QuickSetupScreen
          onBack={() => setScreen('lobby')}
          onStartQuickMatch={handleStartQuickMatch}
        />
      </div>
    );
  }

  const trumpMeta = round.trumpSuit ? SUIT_META[round.trumpSuit] : null;
  const teamScores = getTeamScores({
    south: players.south.score,
    north: players.north.score,
    west: players.west.score,
    east: players.east.score,
  });

  return (
    <div className={`batak-shell ${themeClass}`}>
      <header className="batak-header">
        <div>
          <div className="batak-meta">
            <span>
              {session.kind === 'arcade' && session.stage
                ? `${session.stage.regionId}. Bölge • ${session.stage.title}`
                : `Tur ${round.roundNumber}`}
            </span>
            <span>•</span>
            <span>El {round.trickNumber}/13</span>
            {session.kind === 'quick' && session.config.endType === 'score' && (
              <>
                <span>•</span>
                <span>Hedef: {game.targetScore}</span>
              </>
            )}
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
              onClick={() =>
                setScreen(session.kind === 'arcade' ? 'arcade_map' : 'lobby')
              }
            >
              Çık
            </button>
            <button
              type="button"
              aria-expanded={isScoreDrawerOpen}
              onClick={() => setIsScoreDrawerOpen((open) => !open)}
            >
              Skor
            </button>
            <button type="button" onClick={handleRestartMatch}>
              Yeni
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
              <button
                type="button"
                onClick={() => setEngine((prev) => submitBid(prev, 'south', 0))}
              >
                Pas
              </button>
              {bidOptions.map((bid) => (
                <button
                  key={bid}
                  type="button"
                  onClick={() =>
                    setEngine((prev) => submitBid(prev, 'south', bid))
                  }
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
                  onClick={() =>
                    setEngine((prev) => selectTrump(prev, 'south', suit))
                  }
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
                  {session.kind === 'arcade'
                    ? `Kazandığın Yıldız: ${'★'.repeat(earnedStageStars ?? 0)}${'☆'.repeat(3 - (earnedStageStars ?? 0))} (${humanPlayer.tricksWon} el)`
                    : phase === 'match_over'
                      ? 'Maç Tamamlandı'
                      : `Tur ${round.roundNumber} Özeti`}
                </strong>
                {session.kind === 'arcade' && session.stage && (
                  <div className="batak-deltas">
                    <span>
                      {
                        evaluateArcadeMission(
                          session.stage,
                          humanPlayer.tricksWon,
                          humanPlayer.score,
                          trumpBroken,
                        ).summary
                      }
                    </span>
                  </div>
                )}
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

              {session.kind === 'arcade' ? (
                <button type="button" onClick={() => setScreen('arcade_map')}>
                  Haritaya Dön
                </button>
              ) : phase === 'round_over' ? (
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

      {isScoreDrawerOpen && (
        <div
          className="batak-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Skor Tablosu"
          onClick={() => setIsScoreDrawerOpen(false)}
        >
          <aside className="batak-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="batak-drawer-head">
              <h2>Skor Tablosu</h2>
              <button
                type="button"
                onClick={() => setIsScoreDrawerOpen(false)}
              >
                Kapat
              </button>
            </div>

            {session.kind === 'quick' && session.config.mode === 'paired_auction' && (
              <div className="batak-stats-grid">
                <div>
                  <span>Sen + Kuzey</span>
                  <strong>{teamScores.ns}</strong>
                </div>
                <div>
                  <span>Doğu + Batı</span>
                  <strong>{teamScores.ew}</strong>
                </div>
                <div>
                  <span>Hedef</span>
                  <strong>
                    {session.config.endType === 'score'
                      ? game.targetScore
                      : `${session.config.maxRounds} El`}
                  </strong>
                </div>
              </div>
            )}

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
                onClick={() =>
                  setEngine((prev) => playCard(prev, 'south', card.id))
                }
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