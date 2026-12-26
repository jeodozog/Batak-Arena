import { useMemo, useState } from 'react';
import {
  ARCADE_REGIONS,
  type ArcadeStage,
  type GameModeType,
} from '../data/arcade';
import { PROFILE_BADGES, TABLE_THEMES } from '../data/rewards';
import {
  getAvailableStars,
  getTotalEarnedStars,
  loadLeaderboard,
  type ArcadeProgress,
  type UserProfile,
} from '../engine/account';

export interface QuickMatchConfig {
  mode: GameModeType;
  endType: 'score' | 'rounds';
  targetScore: number;
  maxRounds: number;
}

interface AuthScreenProps {
  onLogin: (user: UserProfile) => void;
}

export function AuthScreen({ onLogin }: AuthScreenProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = username.trim();
    if (clean.length < 2) {
      setError('Kullanıcı adı en az 2 karakter olmalı.');
      return;
    }
    if (password.length < 3) {
      setError('Şifre en az 3 karakter olmalı.');
      return;
    }
    setError('');
    onLogin({ username: clean, isGuest: false });
  };

  return (
    <div className="lobby-card">
      <div className="lobby-brand">
        <span className="lobby-badge">PWA • OFFLINE</span>
        <h1>Batak Arena</h1>
        <p>Üye girişi yap ve Arcade bulmacalarında ilerle ya da Hızlı Oyun aç.</p>
      </div>

      <div className="lobby-tabs">
        <button
          type="button"
          className={tab === 'login' ? 'active' : ''}
          onClick={() => {
            setTab('login');
            setError('');
          }}
        >
          Giriş Yap
        </button>
        <button
          type="button"
          className={tab === 'register' ? 'active' : ''}
          onClick={() => {
            setTab('register');
            setError('');
          }}
        >
          Üye Ol
        </button>
      </div>

      <form className="lobby-form" onSubmit={handleSubmit}>
        <label>
          Kullanıcı Adı
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="ör. Arif"
            autoComplete="username"
          />
        </label>
        <label>
          Şifre
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••"
            autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
          />
        </label>
        {error && <p className="lobby-error">{error}</p>}
        <button type="submit" className="lobby-primary-btn">
          {tab === 'login' ? 'Giriş Yap' : 'Kayıt Ol ve Başla'}
        </button>
      </form>

      <div className="lobby-divider">veya</div>

      <button
        type="button"
        className="lobby-secondary-btn"
        onClick={() => onLogin({ username: 'Misafir', isGuest: true })}
      >
        Misafir Girişi (İlerleme Kaydedilmez)
      </button>
    </div>
  );
}

interface LobbyScreenProps {
  user: UserProfile;
  progress: ArcadeProgress;
  onOpenArcade: () => void;
  onOpenQuickSetup: () => void;
  onOpenShop: () => void;
  onLogout: () => void;
}

export function LobbyScreen({
  user,
  progress,
  onOpenArcade,
  onOpenQuickSetup,
  onOpenShop,
  onLogout,
}: LobbyScreenProps) {
  const totalStars = useMemo(() => getTotalEarnedStars(progress), [progress]);
  const availableStars = useMemo(
    () => getAvailableStars(progress),
    [progress],
  );
  const badgeMeta =
    PROFILE_BADGES.find((b) => b.id === progress.equippedBadge) ??
    PROFILE_BADGES[0];

  return (
    <div className="lobby-card">
      <div className="lobby-topbar">
        <div>
          <span className="lobby-sub">Hoş geldin</span>
          <h2>
            {badgeMeta.icon !== '•' && `${badgeMeta.icon} `}
            {user.username} {user.isGuest && <small>(Misafir)</small>}
          </h2>
        </div>
        <button type="button" className="lobby-ghost-btn" onClick={onLogout}>
          Çıkış
        </button>
      </div>

      {user.isGuest ? (
        <div className="lobby-notice">
          Misafir modundasın: Yıldızlar, bölge ilerlemesi ve mağaza alımları kaydedilmez.
        </div>
      ) : (
        <div className="lobby-kpi-row">
          <div>
            <span>Harcanabilir ★</span>
            <strong>★ {availableStars}</strong>
          </div>
          <div>
            <span>Toplam / Açık</span>
            <strong>
              ★{totalStars} • M{progress.unlockedStageIndex + 1}
            </strong>
          </div>
        </div>
      )}

      <div className="lobby-mode-list">
        <button type="button" className="lobby-mode-card" onClick={onOpenArcade}>
          <div>
            <strong>Arcade Mode</strong>
            <p>Bölgeler, 30 masalık sabit el bulmacaları, 1–3 yıldız ve Top 10.</p>
          </div>
          <span>→</span>
        </button>

        <button
          type="button"
          className="lobby-mode-card"
          onClick={onOpenQuickSetup}
        >
          <div>
            <strong>Hızlı Oyun</strong>
            <p>Tekli İhale, Eşli İhale veya Koz Maça; el ya da puan hedefi seç.</p>
          </div>
          <span>→</span>
        </button>

        <button type="button" className="lobby-mode-card" onClick={onOpenShop}>
          <div>
            <strong>Yıldız Mağazası</strong>
            <p>Kazandığın yıldızlarla masa çuhası ve profil rozeti aç.</p>
          </div>
          <span>★</span>
        </button>
      </div>
    </div>
  );
}

interface StarShopScreenProps {
  user: UserProfile;
  progress: ArcadeProgress;
  onBack: () => void;
  onSelectTheme: (themeId: (typeof TABLE_THEMES)[number]['id'], cost: number) => void;
  onSelectBadge: (badgeId: (typeof PROFILE_BADGES)[number]['id'], cost: number) => void;
  feedback: string;
}

export function StarShopScreen({
  user,
  progress,
  onBack,
  onSelectTheme,
  onSelectBadge,
  feedback,
}: StarShopScreenProps) {
  const availableStars = getAvailableStars(progress);

  return (
    <div className="lobby-card">
      <div className="lobby-topbar">
        <button type="button" className="lobby-ghost-btn" onClick={onBack}>
          ← Lobi
        </button>
        <h2>Yıldız Mağazası</h2>
        <span className="lobby-pill">
          {user.isGuest ? 'Kayıtsız' : `★ ${availableStars}`}
        </span>
      </div>

      {feedback && (
        <div className={feedback.startsWith('Yetersiz') || feedback.startsWith('Misafir') ? 'lobby-error' : 'lobby-notice'}>
          {feedback}
        </div>
      )}

      <div className="lobby-form">
        <span className="lobby-label">Masa Temaları</span>
        <div className="shop-list">
          {TABLE_THEMES.map((theme) => {
            const owned = progress.unlockedThemes.includes(theme.id);
            const equipped = progress.equippedTheme === theme.id;
            return (
              <div key={theme.id} className="shop-item">
                <div className="shop-item-left">
                  <span
                    className="shop-swatch"
                    style={{ background: theme.swatch }}
                  />
                  <div>
                    <strong>{theme.name}</strong>
                    <p>{theme.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className={equipped ? 'shop-btn equipped' : 'shop-btn'}
                  onClick={() => onSelectTheme(theme.id, theme.cost)}
                >
                  {equipped ? 'Aktif' : owned ? 'Seç' : `★ ${theme.cost}`}
                </button>
              </div>
            );
          })}
        </div>

        <span className="lobby-label">Profil Rozetleri</span>
        <div className="shop-list">
          {PROFILE_BADGES.map((badge) => {
            const owned = progress.unlockedBadges.includes(badge.id);
            const equipped = progress.equippedBadge === badge.id;
            return (
              <div key={badge.id} className="shop-item">
                <div className="shop-item-left">
                  <span className="shop-badge-icon">{badge.icon}</span>
                  <div>
                    <strong>{badge.name}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  className={equipped ? 'shop-btn equipped' : 'shop-btn'}
                  onClick={() => onSelectBadge(badge.id, badge.cost)}
                >
                  {equipped ? 'Aktif' : owned ? 'Seç' : `★ ${badge.cost}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface ArcadeMapScreenProps {
  user: UserProfile;
  progress: ArcadeProgress;
  onBack: () => void;
  onStartStage: (stage: ArcadeStage, globalIndex: number) => void;
}

export function ArcadeMapScreen({
  user,
  progress,
  onBack,
  onStartStage,
}: ArcadeMapScreenProps) {
  const [selectedRegionId, setSelectedRegionId] = useState(1);
  const [leaderboardStage, setLeaderboardStage] = useState<ArcadeStage | null>(
    null,
  );

  const region =
    ARCADE_REGIONS.find((r) => r.id === selectedRegionId) ?? ARCADE_REGIONS[0];

  const isRegionUnlocked = (regionId: number) => {
    if (regionId === 1) return true;
    return progress.unlockedStageIndex >= 30;
  };

  const regionOffset = (region.id - 1) * 30;
  const top10 = leaderboardStage ? loadLeaderboard(leaderboardStage.id) : [];

  return (
    <div className="lobby-card wide">
      <div className="lobby-topbar">
        <button type="button" className="lobby-ghost-btn" onClick={onBack}>
          ← Lobi
        </button>
        <h2>Arcade Haritası</h2>
        <span className="lobby-pill">
          {user.isGuest ? 'Kayıtsız' : `★ ${getAvailableStars(progress)}`}
        </span>
      </div>

      <div className="lobby-region-tabs">
        {ARCADE_REGIONS.map((reg) => {
          const unlocked = isRegionUnlocked(reg.id);
          return (
            <button
              key={reg.id}
              type="button"
              disabled={!unlocked}
              className={reg.id === selectedRegionId ? 'active' : ''}
              onClick={() => setSelectedRegionId(reg.id)}
            >
              {unlocked ? `${reg.id}. Bölge` : `${reg.id}. Bölge (Kilitli)`}
            </button>
          );
        })}
      </div>

      <p className="lobby-desc">
        <strong>{region.name}</strong> — {region.description}
      </p>

      <div className="arcade-grid">
        {region.stages.map((stage, idx) => {
          const globalIndex = regionOffset + idx;
          const unlocked =
            user.isGuest || globalIndex <= progress.unlockedStageIndex;
          const rec = progress.stages[stage.id];
          const stars = rec?.stars ?? 0;

          return (
            <div
              key={stage.id}
              className={`arcade-tile ${unlocked ? 'unlocked' : 'locked'}`}
            >
              <button
                type="button"
                disabled={!unlocked}
                className="arcade-tile-main"
                onClick={() => onStartStage(stage, globalIndex)}
              >
                <span className="arcade-num">M{stage.tableNumber}</span>
                <span className="arcade-stars">
                  {'★'.repeat(stars)}
                  {'☆'.repeat(3 - stars)}
                </span>
                <span className="arcade-target">
                  Hedef: {stage.starTargets[0]}/{stage.starTargets[1]}/{stage.starTargets[2]}
                </span>
              </button>
              <button
                type="button"
                className="arcade-top-btn"
                onClick={() => setLeaderboardStage(stage)}
                aria-label={`${stage.title} Top 10`}
              >
                Top 10
              </button>
            </div>
          );
        })}
      </div>

      {leaderboardStage && (
        <div
          className="batak-drawer-backdrop"
          onClick={() => setLeaderboardStage(null)}
        >
          <div className="batak-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="batak-drawer-head">
              <h2>
                {leaderboardStage.regionId}. Bölge — {leaderboardStage.title} Top 10
              </h2>
              <button type="button" onClick={() => setLeaderboardStage(null)}>
                Kapat
              </button>
            </div>
            {top10.length === 0 ? (
              <p className="lobby-desc">Bu masa için henüz kayıtlı rekor yok.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Oyuncu</th>
                    <th>El</th>
                    <th>Puan</th>
                  </tr>
                </thead>
                <tbody>
                  {top10.map((entry, i) => (
                    <tr key={`${entry.username}-${entry.date}-${i}`}>
                      <td>{i + 1}</td>
                      <td>{entry.username}</td>
                      <td>{entry.tricks}</td>
                      <td>{entry.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface QuickSetupScreenProps {
  onBack: () => void;
  onStartQuickMatch: (config: QuickMatchConfig) => void;
}

export function QuickSetupScreen({
  onBack,
  onStartQuickMatch,
}: QuickSetupScreenProps) {
  const [mode, setMode] = useState<GameModeType>('single_auction');
  const [endType, setEndType] = useState<'score' | 'rounds'>('score');
  const [targetScore, setTargetScore] = useState(51);
  const [maxRounds, setMaxRounds] = useState(5);

  return (
    <div className="lobby-card">
      <div className="lobby-topbar">
        <button type="button" className="lobby-ghost-btn" onClick={onBack}>
          ← Lobi
        </button>
        <h2>Hızlı Oyun</h2>
        <span />
      </div>

      <div className="lobby-form">
        <span className="lobby-label">Oyun Tarzı</span>
        <div className="lobby-choice-group">
          <button
            type="button"
            className={mode === 'single_auction' ? 'active' : ''}
            onClick={() => setMode('single_auction')}
          >
            Tekli İhale
          </button>
          <button
            type="button"
            className={mode === 'paired_auction' ? 'active' : ''}
            onClick={() => setMode('paired_auction')}
          >
            Eşli İhale
          </button>
          <button
            type="button"
            className={mode === 'koz_maca' ? 'active' : ''}
            onClick={() => setMode('koz_maca')}
          >
            Koz Maça
          </button>
        </div>

        <span className="lobby-label">Bitiş Koşulu</span>
        <div className="lobby-choice-group">
          <button
            type="button"
            className={endType === 'score' ? 'active' : ''}
            onClick={() => setEndType('score')}
          >
            Hedef Puan
          </button>
          <button
            type="button"
            className={endType === 'rounds' ? 'active' : ''}
            onClick={() => setEndType('rounds')}
          >
            El Sayısı
          </button>
        </div>

        {endType === 'score' ? (
          <label>
            Bitiş Puanı
            <select
              value={targetScore}
              onChange={(e) => setTargetScore(Number(e.target.value))}
            >
              <option value={31}>31 Puan</option>
              <option value={51}>51 Puan</option>
              <option value={101}>101 Puan</option>
            </select>
          </label>
        ) : (
          <label>
            Oynanacak El (Tur) Sayısı
            <select
              value={maxRounds}
              onChange={(e) => setMaxRounds(Number(e.target.value))}
            >
              <option value={1}>1 El</option>
              <option value={3}>3 El</option>
              <option value={5}>5 El</option>
              <option value={10}>10 El</option>
            </select>
          </label>
        )}

        <button
          type="button"
          className="lobby-primary-btn"
          onClick={() =>
            onStartQuickMatch({ mode, endType, targetScore, maxRounds })
          }
        >
          Masaya Geç
        </button>
      </div>
    </div>
  );
}