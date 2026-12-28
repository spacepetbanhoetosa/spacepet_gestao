import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { PetAvatarConfig } from '../../shared/avatar';
import type { ArcadeHighscore } from '../../shared/types';

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function getRank(score: number): string {
  if (score >= 1300) return 'Lenda SpacePet';
  if (score >= 700) return 'Capitão Estelar';
  if (score >= 250) return 'Explorador Lunar';
  return 'Cadete Patinha';
}

interface Treat {
  x: number;
  y: number;
  kind: 'bone' | 'fish' | 'shield' | 'magnet' | 'perfume';
  phase: number;
}

interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'puddle' | 'monster' | 'foam';
  hp: number;
  phase: number;
}

interface BubbleShot {
  x: number;
  y: number;
  vx: number;
  r: number;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  speed: number;
  alpha: number;
}

interface BossState {
  active: boolean;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  phase: number;
  shotTimer: number;
}

interface HudSnapshot {
  phase: 'ready' | 'playing' | 'gameover';
  score: number;
  distance: number;
  lives: number;
  shield: boolean;
  magnetTimer: number;
  doubleTimer: number;
  dashCooldown: number;
  treats: number;
  monsters: number;
  bossDefeated: number;
  bossActive: boolean;
  bossHp: number;
  bossMaxHp: number;
  biome: string;
  questsDone: number;
  bestLocal: number;
  combo: number;
}

const LOGICAL_W = 800;
const LOGICAL_H = 450;
const GROUND_Y = 374;
const PLAYER_X = 152;
const GRAVITY = 1550;

function drawPetHero(
  ctx: CanvasRenderingContext2D,
  avatar: PetAvatarConfig,
  x: number,
  y: number,
  t: number,
  vy: number,
  shield: boolean,
  dashing: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  const tilt = dashing ? 0.2 : Math.max(-0.22, Math.min(0.24, vy * 0.00032));
  ctx.rotate(tilt);

  const darkCoat = shadeHex(avatar.coatColor, 0.72);
  const isDark =
    avatar.coatColor.toLowerCase() === '#262b38' || avatar.coatColor.toLowerCase() === '#6b442a';
  const stroke = isDark ? '#0f172a' : '#334155';

  // Cape
  if (avatar.accessory === 'hero_cape') {
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(-10, -14);
    ctx.quadraticCurveTo(-38, -8 + Math.sin(t * 14) * 5, -42, 16 + Math.cos(t * 12) * 4);
    ctx.lineTo(-10, 14);
    ctx.closePath();
    ctx.fill();
  }

  // Jetpack & thrust flame
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#0369a1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-28, -12, 14, 24, 6);
  ctx.fill();
  ctx.stroke();

  if (vy < -40 || dashing || Math.sin(t * 25) > 0.2) {
    ctx.fillStyle = dashing ? '#22d3ee' : '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-25, 12);
    ctx.lineTo(-21, dashing ? 32 : 24 + Math.random() * 6);
    ctx.lineTo(-17, 12);
    ctx.closePath();
    ctx.fill();
  }

  // Tail
  ctx.strokeStyle = darkCoat;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-18, 6);
  ctx.quadraticCurveTo(-32, -2 + Math.sin(t * 16) * 8, -30, -10 + Math.cos(t * 14) * 5);
  ctx.stroke();

  // Suit Body
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-17, -10, 36, 30, 14);
  ctx.fill();
  ctx.stroke();

  // Chest screen
  ctx.fillStyle = '#0b1b3a';
  ctx.beginPath();
  ctx.roundRect(-4, -2, 16, 9, 4);
  ctx.fill();
  ctx.fillStyle = '#22d3ee';
  ctx.beginPath();
  ctx.arc(1, 2.5, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(7, 2.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Running boots
  const stride = Math.sin(t * 18) * 7;
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.roundRect(-14 + stride, 16, 13, 8, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(2 - stride, 16, 13, 8, 4);
  ctx.fill();

  // Neck Accessory
  if (avatar.accessory === 'laco') {
    ctx.fillStyle = '#ec4899';
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(-10, -15);
    ctx.lineTo(-10, -6);
    ctx.closePath();
    ctx.moveTo(0, -11);
    ctx.lineTo(10, -15);
    ctx.lineTo(10, -6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, -11, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.accessory === 'bandana') {
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.moveTo(-12, -11);
    ctx.lineTo(14, -11);
    ctx.lineTo(2, 2);
    ctx.closePath();
    ctx.fill();
  } else if (avatar.accessory === 'gravata') {
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.moveTo(1, -10);
    ctx.lineTo(6, 4);
    ctx.lineTo(2, 8);
    ctx.lineTo(-2, 4);
    ctx.closePath();
    ctx.fill();
  }

  // Head
  const hx = 4;
  const hy = -26;
  ctx.fillStyle = avatar.coatColor;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;

  // Ears
  if (avatar.silhouette === 'dog_floppy') {
    ctx.fillStyle = darkCoat;
    ctx.beginPath();
    ctx.ellipse(hx - 18, hy + 4, 7, 15, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(hx + 18, hy + 4, 7, 15, -0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.silhouette === 'dog_pointy' || avatar.silhouette === 'cat') {
    ctx.fillStyle = avatar.coatColor;
    ctx.beginPath();
    ctx.moveTo(hx - 15, hy - 8);
    ctx.lineTo(hx - 20, hy - 30);
    ctx.lineTo(hx - 3, hy - 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx + 15, hy - 8);
    ctx.lineTo(hx + 20, hy - 30);
    ctx.lineTo(hx + 3, hy - 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (avatar.silhouette === 'dog_pug') {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(hx - 16, hy - 8, 7, 0, Math.PI * 2);
    ctx.arc(hx + 16, hy - 8, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = avatar.coatColor;
  ctx.beginPath();
  ctx.ellipse(hx, hy, avatar.silhouette === 'dog_pug' ? 21 : 19, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (avatar.pattern === 'patch_eye') {
    ctx.fillStyle = isDark ? '#e2e8f0' : darkCoat;
    ctx.beginPath();
    ctx.ellipse(hx + 8, hy - 3, 7, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.pattern === 'stripes') {
    ctx.fillStyle = isDark ? '#e2e8f0' : darkCoat;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(hx - 6, hy - 15, 3, 8);
    ctx.fillRect(hx, hy - 16, 3, 9);
    ctx.fillRect(hx + 6, hy - 15, 3, 8);
    ctx.globalAlpha = 1;
  }

  // Snout
  ctx.fillStyle = avatar.silhouette === 'dog_pug' ? '#334155' : '#fff7ed';
  ctx.beginPath();
  ctx.ellipse(hx + 5, hy + 5, 9, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes & nose
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(hx - 3, hy - 3, 3.2, 0, Math.PI * 2);
  ctx.arc(hx + 10, hy - 3, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(hx - 2, hy - 4.2, 1.2, 0, Math.PI * 2);
  ctx.arc(hx + 11, hy - 4.2, 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = avatar.silhouette === 'cat' ? '#f472b6' : '#0f172a';
  ctx.beginPath();
  ctx.arc(hx + 8, hy + 3, 3, 0, Math.PI * 2);
  ctx.fill();

  // Helmet / Headgear
  if (avatar.helmet === 'crystal_bubble') {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.2)';
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(hx, hy, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hx, hy, 20, Math.PI * 1.15, Math.PI * 1.48);
    ctx.stroke();
  } else if (avatar.helmet === 'neon_visor') {
    ctx.fillStyle = 'rgba(34, 211, 238, 0.42)';
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(hx - 14, hy - 9, 32, 12, 6);
    ctx.fill();
    ctx.stroke();
  } else if (avatar.helmet === 'star_crown') {
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hx - 12, hy - 14);
    ctx.lineTo(hx - 10, hy - 28);
    ctx.lineTo(hx - 4, hy - 18);
    ctx.lineTo(hx + 1, hy - 31);
    ctx.lineTo(hx + 6, hy - 18);
    ctx.lineTo(hx + 12, hy - 28);
    ctx.lineTo(hx + 13, hy - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Argan Shield Aura
  if (shield) {
    ctx.strokeStyle = '#34d399';
    ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -10, 44 + Math.sin(t * 9) * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (dashing) {
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(4, -8, 38, -Math.PI * 0.4, Math.PI * 0.4);
    ctx.stroke();
  }

  ctx.restore();
}

export function SpacePetArcadeGame({
  avatar,
  petName,
  petBreed,
  trackingToken,
  onOpenAvatarBuilder,
}: {
  avatar: PetAvatarConfig;
  petName: string;
  petBreed?: string;
  trackingToken?: string;
  onOpenAvatarBuilder?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;

  const [leaderboard, setLeaderboard] = useState<ArcadeHighscore[]>([]);
  const [savingScore, setSavingScore] = useState(false);
  const [scoreSaved, setScoreSaved] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>(() => {
    let bestLocal = 0;
    try {
      bestLocal = Number(localStorage.getItem('spacepet_arcade_best') || 0) || 0;
    } catch {
      bestLocal = 0;
    }
    return {
      phase: 'ready',
      score: 0,
      distance: 0,
      lives: 3,
      shield: avatar.power === 'shield_argan',
      magnetTimer: 0,
      doubleTimer: 0,
      dashCooldown: 0,
      treats: 0,
      monsters: 0,
      bossDefeated: 0,
      bossActive: false,
      bossHp: 6,
      bossMaxHp: 6,
      biome: 'Estação Espuma Lunar',
      questsDone: 0,
      bestLocal,
      combo: 0,
    };
  });

  const playSfx = useCallback((kind: 'jump' | 'bubble' | 'treat' | 'hit' | 'pop' | 'boss') => {
    if (mutedRef.current) return;
    try {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtor();
      const ac = audioCtxRef.current;
      if (ac.state === 'suspended') void ac.resume();
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.connect(gain);
      gain.connect(ac.destination);
      const now = ac.currentTime;
      if (kind === 'jump') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.16);
      } else if (kind === 'bubble') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(860, now + 0.08);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.09);
      } else if (kind === 'treat') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.setValueAtTime(880, now + 0.055);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.16);
      } else if (kind === 'pop') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (kind === 'boss') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.3);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.34);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(75, now + 0.2);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.22);
      }
    } catch {
      // Ignore Web Audio blocks gracefully
    }
  }, []);

  const loadLeaderboard = useCallback(async () => {
    try {
      const res = await fetch('/api/public/arcade/leaderboard');
      if (res.ok) {
        const payload = await res.json();
        setLeaderboard(Array.isArray(payload.leaderboard) ? payload.leaderboard : []);
      }
    } catch {
      // Ignore network errors cleanly
    }
  }, []);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const engineRef = useRef<{
    phase: 'ready' | 'playing' | 'gameover';
    t: number;
    playerY: number;
    playerVy: number;
    jumpsLeft: number;
    speed: number;
    distance: number;
    score: number;
    lives: number;
    shield: boolean;
    invuln: number;
    magnetTimer: number;
    doubleTimer: number;
    dashTimer: number;
    dashCooldown: number;
    shotCooldown: number;
    treatsCollected: number;
    monstersCleared: number;
    bossDefeated: number;
    nextBossAt: number;
    combo: number;
    spawnTreatTimer: number;
    spawnObsTimer: number;
    hudTick: number;
    treats: Treat[];
    obstacles: Obstacle[];
    bubbles: BubbleShot[];
    particles: Particle[];
    stars: Star[];
    boss: BossState;
  }>({
    phase: 'ready',
    t: 0,
    playerY: GROUND_Y - 24,
    playerVy: 0,
    jumpsLeft: 2,
    speed: 280,
    distance: 0,
    score: 0,
    lives: 3,
    shield: avatar.power === 'shield_argan',
    invuln: 0,
    magnetTimer: 0,
    doubleTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    shotCooldown: 0,
    treatsCollected: 0,
    monstersCleared: 0,
    bossDefeated: 0,
    nextBossAt: 600,
    combo: 0,
    spawnTreatTimer: 0.6,
    spawnObsTimer: 1.5,
    hudTick: 0,
    treats: [],
    obstacles: [],
    bubbles: [],
    particles: [],
    stars: Array.from({ length: 48 }, () => ({
      x: Math.random() * LOGICAL_W,
      y: Math.random() * (GROUND_Y - 20),
      r: 0.8 + Math.random() * 2.1,
      speed: 24 + Math.random() * 75,
      alpha: 0.35 + Math.random() * 0.65,
    })),
    boss: { active: false, x: 690, y: 170, hp: 6, maxHp: 6, phase: 0, shotTimer: 1.8 },
  });

  const avatarRef = useRef(avatar);
  avatarRef.current = avatar;

  const spawnBurst = (x: number, y: number, color: string, count = 10) => {
    const st = engineRef.current;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 70 + Math.random() * 190;
      st.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        r: 2.5 + Math.random() * 4.2,
        color,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
      });
    }
  };

  const resetAndStart = useCallback(() => {
    const st = engineRef.current;
    st.phase = 'playing';
    st.t = 0;
    st.playerY = GROUND_Y - 24;
    st.playerVy = 0;
    st.jumpsLeft = 2;
    st.speed = 290;
    st.distance = 0;
    st.score = 0;
    st.lives = 3;
    st.shield = avatarRef.current.power === 'shield_argan';
    st.invuln = 0;
    st.magnetTimer = 0;
    st.doubleTimer = 0;
    st.dashTimer = 0;
    st.dashCooldown = 0;
    st.shotCooldown = 0;
    st.treatsCollected = 0;
    st.monstersCleared = 0;
    st.bossDefeated = 0;
    st.nextBossAt = 600;
    st.combo = 0;
    st.spawnTreatTimer = 0.45;
    st.spawnObsTimer = 1.25;
    st.treats = [];
    st.obstacles = [];
    st.bubbles = [];
    st.particles = [];
    st.boss = { active: false, x: 690, y: 185, hp: 6, maxHp: 6, phase: 0, shotTimer: 1.9 };
    setScoreSaved(false);
    setHud((prev) => ({
      ...prev,
      phase: 'playing',
      score: 0,
      distance: 0,
      lives: 3,
      shield: st.shield,
      magnetTimer: 0,
      doubleTimer: 0,
      dashCooldown: 0,
      treats: 0,
      monsters: 0,
      bossDefeated: 0,
      bossActive: false,
      combo: 0,
      questsDone: 0,
      biome: 'Estação Espuma Lunar',
    }));
  }, []);

  const triggerJump = useCallback(() => {
    const st = engineRef.current;
    if (st.phase === 'ready' || st.phase === 'gameover') {
      resetAndStart();
      return;
    }
    if (st.jumpsLeft > 0) {
      st.playerVy = st.jumpsLeft === 2 ? -610 : -560;
      st.jumpsLeft -= 1;
      spawnBurst(PLAYER_X - 18, st.playerY + 12, '#38bdf8', 7);
      playSfx('jump');
    }
  }, [playSfx, resetAndStart]);

  const triggerAction = useCallback(() => {
    const st = engineRef.current;
    if (st.phase !== 'playing') {
      resetAndStart();
      return;
    }
    const isBlaster = avatarRef.current.power === 'bubble_blaster';
    if (st.shotCooldown <= 0) {
      st.bubbles.push({
        x: PLAYER_X + 26,
        y: st.playerY - 12,
        vx: isBlaster ? 680 : 540,
        r: isBlaster ? 13 : 10,
        life: 1.4,
      });
      st.shotCooldown = isBlaster ? 0.16 : 0.28;
      playSfx('bubble');
    }
    if (st.dashCooldown <= 0) {
      st.dashTimer = 0.24;
      st.dashCooldown = avatarRef.current.power === 'comet_dash' ? 1.1 : 2.1;
      spawnBurst(PLAYER_X - 14, st.playerY, '#22d3ee', 8);
    }
  }, [playSfx, resetAndStart]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '')) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        triggerJump();
      } else if (e.code === 'KeyX' || e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        triggerAction();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerJump, triggerAction]);

  // Main 60 FPS game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(LOGICAL_W * dpr);
      canvas.height = Math.round(LOGICAL_H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const st = engineRef.current;
      st.t += dt;

      // Determine biome palette
      const dist = st.distance;
      let skyTop = '#07142b';
      let skyMid = '#102a59';
      let groundCol = '#1e3a6b';
      let groundAccent = '#38bdf8';
      let biomeName = 'Estação Espuma Lunar';
      if (dist >= 550) {
        skyTop = '#1f1235';
        skyMid = '#582e68';
        groundCol = '#3b204d';
        groundAccent = '#fbbf24';
        biomeName = 'Via Láctea Dourada';
      } else if (dist >= 250) {
        skyTop = '#082032';
        skyMid = '#154c79';
        groundCol = '#163a5f';
        groundAccent = '#a78bfa';
        biomeName = 'Cinturão de Bolhas';
      }

      // Update world when playing
      if (st.phase === 'playing') {
        const speedMult = st.dashTimer > 0 ? 1.55 : 1;
        st.speed = Math.min(540, 290 + dist * 0.24);
        const effSpeed = st.speed * speedMult;
        st.distance += (effSpeed * dt) / 18;
        st.score += Math.round(dt * 8 * (st.doubleTimer > 0 ? 2 : 1));

        st.invuln = Math.max(0, st.invuln - dt);
        st.magnetTimer = Math.max(0, st.magnetTimer - dt);
        st.doubleTimer = Math.max(0, st.doubleTimer - dt);
        st.dashTimer = Math.max(0, st.dashTimer - dt);
        st.dashCooldown = Math.max(0, st.dashCooldown - dt);
        st.shotCooldown = Math.max(0, st.shotCooldown - dt);

        // Physics
        st.playerVy += GRAVITY * dt;
        st.playerY += st.playerVy * dt;
        if (st.playerY >= GROUND_Y - 24) {
          st.playerY = GROUND_Y - 24;
          st.playerVy = 0;
          st.jumpsLeft = 2;
        }
        if (st.playerY < 56) {
          st.playerY = 56;
          st.playerVy = Math.max(0, st.playerVy);
        }

        // Boss spawn check
        if (!st.boss.active && st.distance >= st.nextBossAt) {
          st.boss = {
            active: true,
            x: 685,
            y: 185,
            hp: 6,
            maxHp: 6,
            phase: 0,
            shotTimer: 1.5,
          };
          spawnBurst(685, 185, '#a855f7', 16);
        }

        // Spawn treats & power-ups
        st.spawnTreatTimer -= dt;
        if (st.spawnTreatTimer <= 0) {
          st.spawnTreatTimer = 0.62 + Math.random() * 0.72;
          const roll = Math.random();
          const kind: Treat['kind'] =
            roll < 0.06
              ? 'shield'
              : roll < 0.12
                ? 'magnet'
                : roll < 0.18
                  ? 'perfume'
                  : roll < 0.56
                    ? 'bone'
                    : 'fish';
          const y = 145 + Math.random() * 200;
          st.treats.push({ x: LOGICAL_W + 30, y, kind, phase: Math.random() * Math.PI * 2 });
        }

        // Spawn obstacles
        st.spawnObsTimer -= dt;
        if (st.spawnObsTimer <= 0 && !st.boss.active) {
          st.spawnObsTimer = Math.max(0.75, 1.55 - dist * 0.0008) + Math.random() * 0.5;
          const r = Math.random();
          if (r < 0.42) {
            st.obstacles.push({
              x: LOGICAL_W + 40,
              y: GROUND_Y - 14,
              w: 62,
              h: 22,
              kind: 'puddle',
              hp: 99,
              phase: 0,
            });
          } else if (r < 0.78) {
            st.obstacles.push({
              x: LOGICAL_W + 40,
              y: 195 + Math.random() * 140,
              w: 44,
              h: 44,
              kind: 'monster',
              hp: 1,
              phase: Math.random() * Math.PI * 2,
            });
          } else {
            st.obstacles.push({
              x: LOGICAL_W + 40,
              y: GROUND_Y - 56,
              w: 38,
              h: 56,
              kind: 'foam',
              hp: 1,
              phase: 0,
            });
          }
        }

        // Boss AI
        if (st.boss.active) {
          st.boss.phase += dt * 2.2;
          st.boss.y = 190 + Math.sin(st.boss.phase) * 95;
          st.boss.shotTimer -= dt;
          if (st.boss.shotTimer <= 0) {
            st.boss.shotTimer = 1.6;
            st.obstacles.push({
              x: st.boss.x - 42,
              y: st.boss.y,
              w: 38,
              h: 38,
              kind: 'monster',
              hp: 1,
              phase: Math.random() * 3,
            });
          }
        }

        // Move bubbles & collide
        for (let i = st.bubbles.length - 1; i >= 0; i--) {
          const b = st.bubbles[i];
          b.x += b.vx * dt;
          b.life -= dt;
          if (b.life <= 0 || b.x > LOGICAL_W + 40) {
            st.bubbles.splice(i, 1);
            continue;
          }

          let hit = false;
          if (st.boss.active) {
            const dx = b.x - st.boss.x;
            const dy = b.y - st.boss.y;
            if (Math.hypot(dx, dy) < 58) {
              st.boss.hp -= 1;
              hit = true;
              spawnBurst(b.x, b.y, '#67e8f9', 10);
              playSfx('pop');
              if (st.boss.hp <= 0) {
                st.boss.active = false;
                st.bossDefeated += 1;
                st.nextBossAt = st.distance + 520;
                st.score += 350 * (st.doubleTimer > 0 ? 2 : 1);
                spawnBurst(st.boss.x, st.boss.y, '#fbbf24', 28);
                playSfx('boss');
              }
            }
          }

          if (!hit) {
            for (let j = st.obstacles.length - 1; j >= 0; j--) {
              const ob = st.obstacles[j];
              if (ob.kind === 'puddle') continue;
              if (
                b.x + b.r > ob.x - ob.w / 2 &&
                b.x - b.r < ob.x + ob.w / 2 &&
                b.y + b.r > ob.y - ob.h / 2 &&
                b.y - b.r < ob.y + ob.h / 2
              ) {
                st.obstacles.splice(j, 1);
                st.monstersCleared += 1;
                st.combo += 1;
                st.score += (35 + Math.min(25, st.combo * 5)) * (st.doubleTimer > 0 ? 2 : 1);
                spawnBurst(ob.x, ob.y, '#38bdf8', 14);
                playSfx('pop');
                hit = true;
                break;
              }
            }
          }

          if (hit) st.bubbles.splice(i, 1);
        }

        // Move treats & collect
        const magnetRange = avatarRef.current.power === 'comet_dash' ? 175 : st.magnetTimer > 0 ? 220 : 0;
        for (let i = st.treats.length - 1; i >= 0; i--) {
          const tr = st.treats[i];
          tr.x -= effSpeed * dt;
          tr.phase += dt * 4;
          if (magnetRange > 0) {
            const dx = PLAYER_X - tr.x;
            const dy = st.playerY - 10 - tr.y;
            const d = Math.hypot(dx, dy);
            if (d < magnetRange && d > 1) {
              tr.x += (dx / d) * 380 * dt;
              tr.y += (dy / d) * 380 * dt;
            }
          }
          if (tr.x < -30) {
            st.treats.splice(i, 1);
            continue;
          }
          if (Math.hypot(tr.x - PLAYER_X, tr.y - (st.playerY - 8)) < 36) {
            if (tr.kind === 'shield') {
              st.shield = true;
              spawnBurst(tr.x, tr.y, '#34d399', 12);
            } else if (tr.kind === 'magnet') {
              st.magnetTimer = 8;
              spawnBurst(tr.x, tr.y, '#a78bfa', 12);
            } else if (tr.kind === 'perfume') {
              st.doubleTimer = 8;
              spawnBurst(tr.x, tr.y, '#fbbf24', 12);
            } else {
              st.treatsCollected += 1;
              st.score += 15 * (st.doubleTimer > 0 ? 2 : 1);
              spawnBurst(tr.x, tr.y, '#fde047', 6);
            }
            playSfx('treat');
            st.treats.splice(i, 1);
          }
        }

        // Move obstacles & player collisions
        for (let i = st.obstacles.length - 1; i >= 0; i--) {
          const ob = st.obstacles[i];
          ob.x -= effSpeed * (ob.kind === 'monster' ? 1.12 : 1) * dt;
          if (ob.kind === 'monster') {
            ob.phase += dt * 5;
            ob.y += Math.sin(ob.phase) * 35 * dt;
          }
          if (ob.x < -60) {
            st.obstacles.splice(i, 1);
            continue;
          }
          const dx = Math.abs(PLAYER_X - ob.x);
          const dy = Math.abs(st.playerY - ob.y);
          if (dx < ob.w * 0.42 + 16 && dy < ob.h * 0.42 + 18) {
            if (st.dashTimer > 0 && ob.kind !== 'puddle') {
              st.obstacles.splice(i, 1);
              st.monstersCleared += 1;
              st.score += 40 * (st.doubleTimer > 0 ? 2 : 1);
              spawnBurst(ob.x, ob.y, '#22d3ee', 14);
              playSfx('pop');
            } else if (st.invuln <= 0) {
              if (st.shield) {
                st.shield = false;
                st.invuln = 1.1;
                st.obstacles.splice(i, 1);
                spawnBurst(PLAYER_X, st.playerY - 10, '#34d399', 16);
                playSfx('pop');
              } else {
                st.lives -= 1;
                st.combo = 0;
                st.invuln = 1.3;
                st.obstacles.splice(i, 1);
                spawnBurst(PLAYER_X, st.playerY - 10, '#fb7185', 16);
                playSfx('hit');
                if (st.lives <= 0) {
                  st.phase = 'gameover';
                  try {
                    const prev = Number(localStorage.getItem('spacepet_arcade_best') || 0) || 0;
                    if (st.score > prev) localStorage.setItem('spacepet_arcade_best', String(st.score));
                  } catch {
                    // Ignore storage error
                  }
                }
              }
            }
          }
        }
      }

      // Particles
      for (let i = st.particles.length - 1; i >= 0; i--) {
        const p = st.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) st.particles.splice(i, 1);
      }

      // Draw Sky
      const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      grad.addColorStop(0, skyTop);
      grad.addColorStop(0.75, skyMid);
      grad.addColorStop(1, groundCol);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Decorative planet & stars
      ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
      ctx.beginPath();
      ctx.arc(650, 96, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(650, 96, 78, 14, -0.22, 0, Math.PI * 2);
      ctx.stroke();

      for (const s of st.stars) {
        if (st.phase === 'playing') {
          s.x -= s.speed * dt;
          if (s.x < -5) s.x = LOGICAL_W + 5;
        }
        ctx.fillStyle = `rgba(255,255,255,${s.alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground Horizon
      ctx.fillStyle = groundCol;
      ctx.fillRect(0, GROUND_Y, LOGICAL_W, LOGICAL_H - GROUND_Y);
      ctx.strokeStyle = groundAccent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.lineTo(LOGICAL_W, GROUND_Y);
      ctx.stroke();

      // Scrolling lunar tiles on floor
      const stripeShift = st.phase === 'playing' ? (st.t * st.speed * 0.8) % 64 : 0;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let gx = -stripeShift; gx < LOGICAL_W + 64; gx += 64) {
        ctx.beginPath();
        ctx.ellipse(gx, GROUND_Y + 34, 22, 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Treats
      for (const tr of st.treats) {
        const bob = Math.sin(tr.phase) * 4;
        ctx.save();
        ctx.translate(tr.x, tr.y + bob);
        if (tr.kind === 'bone') {
          ctx.fillStyle = '#fef3c7';
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(-10, -4, 20, 8, 3);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(-10, -4, 4, 0, Math.PI * 2);
          ctx.arc(-10, 4, 4, 0, Math.PI * 2);
          ctx.arc(10, -4, 4, 0, Math.PI * 2);
          ctx.arc(10, 4, 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (tr.kind === 'fish') {
          ctx.fillStyle = '#67e8f9';
          ctx.beginPath();
          ctx.ellipse(0, 0, 11, 6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(9, 0);
          ctx.lineTo(16, -6);
          ctx.lineTo(16, 6);
          ctx.closePath();
          ctx.fill();
        } else if (tr.kind === 'shield') {
          ctx.fillStyle = '#34d399';
          ctx.beginPath();
          ctx.arc(0, 0, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 13px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🛡', 0, 1);
        } else if (tr.kind === 'magnet') {
          ctx.fillStyle = '#a78bfa';
          ctx.beginPath();
          ctx.arc(0, 0, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 13px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🧲', 0, 1);
        } else {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(0, 0, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0b1b3a';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('2x', 0, 1);
        }
        ctx.restore();
      }

      // Draw Obstacles
      for (const ob of st.obstacles) {
        ctx.save();
        ctx.translate(ob.x, ob.y);
        if (ob.kind === 'puddle') {
          ctx.fillStyle = '#78350f';
          ctx.beginPath();
          ctx.ellipse(0, 4, ob.w / 2, ob.h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#92400e';
          ctx.beginPath();
          ctx.ellipse(-6, 1, ob.w / 3, ob.h / 4, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (ob.kind === 'monster') {
          ctx.fillStyle = '#6b21a8';
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(-6, -4, 3.8, 0, Math.PI * 2);
          ctx.arc(6, -4, 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(-6, -4, 1.8, 0, Math.PI * 2);
          ctx.arc(6, -4, 1.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#94a3b8';
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(-ob.w / 2, -ob.h / 2, ob.w, ob.h, 12);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw Boss (Grande Nuvem de Lama Cósmica)
      if (st.boss.active) {
        ctx.save();
        ctx.translate(st.boss.x, st.boss.y);
        ctx.fillStyle = '#581c87';
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, 48, 0, Math.PI * 2);
        ctx.arc(-34, 12, 28, 0, Math.PI * 2);
        ctx.arc(34, 10, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(-14, -8, 8, 0, Math.PI * 2);
        ctx.arc(14, -8, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-14, -8, 4, 0, Math.PI * 2);
        ctx.arc(14, -8, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw Ozone Bubbles
      for (const b of st.bubbles) {
        ctx.fillStyle = 'rgba(103, 232, 249, 0.55)';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Draw Player Hero
      if (!(st.invuln > 0 && Math.floor(st.t * 16) % 2 === 0)) {
        drawPetHero(
          ctx,
          avatarRef.current,
          PLAYER_X,
          st.phase === 'ready' ? GROUND_Y - 56 + Math.sin(st.t * 3.5) * 10 : st.playerY,
          st.t,
          st.playerVy,
          st.shield,
          st.dashTimer > 0
        );
      }

      // Draw Particles
      for (const p of st.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Throttle React HUD updates (~10 Hz)
      st.hudTick += dt;
      if (st.hudTick > 0.1 || st.phase === 'gameover') {
        st.hudTick = 0;
        const questsDone =
          (st.treatsCollected >= 15 ? 1 : 0) +
          (st.monstersCleared >= 4 ? 1 : 0) +
          (st.distance >= 300 ? 1 : 0) +
          (st.bossDefeated >= 1 ? 1 : 0);
        let bestLocal = 0;
        try {
          bestLocal = Math.max(st.score, Number(localStorage.getItem('spacepet_arcade_best') || 0) || 0);
        } catch {
          bestLocal = st.score;
        }
        setHud({
          phase: st.phase,
          score: st.score,
          distance: Math.floor(st.distance),
          lives: st.lives,
          shield: st.shield,
          magnetTimer: st.magnetTimer,
          doubleTimer: st.doubleTimer,
          dashCooldown: st.dashCooldown,
          treats: st.treatsCollected,
          monsters: st.monstersCleared,
          bossDefeated: st.bossDefeated,
          bossActive: st.boss.active,
          bossHp: st.boss.hp,
          bossMaxHp: st.boss.maxHp,
          biome: biomeName,
          questsDone,
          bestLocal,
          combo: st.combo,
        });
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [playSfx]);

  const handleSaveScore = async () => {
    setSavingScore(true);
    try {
      const res = await fetch('/api/public/arcade/highscore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackingToken,
          petName: petName || 'Astronauta',
          petBreed: petBreed || 'SpacePet',
          avatarConfig: avatar,
          score: hud.score,
          distanceM: hud.distance,
        }),
      });
      if (res.ok) {
        setScoreSaved(true);
        await loadLeaderboard();
      }
    } finally {
      setSavingScore(false);
    }
  };

  const quests = [
    { label: 'Coletar 15 petiscos', cur: Math.min(15, hud.treats), max: 15 },
    { label: 'Purificar 4 lamas', cur: Math.min(4, hud.monsters), max: 4 },
    { label: 'Alcance 300m de órbita', cur: Math.min(300, hud.distance), max: 300 },
    { label: 'Derrotar a Nuvem Chefe', cur: Math.min(1, hud.bossDefeated), max: 1 },
  ];

  return (
    <div className="arcade-shell">
      <div className="arcade-canvas-wrap">
        <canvas
          ref={canvasRef}
          className="arcade-canvas"
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / rect.width;
            if (relX < 0.5) triggerJump();
            else triggerAction();
          }}
        />

        <div className="arcade-hud">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="arcade-hud__pill">⭐ {hud.score} pts</span>
            <span className="arcade-hud__pill">🚀 {hud.distance} m</span>
            <span className="arcade-hud__pill">
              {'❤️'.repeat(Math.max(0, hud.lives))}
              {hud.shield ? ' 🛡' : ''}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="arcade-hud__pill">{hud.biome}</span>
            {hud.doubleTimer > 0 ? <span className="arcade-hud__pill">2x {Math.ceil(hud.doubleTimer)}s</span> : null}
            {hud.magnetTimer > 0 ? <span className="arcade-hud__pill">🧲 {Math.ceil(hud.magnetTimer)}s</span> : null}
          </div>
        </div>

        {hud.bossActive && hud.phase === 'playing' ? (
          <div
            style={{
              position: 'absolute',
              bottom: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              width: 'min(320px, 85%)',
              background: 'rgba(6,16,38,0.82)',
              borderRadius: 999,
              padding: '5px 10px',
              border: '1px solid #e879f9',
              color: '#f5d0fe',
              fontSize: '0.75rem',
              fontWeight: 800,
              textAlign: 'center',
            }}
          >
            CHEFE: Grande Nuvem de Lama ({hud.bossHp}/{hud.bossMaxHp})
          </div>
        ) : null}

        {hud.phase === 'ready' ? (
          <div className="arcade-overlay">
            <span className="badge badge--cyan" style={{ background: 'rgba(34,211,238,0.2)', color: '#67e8f9' }}>
              <Sparkles size={13} /> SpacePet Odyssey
            </span>
            <h2 style={{ fontSize: 'clamp(1.3rem, 3vw, 1.85rem)', color: '#fff' }}>
              Aventura Estelar de {petName || 'Seu Pet'}!
            </h2>
            <p style={{ fontSize: '0.88rem', color: '#bae6fd', maxWidth: 420 }}>
              Pule com jetpack duplo, dispare bolhas de ozônio contra os monstrinhos de lama e
              complete as 4 missões enquanto espera o banho ficar prontinho.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button type="button" id="btn-start-arcade" className="btn btn--primary" onClick={resetAndStart}>
                <Play size={18} /> Decolar Agora!
              </button>
              {onOpenAvatarBuilder ? (
                <button
                  type="button"
                  className="btn btn--secondary"
                  style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.24)' }}
                  onClick={onOpenAvatarBuilder}
                >
                  Editar Avatar
                </button>
              ) : null}
            </div>
            <span style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>
              Teclado: Espaço/↑ = Pular · X/→ = Bolha &amp; Dash · Celular: use os botões abaixo
            </span>
          </div>
        ) : null}

        {hud.phase === 'gameover' ? (
          <div className="arcade-overlay">
            <span className="badge badge--amber">
              <Trophy size={13} /> Patente: {getRank(hud.score)}
            </span>
            <h2 style={{ fontSize: '1.55rem', color: '#fff' }}>
              {hud.score} pontos · {hud.distance} m
            </h2>
            <p style={{ fontSize: '0.86rem', color: '#bae6fd' }}>
              Recorde neste aparelho: <strong>{hud.bestLocal} pts</strong> · {hud.questsDone}/4 missões completas
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button type="button" className="btn btn--primary" onClick={resetAndStart}>
                <RotateCcw size={16} /> Jogar Novamente
              </button>
              {!scoreSaved && hud.score >= 20 ? (
                <button
                  type="button"
                  className="btn btn--whatsapp"
                  disabled={savingScore}
                  onClick={() => void handleSaveScore()}
                >
                  <Trophy size={16} />
                  {savingScore ? 'Publicando...' : 'Salvar no Ranking SpacePet'}
                </button>
              ) : scoreSaved ? (
                <span className="badge badge--mint">Salvo no Ranking!</span>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* Touch Action Controls + Mute */}
      <div className="arcade-touch-controls">
        <button
          type="button"
          className="arcade-touch-btn arcade-touch-btn--jump"
          onPointerDown={(e) => {
            e.preventDefault();
            triggerJump();
          }}
        >
          PULAR 🚀 (Duplo)
        </button>
        <button
          type="button"
          className="arcade-touch-btn arcade-touch-btn--action"
          onPointerDown={(e) => {
            e.preventDefault();
            triggerAction();
          }}
        >
          <Zap size={18} />
          BOLHA / DASH 🫧
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span>
            <Shield size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />
            Patente atual: <strong>{getRank(hud.score)}</strong>
          </span>
          <span>Combo: <strong>x{Math.max(1, hud.combo)}</strong></span>
        </div>
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={() => setMuted((m) => !m)}
        >
          {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          {muted ? 'Som desligado' : 'Som ligado'}
        </button>
      </div>

      {/* Quests Progress */}
      <section className="surface-card">
        <h3 style={{ fontSize: '1.02rem', marginBottom: 10 }}>Missões da Corrida ({hud.questsDone}/4)</h3>
        <div className="quest-list">
          {quests.map((q) => {
            const done = q.cur >= q.max;
            const pct = Math.round((q.cur / q.max) * 100);
            return (
              <div key={q.label} className={`quest-card ${done ? 'quest-card--done' : ''}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.83rem', fontWeight: 700 }}>
                  <span>{q.label}</span>
                  <span>{q.cur}/{q.max}</span>
                </div>
                <div className="quest-bar">
                  <div className="quest-bar__fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Public Leaderboard */}
      <section className="surface-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h3 style={{ fontSize: '1.02rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Trophy size={18} color="var(--brand-amber)" /> Ranking Galáctico SpacePet
          </h3>
          <span className="badge badge--neutral">Top {leaderboard.length}</span>
        </div>
        {leaderboard.length === 0 ? (
          <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
            Seja o primeiro a registrar o recorde do seu pet na galáxia SpacePet!
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {leaderboard.slice(0, 10).map((row, idx) => (
              <div key={row.id} className={`leaderboard-row ${idx < 3 ? 'leaderboard-row--top' : ''}`}>
                <strong style={{ textAlign: 'center' }}>
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`}
                </strong>
                <div style={{ minWidth: 0 }}>
                  <strong>{row.petName}</strong>{' '}
                  <span style={{ color: 'var(--ink-muted)', fontSize: '0.8rem' }}>
                    ({row.petBreed}) · {row.distanceM} m
                  </span>
                </div>
                <strong className="tabular" style={{ color: 'var(--brand-primary)' }}>
                  {row.score} pts
                </strong>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
