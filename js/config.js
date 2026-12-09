// 全局配置：武器 / 玩家 / 网络

export const PLAYER = {
  height: 1.75,
  eyeHeight: 1.62,
  crouchEyeHeight: 1.05,
  radius: 0.32,
  speed: 5.4,
  walkSpeed: 2.7,
  crouchSpeed: 1.9,
  accel: 60,
  friction: 10,
  jump: 7.6,
  gravity: 22,
  maxHealth: 100,
  respawnTime: 3.0
};

export const WEAPONS = [
  {
    key: 'rifle', slot: 1, name: 'AK-74', short: 'AK',
    damage: 30, headMult: 3.6, rpm: 600, auto: true, pellets: 1,
    mag: 30, reserve: 120, reload: 2.1,
    spread: 0.009, moveSpread: 0.05, recoil: 0.7, kick: 3.2,
    range: 120, falloffStart: 25, falloffEnd: 80, falloffMin: 0.7,
    zoom: 0, sound: { freq: 220, noise: 0.5, dur: 0.12 }
  },
  {
    key: 'smg', slot: 2, name: 'MP5', short: 'MP5',
    damage: 20, headMult: 2.8, rpm: 850, auto: true, pellets: 1,
    mag: 30, reserve: 150, reload: 1.7,
    spread: 0.013, moveSpread: 0.035, recoil: 0.4, kick: 2.0,
    range: 80, falloffStart: 15, falloffEnd: 55, falloffMin: 0.55,
    zoom: 0, sound: { freq: 320, noise: 0.42, dur: 0.085 }
  },
  {
    key: 'shotgun', slot: 3, name: 'SPAS-12', short: 'SPAS',
    damage: 12, headMult: 2.0, rpm: 75, auto: false, pellets: 8,
    mag: 8, reserve: 40, reload: 2.8,
    spread: 0.055, moveSpread: 0.02, recoil: 2.2, kick: 9,
    range: 45, falloffStart: 6, falloffEnd: 26, falloffMin: 0.25,
    zoom: 0, sound: { freq: 120, noise: 0.85, dur: 0.22 }
  },
  {
    key: 'sniper', slot: 4, name: 'AWP', short: 'AWP',
    damage: 115, headMult: 2.0, rpm: 45, auto: false, pellets: 1,
    mag: 5, reserve: 30, reload: 3.1,
    spread: 0.0015, moveSpread: 0.09, recoil: 3.4, kick: 14,
    range: 200, falloffStart: 999, falloffEnd: 999, falloffMin: 1,
    zoom: 26, sound: { freq: 95, noise: 0.95, dur: 0.28 }
  },
  {
    key: 'pistol', slot: 5, name: 'GLOCK', short: 'GLK',
    damage: 24, headMult: 3.0, rpm: 420, auto: false, pellets: 1,
    mag: 15, reserve: 90, reload: 1.5,
    spread: 0.008, moveSpread: 0.04, recoil: 0.6, kick: 2.6,
    range: 70, falloffStart: 18, falloffEnd: 55, falloffMin: 0.6,
    zoom: 0, sound: { freq: 280, noise: 0.4, dur: 0.1 }
  },
  {
    key: 'knife', slot: 6, name: 'KNIFE', short: 'KNF', melee: true,
    damage: 60, headMult: 1.5, rpm: 110, auto: false, pellets: 1,
    mag: 0, reserve: 0, reload: 0,
    spread: 0, moveSpread: 0, recoil: 0.3, kick: 2,
    range: 2.4, falloffStart: 99, falloffEnd: 99, falloffMin: 1,
    zoom: 0, sound: { freq: 600, noise: 0.1, dur: 0.06 }
  }
];

export const WEAPON_BY_KEY = Object.fromEntries(WEAPONS.map((w) => [w.key, w]));

export const BOT_PROFILES = {
  easy: { reaction: 0.72, hitRate: 0.24, turn: 3.0, damageMult: 0.5, burst: 3, rest: 0.75, speedMult: 0.85 },
  normal: { reaction: 0.42, hitRate: 0.35, turn: 6.0, damageMult: 0.65, burst: 5, rest: 0.5, speedMult: 1.0 },
  hard: { reaction: 0.22, hitRate: 0.5, turn: 9.5, damageMult: 0.95, burst: 7, rest: 0.35, speedMult: 1.1 }
};

export const BOT_NAMES = ['VIPER', 'GHOST', 'ROCCO', 'NOVA', 'BLAZE', 'TANK', 'SNAKE', 'FOX', 'RAVEN'];

export const SENS_BASE = 0.0022;
export const MAX_PLAYERS = 10;
