import { useEffect, useMemo, useState } from 'react';
import {
  ARCADE_REGIONS,
  STAGES_PER_REGION,
  type ArcadeStage,
  type GameModeType,
} from '../data/arcade';
import { PROFILE_BADGES, TABLE_THEMES } from '../data/rewards';
import {
  getAvailableStars,
  getTotalEarnedStars,
  loadLeaderboard,
  loadLeaderboardRemote,
  signInWithEmail,
  signUpWithEmail,
  type ArcadeProgress,
  type LeaderboardEntry,
  type UserProfile,
} from '../engine/account';
import { isSupabaseConfigured } from '../lib/supabase';

export type QuickSceneOption =
  | 'auto'
  | 'student_flat'
  | 'neighborhood_cafe'
  | 'turkish_casino';

export interface QuickMatchConfig {
  mode: GameModeType;
  endType: 'score' | 'rounds';
  targetScore: number;
  maxRounds: number;
  sceneKey: QuickSceneOption;
}

interface AuthScreenProps {
  onLogin: (user: UserProfile) => void;
}

export function AuthScreen({ onLogin }: AuthScreenProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    const cleanName = username.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Geçerli bir e-posta adresi gir.');
      return;
    }
    if (tab === 'register' && cleanName.length < 2) {
      setError('Kullanıcı adı en az 2 karakter olmalı.');
      return;
    }
    if (password.length < 6) {
      setError('Şifre en az 6 karakter olmalı.');
      return;
    }

    if (!isSupabaseConfigured) {
      setError('Supabase yapılandırılmamış; misafir girişini kullanabilirsin.');
      return;
    }

    setSubmitting(true);
    setError('');

    const result =
      tab === 'login'
        ? await signInWithEmail(cleanEmail, password)
        : await signUpWithEmail(
            cleanEmail,
            password,
            cleanName || cleanEmail.split('@')[0],
          );

    setSubmitting(false);

    if (!result.ok || !result.user) {
      setError(result.error ?? 'İşlem başarısız oldu.');
      return;
    }

    onLogin(result.user);
  };

  return (
    <div className="lobby-card">
      <div className="lobby-brand">
        <span className="lobby-badge">
          {isSupabaseConfigured ? 'PWA • BULUT' : 'PWA • OFFLINE'}
        </span>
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
          E-posta
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ornek@mail.com"
            autoComplete="email"
          />
        </label>
        {tab === 'register' && (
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
        )}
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
        <button
          type="submit"
          className="lobby-primary-btn"
          disabled={submitting}
        >
          {submitting
            ? 'Bekleniyor...'
            : tab === 'login'
              ? 'Giriş Yap'
              : 'Kayıt Ol ve Başla'}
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
            <p>Öğrenci Evi, Mahalle Kahvesi, Türk Kumarhanesi haritası ve Top 10.</p>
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
  onSelectTheme: (
    themeId: (typeof TABLE_THEMES)[number]['id'],
    cost: number,
  ) => void;
  onSelectBadge: (
    badgeId: (typeof PROFILE_BADGES)[number]['id'],
    cost: number,
  ) => void;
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
        <div
          className={
            feedback.startsWith('Yetersiz') || feedback.startsWith('Misafir')
              ? 'lobby-error'
              : 'lobby-notice'
          }
        >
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

function BotAvatar({ src, name }: { src: string; name: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <span className="bot-avatar-fallback" aria-hidden="true">
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      className="bot-avatar-img"
      style={{ objectPosition: 'center 18%' }}
      onError={() => setFailed(true)}
    />
  );
}

function getEffectiveTargets(
  stage: ArcadeStage,
  progress: ArcadeProgress,
): [number, number, number] {
  const saved = (
    progress.stages[stage.id] as { targets?: [number, number, number] } | undefined
  )?.targets;
  if (saved && saved.length === 3) {
    return saved;
  }
  return stage.starTargets;
}

export function ArcadeMapScreen({
  user,
  progress,
  onBack,
  onStartStage,
}: ArcadeMapScreenProps) {
  const [selectedRegionId, setSelectedRegionId] = useState(1);
  const [selectedStage, setSelectedStage] = useState<{
    stage: ArcadeStage;
    globalIndex: number;
  } | null>(null);
  const [mapImgFailed, setMapImgFailed] = useState(false);
  const [leaderboardStage, setLeaderboardStage] = useState<ArcadeStage | null>(
    null,
  );
  const [top10, setTop10] = useState<LeaderboardEntry[]>([]);
  const [loadingTop10, setLoadingTop10] = useState(false);

  const region =
    ARCADE_REGIONS.find((r) => r.id === selectedRegionId) ?? ARCADE_REGIONS[0];

  const isRegionUnlocked = (regionId: number) => {
    if (regionId === 1) return true;
    if (regionId === 2) return progress.unlockedStageIndex >= STAGES_PER_REGION;
    return progress.unlockedStageIndex >= STAGES_PER_REGION * 2;
  };

  const regionOffset = (region.id - 1) * STAGES_PER_REGION;

  const { routePoints, progressPoints } = useMemo(() => {
    const pts = region.stages.map(
      (s) => `${s.mapCoords.x * 10},${s.mapCoords.y * 6}`,
    );
    const unlockedCount = region.stages.filter((_, idx) =>
      user.isGuest ? true : regionOffset + idx <= progress.unlockedStageIndex,
    ).length;

    return {
      routePoints: pts.join(' '),
      progressPoints: pts.slice(0, Math.max(1, unlockedCount)).join(' '),
    };
  }, [region, regionOffset, user.isGuest, progress.unlockedStageIndex]);

  useEffect(() => {
    setMapImgFailed(false);
    const firstUnlockedIdx = region.stages.findIndex(
      (_, idx) =>
        user.isGuest || regionOffset + idx <= progress.unlockedStageIndex,
    );
    const idx = firstUnlockedIdx >= 0 ? firstUnlockedIdx : 0;
    setSelectedStage({
      stage: region.stages[idx],
      globalIndex: regionOffset + idx,
    });
  }, [region, regionOffset, user.isGuest, progress.unlockedStageIndex]);

  useEffect(() => {
    if (!leaderboardStage) {
      setTop10([]);
      return;
    }

    let cancelled = false;
    setLoadingTop10(true);
    setTop10(loadLeaderboard(leaderboardStage.id));

    void loadLeaderboardRemote(leaderboardStage.id).then((remoteList) => {
      if (!cancelled) {
        setTop10(remoteList);
        setLoadingTop10(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [leaderboardStage]);

  const botList = [region.bots.west, region.bots.north, region.bots.east];
  const selectedTargets = selectedStage
    ? getEffectiveTargets(selectedStage.stage, progress)
    : null;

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
          const shortTitle = reg.name.split(': ')[1] ?? `${reg.id}. Bölge`;
          return (
            <button
              key={reg.id}
              type="button"
              disabled={!unlocked}
              className={reg.id === selectedRegionId ? 'active' : ''}
              onClick={() => setSelectedRegionId(reg.id)}
            >
              {unlocked
                ? `${reg.id}. ${shortTitle}`
                : `${reg.id}. Bölge (Kilitli)`}
            </button>
          );
        })}
      </div>

      <p className="lobby-desc">
        <strong>{region.name}</strong> — {region.description}
      </p>

      <div className={`arcade-map-canvas region-${region.themeKey}`}>
        {!mapImgFailed && (
          <img
            src={region.mapImage}
            alt={region.name}
            className="arcade-map-bg"
            onError={() => setMapImgFailed(true)}
          />
        )}
        <div className="arcade-map-scrim" />

        <svg
          className="arcade-map-route"
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline className="route-track" points={routePoints} />
          <polyline className="route-progress" points={progressPoints} />
        </svg>

        {region.stages.map((stage, idx) => {
          const globalIndex = regionOffset + idx;
          const unlocked =
            user.isGuest || globalIndex <= progress.unlockedStageIndex;
          const rec = progress.stages[stage.id];
          const stars = rec?.stars ?? 0;
          const isSelected = selectedStage?.stage.id === stage.id;
          const targets = getEffectiveTargets(stage, progress);

          return (
            <button
              key={stage.id}
              type="button"
              disabled={!unlocked}
              style={{
                left: `${stage.mapCoords.x}%`,
                top: `${stage.mapCoords.y}%`,
              }}
              className={`map-table-node ${unlocked ? 'unlocked' : 'locked'} ${
                isSelected ? 'selected' : ''
              } ${stars > 0 ? 'cleared' : ''}`}
              onClick={() => setSelectedStage({ stage, globalIndex })}
              title={`${stage.title} • Hedef: ${targets.join('/')}`}
            >
              <span className="map-node-num">{stage.tableNumber}</span>
              <span className="map-node-stars">
                {stars > 0 ? '★'.repeat(stars) : unlocked ? '•' : '🔒'}
              </span>
            </button>
          );
        })}
      </div>

      {selectedStage && selectedTargets && (
        <div className="map-stage-sheet">
          <div className="map-stage-info">
            <div>
              <strong>
                {region.name.split(': ')[1]} — {selectedStage.stage.title}
              </strong>
              <p>
                {selectedStage.stage.isFullMatch
                  ? 'Final Maçı (51 Puan)'
                  : `Hedef: ${selectedTargets[0]}★ / ${selectedTargets[1]}★★ / ${selectedTargets[2]}★★★ el`}
              </p>
            </div>
            <span className="map-stage-targets">
              ★ {selectedTargets[0]}/{selectedTargets[1]}/{selectedTargets[2]}
            </span>
          </div>
          <div className="map-stage-actions">
            <button
              type="button"
              className="lobby-ghost-btn"
              onClick={() => setLeaderboardStage(selectedStage.stage)}
            >
              Top 10
            </button>
            <button
              type="button"
              className="lobby-primary-btn"
              onClick={() =>
                onStartStage(selectedStage.stage, selectedStage.globalIndex)
              }
            >
              Masaya Otur
            </button>
          </div>
        </div>
      )}

      <div className="region-atmosphere-strip">
        <div className="region-accessories">
          {region.accessories.map((item) => (
            <span key={item} className="accessory-chip">
              {item}
            </span>
          ))}
        </div>
        <div className="region-bots-row">
          {botList.map((bot) => (
            <div key={bot.id} className="region-bot-card">
              <BotAvatar src={bot.avatarSrc} name={bot.name} />
              <div>
                <strong>{bot.name}</strong>
                <span>{bot.role}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {leaderboardStage && (
        <div
          className="batak-drawer-backdrop"
          onClick={() => setLeaderboardStage(null)}
        >
          <div className="batak-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="batak-drawer-head">
              <h2>
                {leaderboardStage.regionId}. Bölge — {leaderboardStage.title} Top
                10
              </h2>
              <button type="button" onClick={() => setLeaderboardStage(null)}>
                Kapat
              </button>
            </div>
            {loadingTop10 && top10.length === 0 ? (
              <p className="lobby-desc">Liderlik tablosu yükleniyor...</p>
            ) : top10.length === 0 ? (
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
  const [sceneKey, setSceneKey] = useState<QuickSceneOption>('auto');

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

        <span className="lobby-label">Ortam</span>
        <div className="lobby-choice-group">
          <button
            type="button"
            className={sceneKey === 'auto' ? 'active' : ''}
            onClick={() => setSceneKey('auto')}
          >
            Otomatik
          </button>
          <button
            type="button"
            className={sceneKey === 'student_flat' ? 'active' : ''}
            onClick={() => setSceneKey('student_flat')}
          >
            Öğrenci Evi
          </button>
          <button
            type="button"
            className={sceneKey === 'neighborhood_cafe' ? 'active' : ''}
            onClick={() => setSceneKey('neighborhood_cafe')}
          >
            Kahvehane
          </button>
          <button
            type="button"
            className={sceneKey === 'turkish_casino' ? 'active' : ''}
            onClick={() => setSceneKey('turkish_casino')}
          >
            Kumarhane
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
            onStartQuickMatch({
              mode,
              endType,
              targetScore,
              maxRounds,
              sceneKey,
            })
          }
        >
          Masaya Geç
        </button>
      </div>
    </div>
  );
}