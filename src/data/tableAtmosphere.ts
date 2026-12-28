import type { PlayerId } from '../engine/types';

export type TableSceneKey = 'student_flat' | 'neighborhood_cafe' | 'las_vegas';

export type CharacterGender = 'male' | 'female';

export interface TableProp {
  id: string;
  label: string;
  icon: string;
  /** % cinsinden masa içi konum */
  x: number;
  y: number;
  rot: number;
  scale?: number;
}

export interface CharacterProfile {
  id: string;
  name: string;
  gender: CharacterGender;
  role: string;
  accent: string;
  avatarSrc?: string;
}

export interface TableSceneConfig {
  key: TableSceneKey;
  title: string;
  clothLabel: string;
  props: TableProp[];
  roster: CharacterProfile[];
}

const AVATAR_FOLDERS: Record<TableSceneKey, string> = {
  student_flat: 'student_flat',
  neighborhood_cafe: 'neighborhood_cafe',
  las_vegas: 'turkish_casino',
};

const makeAvatarPath = (sceneKey: TableSceneKey, index: number) =>
  `/avatars/${AVATAR_FOLDERS[sceneKey]}/char-${String(index).padStart(2, '0')}.jpg`;

export const STUDENT_ROSTER: CharacterProfile[] = [
  { id: 'stu-01', name: 'Mert', gender: 'male', role: 'Vizelerden kaçan', accent: '#38bdf8', avatarSrc: makeAvatarPath('student_flat', 1) },
  { id: 'stu-02', name: 'Zeynep', gender: 'female', role: 'Kütüphane müdavimi', accent: '#f472b6', avatarSrc: makeAvatarPath('student_flat', 2) },
  { id: 'stu-03', name: 'Kaan', gender: 'male', role: 'Burs bekleyen', accent: '#fbbf24', avatarSrc: makeAvatarPath('student_flat', 3) },
  { id: 'stu-04', name: 'Ece', gender: 'female', role: 'Yurttan kaçak', accent: '#a78bfa', avatarSrc: makeAvatarPath('student_flat', 4) },
  { id: 'stu-05', name: 'Burak', gender: 'male', role: 'Kampüs DJ’i', accent: '#34d399', avatarSrc: makeAvatarPath('student_flat', 5) },
  { id: 'stu-06', name: 'Deniz', gender: 'female', role: 'Kodcu', accent: '#22d3ee', avatarSrc: makeAvatarPath('student_flat', 6) },
  { id: 'stu-07', name: 'Selin', gender: 'female', role: 'Erasmus dönüşü', accent: '#fb7185', avatarSrc: makeAvatarPath('student_flat', 7) },
  { id: 'stu-08', name: 'Emre', gender: 'male', role: 'Çay demleyen', accent: '#f59e0b', avatarSrc: makeAvatarPath('student_flat', 8) },
  { id: 'stu-09', name: 'İrem', gender: 'female', role: 'Not avcısı', accent: '#c084fc', avatarSrc: makeAvatarPath('student_flat', 9) },
  { id: 'stu-10', name: 'Arda', gender: 'male', role: 'Halı saha kaptanı', accent: '#4ade80', avatarSrc: makeAvatarPath('student_flat', 10) },
  { id: 'stu-11', name: 'Ceren', gender: 'female', role: 'Kahve bağımlısı', accent: '#f97316', avatarSrc: makeAvatarPath('student_flat', 11) },
  { id: 'stu-12', name: 'Ozan', gender: 'male', role: 'Ev sahibi', accent: '#60a5fa', avatarSrc: makeAvatarPath('student_flat', 12) },
];

export const CAFE_ROSTER: CharacterProfile[] = [
  { id: 'cafe-01', name: 'Hüseyin Abi', gender: 'male', role: 'Taşların efendisi', accent: '#4ade80', avatarSrc: makeAvatarPath('neighborhood_cafe', 1) },
  { id: 'cafe-02', name: 'Rıza Dayı', gender: 'male', role: 'İnce belli ustası', accent: '#fbbf24', avatarSrc: makeAvatarPath('neighborhood_cafe', 2) },
  { id: 'cafe-03', name: 'Cemal', gender: 'male', role: 'Skor yazıcı', accent: '#38bdf8', avatarSrc: makeAvatarPath('neighborhood_cafe', 3) },
  { id: 'cafe-04', name: 'Nuri', gender: 'male', role: 'Koz koklayan', accent: '#f97316', avatarSrc: makeAvatarPath('neighborhood_cafe', 4) },
  { id: 'cafe-05', name: 'Şaban', gender: 'male', role: 'Tavlacı', accent: '#a3e635', avatarSrc: makeAvatarPath('neighborhood_cafe', 5) },
  { id: 'cafe-06', name: 'İsmail', gender: 'male', role: 'Mahalle bekçisi', accent: '#2dd4bf', avatarSrc: makeAvatarPath('neighborhood_cafe', 6) },
  { id: 'cafe-07', name: 'Fikret', gender: 'male', role: 'Eski şampiyon', accent: '#facc15', avatarSrc: makeAvatarPath('neighborhood_cafe', 7) },
  { id: 'cafe-08', name: 'Yılmaz', gender: 'male', role: 'Çırak', accent: '#94a3b8', avatarSrc: makeAvatarPath('neighborhood_cafe', 8) },
  { id: 'cafe-09', name: 'Kadir', gender: 'male', role: 'Söz kesmez', accent: '#fb7185', avatarSrc: makeAvatarPath('neighborhood_cafe', 9) },
  { id: 'cafe-10', name: 'Turgut', gender: 'male', role: 'Köşe masası', accent: '#34d399', avatarSrc: makeAvatarPath('neighborhood_cafe', 10) },
  { id: 'cafe-11', name: 'Halil', gender: 'male', role: 'Tavşan kaçıran', accent: '#c084fc', avatarSrc: makeAvatarPath('neighborhood_cafe', 11) },
  { id: 'cafe-12', name: 'Salih', gender: 'male', role: 'Kahveci', accent: '#f59e0b', avatarSrc: makeAvatarPath('neighborhood_cafe', 12) },
];

/**
 * Not: `char-01` .. `char-12` sıralamasını kendi `public/avatars/turkish_casino/`
 * görsellerine göre ayarlayabilirsin; tek tek değiştirmek için sadece ilgili satırın
 * `name`, `gender` ve `avatarSrc` numarasını eşleştirmen yeterli.
 */
export const CASINO_ROSTER: CharacterProfile[] = [
  { id: 'cas-01', name: 'Viktor', gender: 'male', role: 'High Roller', accent: '#fde68a', avatarSrc: makeAvatarPath('las_vegas', 1) },
  { id: 'cas-02', name: 'Elena', gender: 'female', role: 'Soğukkanlı', accent: '#f43f5e', avatarSrc: makeAvatarPath('las_vegas', 2) },
  { id: 'cas-03', name: 'Marco', gender: 'male', role: 'Kart sayıcı', accent: '#a855f7', avatarSrc: makeAvatarPath('las_vegas', 3) },
  { id: 'cas-04', name: 'Sora', gender: 'female', role: 'VIP konuk', accent: '#38bdf8', avatarSrc: makeAvatarPath('las_vegas', 4) },
  { id: 'cas-05', name: 'Damian', gender: 'male', role: 'Blöfçü', accent: '#f59e0b', avatarSrc: makeAvatarPath('las_vegas', 5) },
  { id: 'cas-06', name: 'Nadia', gender: 'female', role: 'Kasa gözdesi', accent: '#ec4899', avatarSrc: makeAvatarPath('las_vegas', 6) },
  { id: 'cas-07', name: 'Leon', gender: 'male', role: 'Gece kuşu', accent: '#6366f1', avatarSrc: makeAvatarPath('las_vegas', 7) },
  { id: 'cas-08', name: 'Aria', gender: 'female', role: 'Şans meleği', accent: '#2dd4bf', avatarSrc: makeAvatarPath('las_vegas', 8) },
  { id: 'cas-09', name: 'Rafael', gender: 'male', role: 'Turnuva müdavimi', accent: '#eab308', avatarSrc: makeAvatarPath('las_vegas', 9) },
  { id: 'cas-10', name: 'Chloe', gender: 'female', role: 'Piyasa kurdu', accent: '#fb7185', avatarSrc: makeAvatarPath('las_vegas', 10) },
  { id: 'cas-11', name: 'Dante', gender: 'male', role: 'Son el ustası', accent: '#c084fc', avatarSrc: makeAvatarPath('las_vegas', 11) },
  { id: 'cas-12', name: 'Vera', gender: 'female', role: 'Masa kraliçesi', accent: '#fde047', avatarSrc: makeAvatarPath('las_vegas', 12) },
];

export const TABLE_SCENES: Record<TableSceneKey, TableSceneConfig> = {
  student_flat: {
    key: 'student_flat',
    title: 'Öğrenci Evi',
    clothLabel: 'Ekose Masa Örtüsü',
    props: [
      { id: 'mug-1', label: 'Kupa', icon: '☕', x: 14, y: 22, rot: -12 },
      { id: 'pizza-box', label: 'Dilim', icon: '🍕', x: 86, y: 24, rot: 14 },
      { id: 'pen', label: 'Kalem', icon: '✏️', x: 16, y: 78, rot: 28 },
      { id: 'headphones', label: 'Kulaklık', icon: '🎧', x: 85, y: 76, rot: -18 },
    ],
    roster: STUDENT_ROSTER,
  },
  neighborhood_cafe: {
    key: 'neighborhood_cafe',
    title: 'Kahvehane',
    clothLabel: 'Yeşil Çuha Örtü',
    props: [
      { id: 'tea-1', label: 'İnce Belli', icon: '🫖', x: 14, y: 20, rot: -6 },
      { id: 'ashtray', label: 'Küllük', icon: '🚬', x: 86, y: 22, rot: 8 },
      { id: 'sugar', label: 'Küp Şeker', icon: '🧊', x: 15, y: 79, rot: -14 },
      { id: 'coaster', label: 'Altlık', icon: '🪙', x: 86, y: 78, rot: 10 },
    ],
    roster: CAFE_ROSTER,
  },
  las_vegas: {
    key: 'las_vegas',
    title: 'Kumarhane',
    clothLabel: 'VIP Çuha Masa',
    props: [
      { id: 'chips-high', label: 'Fiş Kulesi', icon: '🎰', x: 14, y: 22, rot: -8 },
      { id: 'dice', label: 'Zar', icon: '🎲', x: 86, y: 22, rot: 18 },
      { id: 'glass', label: 'Kokteyl', icon: '🥃', x: 15, y: 78, rot: 6 },
      { id: 'token', label: 'Jeton', icon: '💎', x: 86, y: 78, rot: -12 },
    ],
    roster: CASINO_ROSTER,
  },
};

export function resolveSceneKey(
  regionThemeKey?: string,
  equippedTheme?: string,
): TableSceneKey {
  const raw = regionThemeKey ?? equippedTheme ?? 'neighborhood_cafe';
  if (raw === 'student_flat') return 'student_flat';
  if (
    raw === 'turkish_casino' ||
    raw === 'las_vegas' ||
    raw === 'navy' ||
    raw === 'burgundy'
  ) {
    return 'las_vegas';
  }
  return 'neighborhood_cafe';
}

/** Bölge/masa bazında 12 karakterden rastgele 3 farklı bot seçer */
export function pickRoamingBots(
  sceneKey: TableSceneKey,
  seedSalt = 0,
): Record<Exclude<PlayerId, 'south'>, CharacterProfile> {
  const pool = [...TABLE_SCENES[sceneKey].roster];
  let state = (Date.now() ^ (seedSalt * 2654435761)) >>> 0;
  const nextRand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  return {
    west: pool[0],
    north: pool[1],
    east: pool[2],
  };
}
