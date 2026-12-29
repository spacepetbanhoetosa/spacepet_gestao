import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { AVATAR_PRESETS, SILHOUETTE_OPTIONS, type PetAvatarConfig } from '../../shared/avatar';
import type { ArcadeHighscore } from '../../shared/types';
import { PetAvatarSvg } from './PetAvatarStudio';

type GameMode = 'relax' | 'normal' | 'turbo';
type GamePhase = 'ready' | 'playing' | 'paused' | 'gameover';

function getMedal(score: number): { emoji: string; label: string; color: string } {
  if (score >= 1500) return { emoji: '💎', label: 'Diamante Estelar', color: '#67e8f9' };
  if (score >= 900) return { emoji: '🥇', label: 'Ouro Cósmico', color: '#fbbf24' };
  if (score >= 400) return { emoji: '🥈', label: 'Prata Lunar', color: '#e2e8f0' };
  return { emoji: '🥉', label: 'Bronze Patinha', color: '#fdba74' };
}

const SQUAD_BENCHMARK_SCORES: Array<ArcadeHighscore & { isBenchmark: true; callsign: string }> = [
  {
    id: 'bench-bento',
    petId: null,
    petName: AVATAR_PRESETS[0].name,
    petBreed: AVATAR_PRESETS[0].breedLabel,
    callsign: AVATAR_PRESETS[0].callsign,
    avatarConfig: AVATAR_PRESETS[0].config,
    score: 950,
    distanceM: 560,
    createdAt: '',
    isBenchmark: true,
  },
  {
    id: 'bench-amora',
    petId: null,
    petName: AVATAR_PRESETS[1].name,
    petBreed: AVATAR_PRESETS[1].breedLabel,
    callsign: AVATAR_PRESETS[1].callsign,
    avatarConfig: AVATAR_PRESETS[1].config,
    score: 680,
    distanceM: 410,
    createdAt: '',
    isBenchmark: true,
  },
  {
    id: 'bench-kiwi',
    petId: null,
    petName: AVATAR_PRESETS[7].name,
    petBreed: AVATAR_PRESETS[7].breedLabel,
    callsign: AVATAR_PRESETS[7].callsign,
    avatarConfig: AVATAR_PRESETS[7].config,
    score: 420,
    distanceM: 280,
    createdAt: '',
    isBenchmark: true,
  },
];

const MODE_CONFIG: Record<
  GameMode,
  { label: string; badge: string; lives: number; speedMult: number; scoreMult: number; autoBubbleDefault: boolean }
> = {
  relax: {
    label: '🌱 Passeio Relax',
    badge: '4❤️ · Suave',
    lives: 4,
    speedMult: 0.84,
    scoreMult: 1,
    autoBubbleDefault: true,
  },
  normal: {
    label: '🚀 Odyssey Padrão',
    badge: '3❤️ · Equilibrado',
    lives: 3,
    speedMult: 1,
    scoreMult: 1,
    autoBubbleDefault: false,
  },
  turbo: {
    label: '🔥 Turbo Estelar',
    badge: '3❤️ · 1.35x pts',
    lives: 3,
    speedMult: 1.24,
    scoreMult: 1.35,
    autoBubbleDefault: false,
  },
};

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function getLuma(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 180;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114;
}

function getRank(score: number): string {
  if (score >= 1600) return 'Lenda Galáctica SpacePet';
  if (score >= 950) return 'Capitão Estelar';
  if (score >= 380) return 'Explorador Lunar';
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
  baseY: number;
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
  ring?: boolean;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale?: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  speed: number;
  alpha: number;
}

interface BgBubble {
  x: number;
  y: number;
  r: number;
  speed: number;
  wobble: number;
}

interface BossState {
  active: boolean;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  phase: number;
  shotTimer: number;
  telegraph: number;
}

interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  score: number;
  distance: number;
  lives: number;
  maxLives: number;
  shield: boolean;
  magnetTimer: number;
  doubleTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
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
  comboTimer: number;
  gliding: boolean;
  crouching: boolean;
  lastAnnouncement: string;
}

const LOGICAL_W = 800;
const LOGICAL_H = 450;
const GROUND_Y = 374;
const PLAYER_X = 160;
const PLAYER_REST_Y = GROUND_Y - 26;
const GRAVITY = 1580;
const GLIDE_MAX_VY = 115;
const COYOTE_TIME = 0.11;
const JUMP_BUFFER = 0.12;
const COMBO_DECAY_TIME = 3.2;

/**
 * Draws an articulated 2-segment limb (hip/shoulder -> knee/elbow -> paw/foot)
 */
function drawArticulatedLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  upperLen: number,
  lowerLen: number,
  swingAngle: number,
  bendAngle: number,
  thickness: number,
  fillColor: string,
  outlineColor: string,
  pawPadColor: string,
  curlyPuff = false,
  bigFoot = false
) {
  const kneeX = hipX + Math.sin(swingAngle) * upperLen;
  const kneeY = hipY + Math.cos(swingAngle) * upperLen;
  const lowerWorldAngle = swingAngle + bendAngle;
  const footX = kneeX + Math.sin(lowerWorldAngle) * lowerLen;
  const footY = kneeY + Math.cos(lowerWorldAngle) * lowerLen;

  // Outline pass
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = thickness + 2.8;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.lineTo(footX, footY);
  ctx.stroke();

  // Fill pass
  ctx.strokeStyle = fillColor;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.lineTo(footX, footY);
  ctx.stroke();

  // Curly poodle ankle puff
  if (curlyPuff) {
    ctx.fillStyle = fillColor;
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(kneeX, kneeY + 1, thickness * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Paw
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(
    footX + (bigFoot ? 5 : 2.8),
    footY + 0.5,
    bigFoot ? 8.5 : thickness * 0.62,
    thickness * 0.48,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.stroke();

  // Subtle toe pad highlight
  ctx.fillStyle = pawPadColor;
  ctx.beginPath();
  ctx.arc(footX + (bigFoot ? 7 : 4.2), footY + 1.5, bigFoot ? 2.4 : 1.7, 0, Math.PI * 2);
  ctx.fill();
}

function drawPetHero(
  ctx: CanvasRenderingContext2D,
  avatar: PetAvatarConfig,
  x: number,
  y: number,
  t: number,
  walkPhase: number,
  vy: number,
  onGround: boolean,
  shield: boolean,
  dashing: boolean,
  gliding: boolean,
  crouching: boolean,
  landSquash: number,
  happyTimer: number
) {
  const s = avatar.silhouette;
  const isBird = s === 'cockatiel';
  const isBunny = s === 'bunny';
  const isHamster = s === 'hamster';
  const isDachshund = s === 'dog_dachshund';
  const isCurly = s === 'dog_curly';
  const isPug = s === 'dog_pug';
  const isPersian = s === 'cat_persian';
  const isCat = s === 'cat' || isPersian;

  const luma = getLuma(avatar.coatColor);
  const isDark = luma < 92;
  const isVeryLight = luma > 212;
  const darkCoat = isDark ? shadeHex(avatar.coatColor, 1.45) : shadeHex(avatar.coatColor, 0.72);
  const shadowCoat = shadeHex(avatar.coatColor, 0.76);
  const accentCoat = isVeryLight ? '#CBD5E1' : '#FFF7ED';
  const spotColor = isDark
    ? '#E2E8F0'
    : isVeryLight
      ? '#1E293B'
      : shadeHex(avatar.coatColor, 0.54);
  const stroke = isDark ? '#0B1220' : '#1E293B';

  // Ground shadow (scales by height above ground)
  const heightAbove = Math.max(0, PLAYER_REST_Y - y);
  const shadowScale = Math.max(0.28, 1 - heightAbove / 260);
  ctx.save();
  ctx.fillStyle = `rgba(2, 6, 23, ${0.42 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(x, GROUND_Y + 4, (isDachshund ? 38 : 28) * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);

  // Squash & Stretch + biomechanical spine tilt
  const jumpStretch = onGround ? 0 : Math.min(0.14, Math.abs(vy) * 0.00018);
  let scaleX = 1 + landSquash * 0.24 - jumpStretch * 0.55;
  let scaleY = 1 - landSquash * 0.2 + jumpStretch;
  if (crouching && onGround) {
    scaleX = 1.18;
    scaleY = 0.74;
    ctx.translate(0, 7);
  }
  if (dashing) {
    scaleX = 1.16;
    scaleY = 0.88;
  }
  const gallopBob = onGround && !crouching ? Math.abs(Math.sin(walkPhase)) * -3.5 : 0;
  const spineTilt = dashing
    ? 0.14
    : crouching && onGround
      ? 0.08
      : onGround
        ? Math.sin(walkPhase * 2) * 0.045
        : Math.max(-0.24, Math.min(0.24, vy * 0.00034));

  ctx.translate(0, gallopBob);
  ctx.rotate(spineTilt);
  ctx.scale(scaleX, scaleY);

  // Secondary physics lag for ears, tail, cape
  const vyLag = Math.max(-14, Math.min(14, vy * 0.022));
  const earDrag = dashing ? -0.45 : Math.max(-0.5, Math.min(0.42, -vy * 0.0006));
  const blinkClosed = Math.sin(t * 0.9) > 0.985 || (happyTimer > 0 && Math.sin(t * 18) > 0.3);

  // Cape (dynamic wave)
  if (avatar.accessory === 'hero_cape') {
    ctx.fillStyle = '#e11d48';
    ctx.strokeStyle = '#9f1239';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(8, -12);
    ctx.quadraticCurveTo(
      -26,
      -10 + Math.sin(t * 16) * 5 + vyLag * 0.4,
      -46 - (dashing ? 10 : 0),
      8 + Math.cos(t * 14) * 6 + vyLag * 0.8
    );
    ctx.lineTo(-32, 16 + Math.sin(t * 13) * 4 + vyLag * 0.6);
    ctx.quadraticCurveTo(-12, 8, 10, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Tail (species-specific physics)
  const tailWag = Math.sin(t * (dashing ? 24 : 13)) * 7;
  ctx.save();
  ctx.translate(isDachshund ? -32 : -22, 0);
  if (isBird) {
    ctx.rotate((vyLag * 0.025) + Math.sin(t * 10) * 0.08);
    ctx.fillStyle = shadowCoat;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(-32, 18);
    ctx.lineTo(-26, 23);
    ctx.lineTo(4, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = avatar.coatColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-36, 9);
    ctx.lineTo(-30, 14);
    ctx.lineTo(4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isBunny) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-4, 2 + tailWag * 0.25, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isHamster) {
    ctx.fillStyle = accentCoat;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-3, 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isCurly) {
    ctx.strokeStyle = darkCoat;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.quadraticCurveTo(-8, -12, -11, -18 + tailWag * 0.3);
    ctx.stroke();
    ctx.fillStyle = avatar.coatColor;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-11, -20 + tailWag * 0.3, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isPersian) {
    ctx.fillStyle = darkCoat;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.bezierCurveTo(-18, 0, -24, -26, -8 + tailWag * 0.4, -30 + vyLag * 0.3);
    ctx.bezierCurveTo(-2, -26, -6, -12, -12, -8);
    ctx.bezierCurveTo(-8, -2, 0, -4, 4, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isCat) {
    ctx.strokeStyle = darkCoat;
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.bezierCurveTo(-18, -2, -20, -24, -8 + tailWag * 0.5, -30 + vyLag * 0.35);
    ctx.stroke();
  } else if (isPug) {
    ctx.strokeStyle = darkCoat;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.bezierCurveTo(-10, -2, -12, -16, -2, -15);
    ctx.stroke();
  } else if (s === 'dog_pointy') {
    ctx.fillStyle = avatar.coatColor;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.quadraticCurveTo(-18, -6, -14 + tailWag * 0.35, -24 + vyLag * 0.3);
    ctx.quadraticCurveTo(-4, -26, -2, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = darkCoat;
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.quadraticCurveTo(-16, -4 + tailWag * 0.5, -18, -14 + vyLag * 0.4 + tailWag * 0.6);
    ctx.stroke();
  }
  ctx.restore();

  // Articulated biomechanics parameters
  const legLenUpper = isDachshund ? 7 : isHamster ? 6 : isBunny ? 12 : 11;
  const legLenLower = isDachshund ? 7 : isHamster ? 5 : isBunny ? 11 : 10;
  const legThick = isHamster ? 6.5 : isDachshund ? 7.2 : 7.8;

  const swingRearFar = onGround
    ? Math.sin(walkPhase + (isBunny ? 0.15 : Math.PI)) * 0.62
    : vy < 0
      ? -0.58
      : -0.35;
  const bendRearFar = onGround ? Math.max(0, -Math.cos(walkPhase + Math.PI)) * 0.55 : -0.4;

  const swingFrontFar = onGround
    ? Math.sin(walkPhase + (isBunny ? Math.PI + 0.15 : 0)) * 0.65
    : vy < 0
      ? 0.62
      : 0.38;
  const bendFrontFar = onGround ? Math.max(0, Math.cos(walkPhase)) * 0.52 : 0.48;

  const swingRearNear = onGround
    ? Math.sin(walkPhase + (isBunny ? 0 : Math.PI * 0.35)) * 0.68
    : vy < 0
      ? -0.65
      : -0.42;
  const bendRearNear = onGround ? Math.max(0, -Math.cos(walkPhase + Math.PI * 0.35)) * 0.6 : -0.42;

  const swingFrontNear = onGround
    ? Math.sin(walkPhase + (isBunny ? Math.PI : Math.PI * 1.35)) * 0.72
    : vy < 0
      ? 0.72
      : 0.44;
  const bendFrontNear = onGround ? Math.max(0, Math.cos(walkPhase + Math.PI * 1.35)) * 0.58 : 0.52;

  // Far-side limbs
  if (isBird) {
    // Far wing flapping
    const flap = Math.sin(t * (onGround ? 5 : 22)) * (onGround ? 0.25 : 0.85);
    ctx.save();
    ctx.translate(-2, -6);
    ctx.rotate(-0.35 + flap);
    ctx.fillStyle = shadowCoat;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-18, -14, -28, -2);
    ctx.quadraticCurveTo(-14, 10, 2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // Little bird claws
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, 14);
    ctx.lineTo(-4 + (onGround ? Math.sin(walkPhase) * 4 : -4), 24);
    ctx.moveTo(5, 14);
    ctx.lineTo(5 - (onGround ? Math.sin(walkPhase) * 4 : 4), 24);
    ctx.stroke();
  } else {
    drawArticulatedLeg(
      ctx,
      isDachshund ? -22 : -14,
      6,
      legLenUpper,
      legLenLower,
      swingRearFar,
      bendRearFar,
      legThick - 0.8,
      shadowCoat,
      stroke,
      '#475569',
      isCurly,
      isBunny
    );
    drawArticulatedLeg(
      ctx,
      isDachshund ? 18 : 11,
      6,
      legLenUpper,
      legLenLower,
      swingFrontFar,
      bendFrontFar,
      legThick - 1,
      shadowCoat,
      stroke,
      '#475569',
      isCurly,
      false
    );
  }

  // Torso (organic animal silhouette)
  const torsoRx = isDachshund ? 34 : isBird ? 18 : isHamster ? 25 : isPersian ? 25 : 23;
  const torsoRy = isDachshund ? 13.5 : isBird ? 20 : isHamster ? 19 : isPersian ? 17.5 : 15.5;
  ctx.fillStyle = avatar.coatColor;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.ellipse(isDachshund ? -2 : 0, isBird ? -2 : 1, torsoRx, torsoRy, isBird ? 0.25 : 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Torso fur patterns
  if (avatar.pattern === 'white_chest' || avatar.pattern === 'bicolor') {
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.ellipse(torsoRx * 0.55, 1, 10, torsoRy * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    if (avatar.pattern === 'bicolor') {
      ctx.beginPath();
      ctx.ellipse(0, torsoRy * 0.65, torsoRx * 0.72, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (avatar.pattern === 'stripes') {
    ctx.fillStyle = spotColor;
    ctx.globalAlpha = 0.45;
    for (let sx = -14; sx <= 6; sx += 9) {
      ctx.beginPath();
      ctx.roundRect(sx, -torsoRy + 2, 4.5, 12, 2.2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (avatar.pattern === 'spots') {
    ctx.fillStyle = spotColor;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(-12, -2, 3.8, 0, Math.PI * 2);
    ctx.arc(-1, 5, 3.1, 0, Math.PI * 2);
    ctx.arc(8, -5, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Persian fluffy chest ruff / Poodle curls
  if (isPersian) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(14, -4, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isCurly) {
    ctx.fillStyle = avatar.coatColor;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(14, -5, 8, 0, Math.PI * 2);
    ctx.arc(8, -1, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Ergonomic Space Harness + Dorsal Jetpack
  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -torsoRy + 1);
  ctx.lineTo(-10, torsoRy - 1);
  ctx.stroke();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-12, 1);
  ctx.quadraticCurveTo(4, 10, torsoRx * 0.72, -3);
  ctx.stroke();

  // Jetpack pod
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#0369a1';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.roundRect(-17, -torsoRy - 10, 18, 12, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.roundRect(-13, -torsoRy - 7.5, 10, 4, 2);
  ctx.fill();

  // Jetpack flame / glide stream
  if (vy < -30 || dashing || gliding) {
    const flameLen = dashing ? 34 : gliding ? 20 + Math.sin(t * 36) * 5 : 16 + Math.random() * 8;
    ctx.fillStyle = dashing ? '#22d3ee' : gliding ? '#67e8f9' : '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-17, -torsoRy - 7);
    ctx.lineTo(-17 - flameLen, -torsoRy - 3.5);
    ctx.lineTo(-17, -torsoRy);
    ctx.closePath();
    ctx.fill();
  }

  // Chest badge
  ctx.fillStyle = '#0b1b3a';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(10, 2, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = dashing ? '#fde047' : '#22d3ee';
  ctx.beginPath();
  ctx.arc(10, 2, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Near-side articulated limbs (or flapping wing!)
  if (isBird) {
    const flap = Math.sin(t * (onGround ? 5 : 22) + 0.35) * (onGround ? 0.2 : 0.92);
    ctx.save();
    ctx.translate(2, -5);
    ctx.rotate(-0.18 + flap);
    ctx.fillStyle = isVeryLight ? '#e2e8f0' : shadeHex(avatar.coatColor, 0.85);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.quadraticCurveTo(-18, -6, -28, 12);
    ctx.quadraticCurveTo(-8, 18, 8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-20, 9);
    ctx.quadraticCurveTo(-8, 6, 1, 2);
    ctx.stroke();
    ctx.restore();
  } else {
    drawArticulatedLeg(
      ctx,
      isDachshund ? -14 : -9,
      6,
      legLenUpper,
      legLenLower,
      swingRearNear,
      bendRearNear,
      legThick,
      avatar.coatColor,
      stroke,
      '#94a3b8',
      isCurly,
      isBunny
    );
    drawArticulatedLeg(
      ctx,
      isDachshund ? 12 : 8,
      6,
      legLenUpper,
      legLenLower,
      swingFrontNear,
      bendFrontNear,
      legThick - 0.3,
      avatar.coatColor,
      stroke,
      '#94a3b8',
      isCurly,
      false
    );
  }

  // Head
  const hx = isDachshund ? 28 : isBird ? 14 : isHamster ? 17 : 20;
  const hy = isDachshund ? -15 : isBird ? -21 : isHamster ? -14 : -17;
  const hrx = isPug ? 19 : isPersian ? 18 : isHamster ? 19 : isBird ? 14 : 17;
  const hry = isPug ? 16 : isPersian ? 16 : isHamster ? 16 : isBird ? 14.5 : 15;

  // Back ears / crest
  if (s === 'dog_pointy' || isCat) {
    ctx.save();
    ctx.translate(hx - 4, hy - 10);
    ctx.rotate(earDrag * 0.45);
    ctx.fillStyle = avatar.coatColor;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-10, 2);
    ctx.lineTo(isPersian ? -12 : -15, isPersian ? -14 : -22);
    ctx.lineTo(4, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f9a8d4';
    ctx.beginPath();
    ctx.moveTo(-7, -1);
    ctx.lineTo(-10, isPersian ? -10 : -16);
    ctx.lineTo(0, -3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(hx + 8, hy - 10);
    ctx.rotate(earDrag * 0.35);
    ctx.fillStyle = avatar.coatColor;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.lineTo(isPersian ? 8 : 11, isPersian ? -14 : -22);
    ctx.lineTo(10, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (isBunny) {
    // Articulated long bunny ears with physics bend!
    for (let e = 0; e < 2; e++) {
      ctx.save();
      ctx.translate(hx - 6 + e * 7, hy - 11);
      ctx.rotate(-0.35 - e * 0.16 + earDrag * 1.1 + Math.sin(walkPhase + e) * 0.08);
      ctx.fillStyle = e === 0 ? shadowCoat : avatar.coatColor;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(-4, -14, 5.5, 16, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.ellipse(-4, -14, 2.5, 10, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (isHamster) {
    ctx.fillStyle = avatar.coatColor;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(hx - 11, hy - 12, 6, 0, Math.PI * 2);
    ctx.arc(hx + 10, hy - 12, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbcfe8';
    ctx.beginPath();
    ctx.arc(hx - 11, hy - 12, 3, 0, Math.PI * 2);
    ctx.arc(hx + 10, hy - 12, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (isBird) {
    ctx.save();
    ctx.translate(hx - 2, hy - 11);
    ctx.rotate(earDrag * 0.7);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.quadraticCurveTo(-12, -20, -24, -14);
    ctx.quadraticCurveTo(-10, -8, -6, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.quadraticCurveTo(-4, -22, -15, -20);
    ctx.quadraticCurveTo(-4, -11, -1, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Head main shape
  ctx.fillStyle = avatar.coatColor;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(hx, hy, hrx, hry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (isCurly) {
    ctx.fillStyle = avatar.coatColor;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(hx - 4, hy - 13, 6.5, 0, Math.PI * 2);
    ctx.arc(hx + 4, hy - 14, 7, 0, Math.PI * 2);
    ctx.arc(hx + 10, hy - 10, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head patterns
  if (avatar.pattern === 'patch_eye') {
    ctx.fillStyle = spotColor;
    ctx.beginPath();
    ctx.ellipse(hx + 8, hy - 2, 7.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.pattern === 'stripes') {
    ctx.fillStyle = spotColor;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(hx - 5, hy - hry + 2, 3, 8);
    ctx.fillRect(hx + 1, hy - hry + 1, 3, 10);
    ctx.fillRect(hx + 7, hy - hry + 2, 3, 8);
    ctx.globalAlpha = 1;
  } else if (avatar.pattern === 'spots') {
    ctx.fillStyle = spotColor;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(hx - 7, hy - 6, 2.8, 0, Math.PI * 2);
    ctx.arc(hx + 10, hy - 7, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Cheeks
  if (isHamster) {
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath();
    ctx.arc(hx + 12, hy + 4, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(253,164,175,0.6)';
    ctx.beginPath();
    ctx.arc(hx + 10, hy + 5, 3.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (isBird) {
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(hx + 4, hy + 4, 4.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Snout / Beak
  if (isBird) {
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hx + 11, hy - 1);
    ctx.quadraticCurveTo(hx + 22, hy, hx + 18, hy + 8);
    ctx.quadraticCurveTo(hx + 12, hy + 7, hx + 10, hy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isDachshund) {
    ctx.fillStyle = avatar.pattern === 'bicolor' ? '#e09f7d' : avatar.coatColor;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(hx + 14, hy + 3, 10, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = isPug ? '#334155' : accentCoat;
    ctx.beginPath();
    ctx.ellipse(hx + 8, hy + 5, isPug ? 9.5 : 8.2, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Front floppy / curly / pug ear with physics drag
  if (s === 'dog_floppy' || isDachshund) {
    ctx.save();
    ctx.translate(hx - 12, hy - 4);
    ctx.rotate(earDrag * 0.9 + Math.sin(walkPhase) * 0.12);
    ctx.fillStyle = darkCoat;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-2, 10, 6.2, 13.5, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (isCurly) {
    ctx.save();
    ctx.translate(hx - 13, hy - 1);
    ctx.rotate(earDrag * 0.7);
    ctx.fillStyle = darkCoat;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.arc(-2, 8, 5.8, 0, Math.PI * 2);
    ctx.arc(0, 14, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (isPug) {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(hx - 10, hy - 9);
    ctx.quadraticCurveTo(hx - 22, hy - 8, hx - 16, hy + 4);
    ctx.closePath();
    ctx.fill();
  }

  // Eyes (blinking / happy smile arcs)
  ctx.fillStyle = '#0f172a';
  if (blinkClosed) {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx + 2, hy - 2);
    ctx.quadraticCurveTo(hx + 6, happyTimer > 0 ? hy - 6 : hy - 1, hx + 10, hy - 2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(hx + 6, hy - 2.5, isPug ? 4 : isBird ? 3 : 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(hx + 7.2, hy - 3.8, 1.25, 0, Math.PI * 2);
    ctx.fill();
    if (dashing) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(hx + 1, hy - 7);
      ctx.lineTo(hx + 11, hy - 5);
      ctx.stroke();
    }
  }

  // Nose & mouth
  if (!isBird) {
    ctx.fillStyle = isCat || isBunny || isHamster ? '#f472b6' : '#0f172a';
    ctx.beginPath();
    ctx.ellipse(isDachshund ? hx + 21 : hx + 12, isDachshund ? hy + 1 : hy + 4, 3.6, 2.7, 0, 0, Math.PI * 2);
    ctx.fill();
    if (happyTimer > 0) {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(hx + 10, hy + 8.5, 3, 0, Math.PI);
      ctx.fill();
    }
  }

  // Neck Accessories
  if (avatar.accessory === 'laco') {
    ctx.fillStyle = '#ec4899';
    ctx.beginPath();
    ctx.moveTo(hx - 10, hy + 13);
    ctx.lineTo(hx - 18, hy + 9);
    ctx.lineTo(hx - 18, hy + 18);
    ctx.closePath();
    ctx.moveTo(hx - 10, hy + 13);
    ctx.lineTo(hx - 2, hy + 9);
    ctx.lineTo(hx - 2, hy + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(hx - 10, hy + 13, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.accessory === 'bandana') {
    ctx.fillStyle = '#06b6d4';
    ctx.strokeStyle = '#0e7490';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hx - 16, hy + 12);
    ctx.lineTo(hx + 6, hy + 14);
    ctx.lineTo(hx - 6, hy + 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (avatar.accessory === 'gravata') {
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.moveTo(hx - 3, hy + 13);
    ctx.lineTo(hx + 2, hy + 25);
    ctx.lineTo(hx - 2, hy + 29);
    ctx.lineTo(hx - 7, hy + 25);
    ctx.closePath();
    ctx.fill();
  }

  // Helmet / Headgear
  if (avatar.helmet === 'crystal_bubble') {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.88)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(hx + 3, hy - 1, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.78)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(hx + 3, hy - 1, 18.5, Math.PI * 1.12, Math.PI * 1.48);
    ctx.stroke();
  } else if (avatar.helmet === 'neon_visor') {
    ctx.fillStyle = 'rgba(34, 211, 238, 0.36)';
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(hx - 6, hy - 8, 25, 11, 5.5);
    ctx.fill();
    ctx.stroke();
  } else if (avatar.helmet === 'star_crown') {
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hx - 10, hy - hry + 1);
    ctx.lineTo(hx - 8, hy - hry - 11);
    ctx.lineTo(hx - 3, hy - hry - 3);
    ctx.lineTo(hx + 2, hy - hry - 15);
    ctx.lineTo(hx + 6, hy - hry - 3);
    ctx.lineTo(hx + 11, hy - hry - 11);
    ctx.lineTo(hx + 12, hy - hry + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Argan Shield Aura
  if (shield) {
    ctx.strokeStyle = '#34d399';
    ctx.fillStyle = 'rgba(52, 211, 153, 0.13)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(6, -6, 44 + Math.sin(t * 9) * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Dash speed arcs
  if (dashing) {
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(10, -5, 42, -Math.PI * 0.36, Math.PI * 0.36);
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
  const shellRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;

  const [mode, setMode] = useState<GameMode>('normal');
  const modeRef = useRef<GameMode>('normal');
  modeRef.current = mode;

  const [autoBubble, setAutoBubble] = useState(false);
  const autoBubbleRef = useRef(false);
  autoBubbleRef.current = autoBubble;

  const reducedMotionRef = useRef(false);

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
      mode: 'normal',
      score: 0,
      distance: 0,
      lives: 3,
      maxLives: 3,
      shield: avatar.power === 'shield_argan',
      magnetTimer: 0,
      doubleTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: avatar.power === 'comet_dash' ? 1.1 : 2.1,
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
      comboTimer: 0,
      gliding: false,
      crouching: false,
      lastAnnouncement: '',
    };
  });

  const playSfx = useCallback(
    (kind: 'jump' | 'double' | 'bubble' | 'treat' | 'hit' | 'pop' | 'boss' | 'quest' | 'dash') => {
      if (mutedRef.current) return;
      try {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
          osc.frequency.setValueAtTime(240, now);
          osc.frequency.exponentialRampToValueAtTime(490, now + 0.13);
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
          osc.start(now);
          osc.stop(now + 0.15);
        } else if (kind === 'double') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(420, now);
          osc.frequency.exponentialRampToValueAtTime(790, now + 0.14);
          gain.gain.setValueAtTime(0.075, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          osc.start(now);
          osc.stop(now + 0.16);
        } else if (kind === 'bubble') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(860, now + 0.08);
          gain.gain.setValueAtTime(0.055, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
          osc.start(now);
          osc.stop(now + 0.09);
        } else if (kind === 'dash') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(720, now);
          osc.frequency.exponentialRampToValueAtTime(220, now + 0.18);
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          osc.start(now);
          osc.stop(now + 0.2);
        } else if (kind === 'treat') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(660, now);
          osc.frequency.setValueAtTime(880, now + 0.055);
          gain.gain.setValueAtTime(0.07, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          osc.start(now);
          osc.stop(now + 0.16);
        } else if (kind === 'quest') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(523.25, now);
          osc.frequency.setValueAtTime(659.25, now + 0.08);
          osc.frequency.setValueAtTime(783.99, now + 0.16);
          gain.gain.setValueAtTime(0.09, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
          osc.start(now);
          osc.stop(now + 0.36);
        } else if (kind === 'pop') {
          osc.type = 'square';
          osc.frequency.setValueAtTime(340, now);
          osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);
          gain.gain.setValueAtTime(0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          osc.start(now);
          osc.stop(now + 0.12);
        } else if (kind === 'boss') {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(220, now);
          osc.frequency.exponentialRampToValueAtTime(880, now + 0.3);
          gain.gain.setValueAtTime(0.085, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
          osc.start(now);
          osc.stop(now + 0.34);
        } else {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(180, now);
          osc.frequency.exponentialRampToValueAtTime(75, now + 0.2);
          gain.gain.setValueAtTime(0.085, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
          osc.start(now);
          osc.stop(now + 0.22);
        }
      } catch {
        // Ignore Web Audio blocks gracefully
      }
    },
    []
  );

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
    reducedMotionRef.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  }, [loadLeaderboard]);

  const engineRef = useRef<{
    phase: GamePhase;
    t: number;
    walkPhase: number;
    playerY: number;
    playerVy: number;
    onGround: boolean;
    coyoteTimer: number;
    jumpBufferTimer: number;
    jumpHeld: boolean;
    crouchHeld: boolean;
    jumpsLeft: number;
    landSquash: number;
    happyTimer: number;
    speed: number;
    distance: number;
    score: number;
    lives: number;
    maxLives: number;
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
    comboTimer: number;
    shakeTimer: number;
    questsAnnounced: Set<string>;
    lastAnnouncement: string;
    spawnTreatTimer: number;
    spawnObsTimer: number;
    hudTick: number;
    treats: Treat[];
    obstacles: Obstacle[];
    bubbles: BubbleShot[];
    particles: Particle[];
    floatingTexts: FloatingText[];
    jetTrail: Array<{ x: number; y: number; life: number; dashing: boolean }>;
    stars: Star[];
    bgBubbles: BgBubble[];
    boss: BossState;
  }>({
    phase: 'ready',
    t: 0,
    walkPhase: 0,
    playerY: PLAYER_REST_Y,
    playerVy: 0,
    onGround: true,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    jumpHeld: false,
    crouchHeld: false,
    jumpsLeft: 2,
    landSquash: 0,
    happyTimer: 0,
    speed: 290,
    distance: 0,
    score: 0,
    lives: 3,
    maxLives: 3,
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
    nextBossAt: 560,
    combo: 0,
    comboTimer: 0,
    shakeTimer: 0,
    questsAnnounced: new Set(),
    lastAnnouncement: '',
    spawnTreatTimer: 0.6,
    spawnObsTimer: 1.4,
    hudTick: 0,
    treats: [],
    obstacles: [],
    bubbles: [],
    particles: [],
    floatingTexts: [],
    jetTrail: [],
    stars: Array.from({ length: 56 }, () => ({
      x: Math.random() * LOGICAL_W,
      y: Math.random() * (GROUND_Y - 18),
      r: 0.7 + Math.random() * 2.2,
      speed: 20 + Math.random() * 78,
      alpha: 0.3 + Math.random() * 0.7,
    })),
    bgBubbles: Array.from({ length: 14 }, () => ({
      x: Math.random() * LOGICAL_W,
      y: 40 + Math.random() * (GROUND_Y - 60),
      r: 8 + Math.random() * 22,
      speed: 38 + Math.random() * 44,
      wobble: Math.random() * Math.PI * 2,
    })),
    boss: { active: false, x: 685, y: 185, hp: 6, maxHp: 6, phase: 0, shotTimer: 1.8, telegraph: 0 },
  });

  const avatarRef = useRef(avatar);
  avatarRef.current = avatar;

  const spawnBurst = (x: number, y: number, color: string, count = 10, ring = false) => {
    const st = engineRef.current;
    if (ring) {
      st.particles.push({ x, y, vx: 0, vy: 0, r: 8, color, life: 0.34, maxLife: 0.34, ring: true });
    }
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 65 + Math.random() * 195;
      st.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        r: 2.3 + Math.random() * 4.2,
        color,
        life: 0.38 + Math.random() * 0.25,
        maxLife: 0.65,
      });
    }
  };

  const pushFloating = (x: number, y: number, text: string, color = '#fde047', scale = 1) => {
    engineRef.current.floatingTexts.push({
      x,
      y,
      vy: -54,
      text,
      color,
      life: 0.9,
      maxLife: 0.9,
      scale,
    });
  };

  const announce = (text: string) => {
    engineRef.current.lastAnnouncement = text;
  };

  const selectMode = (nextMode: GameMode) => {
    setMode(nextMode);
    modeRef.current = nextMode;
    setAutoBubble(MODE_CONFIG[nextMode].autoBubbleDefault);
    autoBubbleRef.current = MODE_CONFIG[nextMode].autoBubbleDefault;
    setHud((prev) => ({ ...prev, mode: nextMode }));
  };

  const resetAndStart = useCallback(() => {
    const cfg = MODE_CONFIG[modeRef.current];
    const st = engineRef.current;
    st.phase = 'playing';
    st.t = 0;
    st.walkPhase = 0;
    st.playerY = PLAYER_REST_Y;
    st.playerVy = 0;
    st.onGround = true;
    st.coyoteTimer = COYOTE_TIME;
    st.jumpBufferTimer = 0;
    st.jumpHeld = false;
    st.crouchHeld = false;
    st.jumpsLeft = 2;
    st.landSquash = 0;
    st.happyTimer = 0;
    st.speed = 290 * cfg.speedMult;
    st.distance = 0;
    st.score = 0;
    st.lives = cfg.lives;
    st.maxLives = cfg.lives;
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
    st.nextBossAt = 560;
    st.combo = 0;
    st.comboTimer = 0;
    st.shakeTimer = 0;
    st.questsAnnounced = new Set();
    st.lastAnnouncement = 'Corrida iniciada!';
    st.spawnTreatTimer = 0.45;
    st.spawnObsTimer = 1.25;
    st.treats = [];
    st.obstacles = [];
    st.bubbles = [];
    st.particles = [];
    st.floatingTexts = [];
    st.jetTrail = [];
    st.boss = { active: false, x: 685, y: 185, hp: 6, maxHp: 6, phase: 0, shotTimer: 1.9, telegraph: 0 };
    setScoreSaved(false);
    setHud((prev) => ({
      ...prev,
      phase: 'playing',
      mode: modeRef.current,
      score: 0,
      distance: 0,
      lives: cfg.lives,
      maxLives: cfg.lives,
      shield: st.shield,
      magnetTimer: 0,
      doubleTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: avatarRef.current.power === 'comet_dash' ? 1.1 : 2.1,
      treats: 0,
      monsters: 0,
      bossDefeated: 0,
      bossActive: false,
      combo: 0,
      comboTimer: 0,
      questsDone: 0,
      biome: 'Estação Espuma Lunar',
      lastAnnouncement: 'Corrida iniciada!',
    }));
  }, []);

  const togglePause = useCallback(() => {
    const st = engineRef.current;
    if (st.phase === 'playing') {
      st.phase = 'paused';
      st.jumpHeld = false;
      st.crouchHeld = false;
      announce('Jogo pausado.');
      setHud((prev) => ({ ...prev, phase: 'paused', lastAnnouncement: 'Jogo pausado.' }));
    } else if (st.phase === 'paused') {
      st.phase = 'playing';
      announce('Jogo retomado.');
      setHud((prev) => ({ ...prev, phase: 'playing', lastAnnouncement: 'Jogo retomado.' }));
    }
  }, []);

  const executeJump = useCallback(
    (isFirstJump: boolean) => {
      const st = engineRef.current;
      st.playerVy = isFirstJump ? -615 : -565;
      st.onGround = false;
      st.coyoteTimer = 0;
      st.jumpBufferTimer = 0;
      st.jumpsLeft = isFirstJump ? 1 : 0;
      st.landSquash = -0.35;
      spawnBurst(PLAYER_X - 10, st.playerY + 20, isFirstJump ? '#38bdf8' : '#a78bfa', 8, !isFirstJump);
      if (!isFirstJump) pushFloating(PLAYER_X, st.playerY - 38, 'DUPLO PULO!', '#67e8f9', 0.9);
      playSfx(isFirstJump ? 'jump' : 'double');
    },
    [playSfx]
  );

  const pressJump = useCallback(() => {
    const st = engineRef.current;
    if (st.phase === 'ready' || st.phase === 'gameover') {
      resetAndStart();
      return;
    }
    if (st.phase === 'paused') {
      togglePause();
      return;
    }
    st.jumpHeld = true;
    if (st.onGround || st.coyoteTimer > 0) {
      executeJump(true);
    } else if (st.jumpsLeft > 0) {
      executeJump(false);
    } else {
      st.jumpBufferTimer = JUMP_BUFFER;
    }
  }, [executeJump, resetAndStart, togglePause]);

  const releaseJump = useCallback(() => {
    const st = engineRef.current;
    st.jumpHeld = false;
    // Variable jump height: release early for snappy short hop
    if (st.playerVy < -240) {
      st.playerVy *= 0.62;
    }
  }, []);

  const pressCrouch = useCallback(() => {
    const st = engineRef.current;
    if (st.phase !== 'playing') return;
    st.crouchHeld = true;
    if (!st.onGround) {
      st.playerVy = Math.max(st.playerVy, 710);
      spawnBurst(PLAYER_X, st.playerY + 12, '#7dd3fc', 5);
    }
  }, []);

  const releaseCrouch = useCallback(() => {
    engineRef.current.crouchHeld = false;
  }, []);

  const fireBubble = useCallback(() => {
    const st = engineRef.current;
    const isBlaster = avatarRef.current.power === 'bubble_blaster';
    if (st.shotCooldown <= 0) {
      st.bubbles.push({
        x: PLAYER_X + 34,
        y: st.playerY - (st.crouchHeld && st.onGround ? 4 : 14),
        vx: isBlaster ? 710 : 570,
        r: isBlaster ? 13.5 : 10.5,
        life: 1.45,
      });
      st.shotCooldown = isBlaster ? 0.15 : 0.25;
      playSfx('bubble');
    }
  }, [playSfx]);

  const triggerAction = useCallback(() => {
    const st = engineRef.current;
    if (st.phase === 'ready' || st.phase === 'gameover') {
      resetAndStart();
      return;
    }
    if (st.phase === 'paused') {
      togglePause();
      return;
    }
    fireBubble();
    if (st.dashCooldown <= 0) {
      st.dashTimer = 0.28;
      st.dashCooldown = avatarRef.current.power === 'comet_dash' ? 1.1 : 2.1;
      spawnBurst(PLAYER_X - 18, st.playerY, '#22d3ee', 10, true);
      pushFloating(PLAYER_X + 10, st.playerY - 40, 'TURBO!', '#22d3ee', 0.95);
      playSfx('dash');
    }
  }, [fireBubble, playSfx, resetAndStart, togglePause]);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '')) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (!e.repeat) pressJump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        pressCrouch();
      } else if (e.code === 'KeyX' || e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'ShiftLeft') {
        e.preventDefault();
        triggerAction();
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (engineRef.current.phase === 'playing' || engineRef.current.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        releaseJump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        releaseCrouch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [pressJump, releaseJump, pressCrouch, releaseCrouch, triggerAction, togglePause]);

  // Main 60 FPS loop with efficient background processing (content-visibility + IntersectionObserver + visibilitychange)
  useEffect(() => {
    const canvas = canvasRef.current;
    const shellEl = shellRef.current;
    if (!canvas || !shellEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let isVisible = true;
    let isTabVisible = document.visibilityState === 'visible';
    let last = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(LOGICAL_W * dpr);
      canvas.height = Math.round(LOGICAL_H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const checkQuest = (id: string, cond: boolean, label: string) => {
      const st = engineRef.current;
      if (cond && !st.questsAnnounced.has(id)) {
        st.questsAnnounced.add(id);
        pushFloating(LOGICAL_W * 0.5, 118, `🏆 ${label}!`, '#34d399', 1.25);
        announce(`Missão completa: ${label}`);
        playSfx('quest');
      }
    };

    const drawFrame = (dt: number) => {
      const st = engineRef.current;
      const modeCfg = MODE_CONFIG[modeRef.current];
      if (st.phase !== 'paused') {
        st.t += dt;
      }

      // Biome palette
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

      if (st.phase === 'playing') {
        const dashBoost = st.dashTimer > 0 ? 1.56 : 1;
        st.speed = Math.min(545, 290 + dist * 0.24) * modeCfg.speedMult;
        const effSpeed = st.speed * dashBoost;
        st.distance += (effSpeed * dt) / 18;
        st.score += Math.round(dt * 8 * (st.doubleTimer > 0 ? 2 : 1) * modeCfg.scoreMult);

        st.invuln = Math.max(0, st.invuln - dt);
        st.magnetTimer = Math.max(0, st.magnetTimer - dt);
        st.doubleTimer = Math.max(0, st.doubleTimer - dt);
        st.dashTimer = Math.max(0, st.dashTimer - dt);
        st.dashCooldown = Math.max(0, st.dashCooldown - dt);
        st.shotCooldown = Math.max(0, st.shotCooldown - dt);
        st.happyTimer = Math.max(0, st.happyTimer - dt);
        st.shakeTimer = Math.max(0, st.shakeTimer - dt);
        st.landSquash *= Math.pow(0.002, dt);

        if (st.combo > 0) {
          st.comboTimer -= dt;
          if (st.comboTimer <= 0) {
            st.combo = 0;
            st.comboTimer = 0;
          }
        }

        // Coyote & jump buffer timers
        st.coyoteTimer = st.onGround ? COYOTE_TIME : Math.max(0, st.coyoteTimer - dt);
        st.jumpBufferTimer = Math.max(0, st.jumpBufferTimer - dt);

        // Physics + jetpack glide
        const gliding = st.jumpHeld && st.playerVy > 0 && !st.onGround;
        if (gliding) {
          st.playerVy = Math.min(GLIDE_MAX_VY, st.playerVy + GRAVITY * 0.32 * dt);
          if (Math.random() < 0.45) {
            st.particles.push({
              x: PLAYER_X - 18,
              y: st.playerY - 18,
              vx: -65 - Math.random() * 40,
              vy: 25 + Math.random() * 25,
              r: 3 + Math.random() * 3,
              color: '#bae6fd',
              life: 0.3,
              maxLife: 0.3,
            });
          }
        } else {
          st.playerVy += GRAVITY * dt;
        }
        st.playerY += st.playerVy * dt;

        const wasOnGround = st.onGround;
        if (st.playerY >= PLAYER_REST_Y) {
          st.playerY = PLAYER_REST_Y;
          if (!wasOnGround && st.playerVy > 220) {
            st.landSquash = Math.min(1, st.playerVy / 700);
            spawnBurst(PLAYER_X, GROUND_Y + 2, '#cbd5e1', 5);
          }
          st.playerVy = 0;
          st.onGround = true;
          st.jumpsLeft = 2;
          if (st.jumpBufferTimer > 0) {
            executeJump(true);
          }
        } else {
          st.onGround = false;
        }
        if (st.playerY < 54) {
          st.playerY = 54;
          st.playerVy = Math.max(0, st.playerVy);
        }

        // Biomechanical walk phase speed adapts to breed stride length
        const strideFreq =
          avatarRef.current.silhouette === 'dog_dachshund' ||
          avatarRef.current.silhouette === 'hamster'
            ? 0.048
            : avatarRef.current.silhouette === 'bunny'
              ? 0.036
              : 0.04;
        if (st.onGround) {
          st.walkPhase += effSpeed * strideFreq * dt;
        }

        // Auto-bubble assist when enemy is ahead
        if (autoBubbleRef.current && st.shotCooldown <= 0) {
          const targetAhead =
            st.boss.active ||
            st.obstacles.some((o) => o.kind !== 'puddle' && o.x > PLAYER_X + 20 && o.x < LOGICAL_W - 20);
          if (targetAhead) {
            fireBubble();
          }
        }

        // Boss spawn check
        if (!st.boss.active && st.distance >= st.nextBossAt) {
          st.boss = {
            active: true,
            x: 685,
            y: 185,
            hp: 6 + st.bossDefeated * 2,
            maxHp: 6 + st.bossDefeated * 2,
            phase: 0,
            shotTimer: 1.7,
            telegraph: 0,
          };
          spawnBurst(685, 185, '#e879f9', 18, true);
          pushFloating(560, 120, 'CHEFE À VISTA!', '#f0abfc', 1.25);
          announce('Rei Embaraço Cósmico apareceu!');
        }

        // Spawn treats
        st.spawnTreatTimer -= dt;
        if (st.spawnTreatTimer <= 0) {
          st.spawnTreatTimer = 0.56 + Math.random() * 0.65;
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
          const y = 135 + Math.random() * 208;
          st.treats.push({ x: LOGICAL_W + 30, y, kind, phase: Math.random() * Math.PI * 2 });
        }

        // Spawn obstacles
        st.spawnObsTimer -= dt;
        if (st.spawnObsTimer <= 0 && !st.boss.active) {
          st.spawnObsTimer =
            (Math.max(0.76, 1.55 - dist * 0.00075) + Math.random() * 0.5) / modeCfg.speedMult;
          const r = Math.random();
          if (r < 0.38) {
            st.obstacles.push({
              x: LOGICAL_W + 44,
              y: GROUND_Y - 12,
              baseY: GROUND_Y - 12,
              w: 66,
              h: 22,
              kind: 'puddle',
              hp: 99,
              phase: 0,
            });
          } else if (r < 0.76) {
            const my = 185 + Math.random() * 145;
            st.obstacles.push({
              x: LOGICAL_W + 44,
              y: my,
              baseY: my,
              w: 46,
              h: 46,
              kind: 'monster',
              hp: 1,
              phase: Math.random() * Math.PI * 2,
            });
          } else {
            st.obstacles.push({
              x: LOGICAL_W + 44,
              y: GROUND_Y - 56,
              baseY: GROUND_Y - 56,
              w: 42,
              h: 58,
              kind: 'foam',
              hp: 1,
              phase: Math.random() * Math.PI * 2,
            });
          }
        }

        // Boss AI with fair telegraph
        if (st.boss.active) {
          st.boss.phase += dt * 2.1;
          st.boss.y = 190 + Math.sin(st.boss.phase) * 88;
          st.boss.shotTimer -= dt;
          st.boss.telegraph = st.boss.shotTimer < 0.42 ? Math.max(0, 1 - st.boss.shotTimer / 0.42) : 0;
          if (st.boss.shotTimer <= 0) {
            st.boss.shotTimer = 1.65;
            st.boss.telegraph = 0;
            st.obstacles.push({
              x: st.boss.x - 42,
              y: st.boss.y,
              baseY: st.boss.y,
              w: 38,
              h: 38,
              kind: 'monster',
              hp: 1,
              phase: Math.random() * 3,
            });
          }
        }

        // Move bubbles & hit checks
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
            if (Math.hypot(b.x - st.boss.x, b.y - st.boss.y) < 58) {
              st.boss.hp -= 1;
              hit = true;
              spawnBurst(b.x, b.y, '#67e8f9', 10);
              playSfx('pop');
              if (st.boss.hp <= 0) {
                st.boss.active = false;
                st.bossDefeated += 1;
                st.nextBossAt = st.distance + 520;
                const bonus = Math.round(350 * (st.doubleTimer > 0 ? 2 : 1) * modeCfg.scoreMult);
                st.score += bonus;
                st.shakeTimer = reducedMotionRef.current ? 0 : 0.32;
                spawnBurst(st.boss.x, st.boss.y, '#fbbf24', 28, true);
                pushFloating(st.boss.x - 30, st.boss.y, `CHEFE PURIFICADO! +${bonus}`, '#fbbf24', 1.25);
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
                st.comboTimer = COMBO_DECAY_TIME;
                const pts = Math.round(
                  (35 + Math.min(35, st.combo * 5)) * (st.doubleTimer > 0 ? 2 : 1) * modeCfg.scoreMult
                );
                st.score += pts;
                spawnBurst(ob.x, ob.y, '#38bdf8', 14, true);
                pushFloating(
                  ob.x,
                  ob.y - 12,
                  st.combo >= 3 ? `+${pts} · x${st.combo}!` : `+${pts}`,
                  st.combo >= 3 ? '#fbbf24' : '#67e8f9',
                  st.combo >= 3 ? 1.1 : 1
                );
                playSfx('pop');
                hit = true;
                break;
              }
            }
          }
          if (hit) st.bubbles.splice(i, 1);
        }

        // Treats collection
        const magnetRange =
          avatarRef.current.power === 'comet_dash' ? 185 : st.magnetTimer > 0 ? 235 : 0;
        for (let i = st.treats.length - 1; i >= 0; i--) {
          const tr = st.treats[i];
          tr.x -= effSpeed * dt;
          tr.phase += dt * 4.2;
          if (magnetRange > 0) {
            const dx = PLAYER_X - tr.x;
            const dy = st.playerY - 10 - tr.y;
            const d = Math.hypot(dx, dy);
            if (d < magnetRange && d > 1) {
              tr.x += (dx / d) * 410 * dt;
              tr.y += (dy / d) * 410 * dt;
            }
          }
          if (tr.x < -30) {
            st.treats.splice(i, 1);
            continue;
          }
          if (Math.hypot(tr.x - PLAYER_X, tr.y - (st.playerY - 8)) < 38) {
            st.happyTimer = 0.7;
            if (tr.kind === 'shield') {
              st.shield = true;
              spawnBurst(tr.x, tr.y, '#34d399', 12, true);
              pushFloating(tr.x, tr.y - 12, 'ESCUDO!', '#34d399', 1.05);
            } else if (tr.kind === 'magnet') {
              st.magnetTimer = 8;
              spawnBurst(tr.x, tr.y, '#a78bfa', 12, true);
              pushFloating(tr.x, tr.y - 12, 'ÍMÃ 8s!', '#c4b5fd', 1.05);
            } else if (tr.kind === 'perfume') {
              st.doubleTimer = 8;
              spawnBurst(tr.x, tr.y, '#fbbf24', 12, true);
              pushFloating(tr.x, tr.y - 12, '2x PONTOS!', '#fde047', 1.1);
            } else {
              st.treatsCollected += 1;
              const pts = Math.round(15 * (st.doubleTimer > 0 ? 2 : 1) * modeCfg.scoreMult);
              st.score += pts;
              spawnBurst(tr.x, tr.y, '#fde047', 6);
              pushFloating(tr.x, tr.y - 10, `+${pts}`, '#fef08a', 0.92);
            }
            playSfx('treat');
            st.treats.splice(i, 1);
          }
        }

        // Obstacles & fair crouching hitbox
        const isLow = st.crouchHeld && st.onGround;
        const playerTop = st.playerY - (isLow ? 8 : 26);
        const playerBottom = st.playerY + 20;
        const playerLeft = PLAYER_X - 18;
        const playerRight = PLAYER_X + 20;

        for (let i = st.obstacles.length - 1; i >= 0; i--) {
          const ob = st.obstacles[i];
          ob.x -= effSpeed * (ob.kind === 'monster' ? 1.1 : 1) * dt;
          if (ob.kind === 'monster') {
            ob.phase += dt * 4.6;
            ob.y = ob.baseY + Math.sin(ob.phase) * 26;
          } else {
            ob.phase += dt * 5;
          }
          if (ob.x < -70) {
            st.obstacles.splice(i, 1);
            continue;
          }

          const oxL = ob.x - ob.w * 0.4;
          const oxR = ob.x + ob.w * 0.4;
          const oyT = ob.y - ob.h * 0.4;
          const oyB = ob.y + ob.h * 0.4;

          if (playerRight > oxL && playerLeft < oxR && playerBottom > oyT && playerTop < oyB) {
            if (st.dashTimer > 0 && ob.kind !== 'puddle') {
              st.obstacles.splice(i, 1);
              st.monstersCleared += 1;
              st.combo += 1;
              st.comboTimer = COMBO_DECAY_TIME;
              const pts = Math.round(45 * (st.doubleTimer > 0 ? 2 : 1) * modeCfg.scoreMult);
              st.score += pts;
              spawnBurst(ob.x, ob.y, '#22d3ee', 14, true);
              pushFloating(ob.x, ob.y - 10, `DASH +${pts}`, '#22d3ee', 1.08);
              playSfx('pop');
            } else if (st.invuln <= 0) {
              if (st.shield) {
                st.shield = false;
                st.invuln = 1.15;
                st.obstacles.splice(i, 1);
                spawnBurst(PLAYER_X, st.playerY - 10, '#34d399', 16, true);
                pushFloating(PLAYER_X, st.playerY - 36, 'ESCUDO SALVOU!', '#34d399', 1.08);
                playSfx('pop');
              } else {
                st.lives -= 1;
                st.combo = 0;
                st.comboTimer = 0;
                st.invuln = 1.3;
                st.shakeTimer = reducedMotionRef.current ? 0 : 0.24;
                st.obstacles.splice(i, 1);
                spawnBurst(PLAYER_X, st.playerY - 10, '#fb7185', 16, true);
                pushFloating(PLAYER_X, st.playerY - 36, 'OPS!', '#fda4af', 1.15);
                playSfx('hit');
                if (st.lives <= 0) {
                  st.phase = 'gameover';
                  announce(`Fim de corrida! Pontuação final: ${st.score} pontos.`);
                  try {
                    const prev = Number(localStorage.getItem('spacepet_arcade_best') || 0) || 0;
                    if (st.score > prev) localStorage.setItem('spacepet_arcade_best', String(st.score));
                  } catch {
                    // ignore storage error
                  }
                }
              }
            }
          }
        }

        checkQuest('treats15', st.treatsCollected >= 15, '15 Petiscos');
        checkQuest('monsters4', st.monstersCleared >= 4, '4 Lamas Purificadas');
        checkQuest('dist300', st.distance >= 300, '300m de Órbita');
        checkQuest('boss1', st.bossDefeated >= 1, 'Rei Embaraço Derrotado');
      }

      // Particles & Floating texts
      if (st.phase !== 'paused') {
        for (let i = st.particles.length - 1; i >= 0; i--) {
          const p = st.particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.ring) p.r += 110 * dt;
          p.life -= dt;
          if (p.life <= 0) st.particles.splice(i, 1);
        }
        for (let i = st.floatingTexts.length - 1; i >= 0; i--) {
          const ft = st.floatingTexts[i];
          ft.y += ft.vy * dt;
          ft.life -= dt;
          if (ft.life <= 0) st.floatingTexts.splice(i, 1);
        }
      }

      // Camera shake transform
      ctx.save();
      if (st.shakeTimer > 0 && !reducedMotionRef.current) {
        const mag = st.shakeTimer * 18;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Update jetpack ribbon trail
      if (st.phase === 'playing') {
        const emitting = st.dashTimer > 0 || !st.onGround;
        if (emitting) {
          st.jetTrail.push({
            x: PLAYER_X - 18,
            y: st.playerY - 16,
            life: 0.34,
            dashing: st.dashTimer > 0,
          });
          if (st.jetTrail.length > 22) st.jetTrail.shift();
        }
        for (let i = st.jetTrail.length - 1; i >= 0; i--) {
          st.jetTrail[i].x -= st.speed * (st.dashTimer > 0 ? 1.56 : 1) * dt;
          st.jetTrail[i].life -= dt;
          if (st.jetTrail[i].life <= 0) st.jetTrail.splice(i, 1);
        }
      }

      // Layer 1: Multi-stop atmospheric sky gradient
      const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      grad.addColorStop(0, skyTop);
      grad.addColorStop(0.58, skyMid);
      grad.addColorStop(0.84, dist >= 550 ? '#6b2f6c' : dist >= 250 ? '#185b8a' : '#163f78');
      grad.addColorStop(1, groundCol);
      ctx.fillStyle = grad;
      ctx.fillRect(-10, -10, LOGICAL_W + 20, LOGICAL_H + 20);

      // Soft nebula washes
      const nebGrad = ctx.createRadialGradient(210, 120, 10, 210, 120, 180);
      nebGrad.addColorStop(0, dist >= 550 ? 'rgba(251,191,36,0.16)' : 'rgba(56,189,248,0.16)');
      nebGrad.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = nebGrad;
      ctx.fillRect(0, 0, 420, 320);

      // Ringed planet with atmospheric radial halo
      const planetHalo = ctx.createRadialGradient(645, 96, 26, 645, 96, 98);
      planetHalo.addColorStop(0, dist >= 550 ? 'rgba(253,224,71,0.34)' : 'rgba(125,211,252,0.34)');
      planetHalo.addColorStop(0.55, 'rgba(56,189,248,0.08)');
      planetHalo.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = planetHalo;
      ctx.beginPath();
      ctx.arc(645, 96, 98, 0, Math.PI * 2);
      ctx.fill();

      const planetFill = ctx.createLinearGradient(600, 50, 690, 140);
      planetFill.addColorStop(0, dist >= 550 ? 'rgba(254,240,138,0.45)' : 'rgba(186,230,253,0.42)');
      planetFill.addColorStop(1, 'rgba(30,58,138,0.15)');
      ctx.fillStyle = planetFill;
      ctx.beginPath();
      ctx.arc(645, 96, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dist >= 550 ? 'rgba(251,191,36,0.4)' : 'rgba(125,211,252,0.4)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(645, 96, 86, 15, -0.22, 0, Math.PI * 2);
      ctx.stroke();

      // Twinkling stars
      for (const s of st.stars) {
        if (st.phase === 'playing') {
          s.x -= s.speed * dt;
          if (s.x < -5) s.x = LOGICAL_W + 5;
        }
        ctx.fillStyle = `rgba(255,255,255,${s.alpha * (0.72 + Math.sin(st.t * 3 + s.x) * 0.28)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer 2 (0.16x): Distant atmospheric lunar ridge silhouette (Alto's Odyssey style)
      const scrollBase = st.phase === 'playing' ? st.t * st.speed : st.t * 48;
      ctx.fillStyle = dist >= 550 ? 'rgba(59,24,78,0.52)' : 'rgba(11,33,71,0.54)';
      ctx.beginPath();
      ctx.moveTo(-10, GROUND_Y);
      const ridgeOffset = scrollBase * 0.16;
      for (let rx = -10; rx <= LOGICAL_W + 30; rx += 28) {
        const wy =
          GROUND_Y -
          62 -
          Math.sin((rx + ridgeOffset) * 0.008) * 26 -
          Math.cos((rx + ridgeOffset) * 0.019) * 14;
        ctx.lineTo(rx, wy);
      }
      ctx.lineTo(LOGICAL_W + 30, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      // Layer 3 (0.38x): SpacePet Orbital Spa Domes & bubble towers
      const domeShift = (scrollBase * 0.38) % 340;
      ctx.save();
      for (let dx = -domeShift; dx < LOGICAL_W + 340; dx += 340) {
        // Glass spa dome silhouette
        ctx.fillStyle = dist >= 550 ? 'rgba(147,51,234,0.16)' : 'rgba(14,165,233,0.14)';
        ctx.strokeStyle = dist >= 550 ? 'rgba(251,191,36,0.22)' : 'rgba(125,211,252,0.22)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(dx + 80, GROUND_Y, 48, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Lit porthole window
        ctx.fillStyle = 'rgba(224,242,254,0.22)';
        ctx.beginPath();
        ctx.arc(dx + 80, GROUND_Y - 22, 8, 0, Math.PI * 2);
        ctx.fill();
        // Secondary small bubble tower
        ctx.fillStyle = 'rgba(56,189,248,0.12)';
        ctx.beginPath();
        ctx.roundRect(dx + 205, GROUND_Y - 46, 22, 46, [10, 10, 0, 0]);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(dx + 216, GROUND_Y - 56, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Midground translucent spa bubbles
      for (const bb of st.bgBubbles) {
        if (st.phase === 'playing') {
          bb.x -= bb.speed * dt;
          if (bb.x < -bb.r - 10) bb.x = LOGICAL_W + bb.r + 10;
        }
        const by = bb.y + Math.sin(st.t * 1.4 + bb.wobble) * 9;
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(bb.x, by, bb.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.arc(bb.x - bb.r * 0.34, by - bb.r * 0.34, bb.r * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer 4 (1.0x): Beveled SpacePet Racetrack Deck
      const deckGrad = ctx.createLinearGradient(0, GROUND_Y, 0, LOGICAL_H);
      deckGrad.addColorStop(0, dist >= 550 ? '#4c1d95' : '#1e3a6b');
      deckGrad.addColorStop(0.28, groundCol);
      deckGrad.addColorStop(1, '#071124');
      ctx.fillStyle = deckGrad;
      ctx.fillRect(-10, GROUND_Y, LOGICAL_W + 20, LOGICAL_H - GROUND_Y + 20);

      // Glowing deck rail line
      ctx.strokeStyle = groundAccent;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-10, GROUND_Y);
      ctx.lineTo(LOGICAL_W + 10, GROUND_Y);
      ctx.stroke();
      ctx.fillStyle = dist >= 550 ? 'rgba(251,191,36,0.14)' : 'rgba(56,189,248,0.16)';
      ctx.fillRect(-10, GROUND_Y + 2, LOGICAL_W + 20, 10);

      // Scrolling perspective chevrons & lunar deck markers
      const stripeShift = (scrollBase * 0.95) % 80;
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2.5;
      for (let gx = -stripeShift; gx < LOGICAL_W + 80; gx += 80) {
        ctx.beginPath();
        ctx.moveTo(gx + 10, GROUND_Y + 18);
        ctx.lineTo(gx - 6, GROUND_Y + 34);
        ctx.lineTo(gx + 10, GROUND_Y + 50);
        ctx.stroke();
      }

      // Cinematic Speed Lines during Turbo Dash or Combo Fever (>= 4)
      if (!reducedMotionRef.current && st.phase === 'playing' && (st.dashTimer > 0 || st.combo >= 4)) {
        ctx.save();
        ctx.strokeStyle = st.dashTimer > 0 ? 'rgba(34,211,238,0.34)' : 'rgba(251,191,36,0.22)';
        ctx.lineWidth = 2;
        for (let sl = 0; sl < 6; sl++) {
          const sy = 54 + ((sl * 64 + st.t * 90) % (GROUND_Y - 80));
          const sx = LOGICAL_W - (((st.t * 950 + sl * 170) % (LOGICAL_W + 140)));
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + (st.dashTimer > 0 ? 96 : 56), sy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Spotlight platform glow on ready screen so hero shines unobstructed on left
      if (st.phase === 'ready') {
        const spot = ctx.createRadialGradient(PLAYER_X, PLAYER_REST_Y - 6, 12, PLAYER_X, PLAYER_REST_Y - 6, 120);
        spot.addColorStop(0, 'rgba(56,189,248,0.36)');
        spot.addColorStop(0.6, 'rgba(56,189,248,0.08)');
        spot.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = spot;
        ctx.beginPath();
        ctx.arc(PLAYER_X, PLAYER_REST_Y - 6, 120, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Treats with volumetric radial halos
      for (const tr of st.treats) {
        const bob = Math.sin(tr.phase) * 4.5;
        ctx.save();
        ctx.translate(tr.x, tr.y + bob);
        const haloColor =
          tr.kind === 'shield'
            ? 'rgba(52,211,153,0.42)'
            : tr.kind === 'magnet'
              ? 'rgba(167,139,250,0.42)'
              : tr.kind === 'perfume'
                ? 'rgba(251,191,36,0.46)'
                : 'rgba(253,224,71,0.22)';
        const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 22);
        halo.addColorStop(0, haloColor);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();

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
          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          ctx.fillRect(-6, -2.5, 12, 2);
        } else if (tr.kind === 'fish') {
          const fGrad = ctx.createLinearGradient(-12, -6, 14, 6);
          fGrad.addColorStop(0, '#a5f3fc');
          fGrad.addColorStop(1, '#0284c7');
          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, 11.5, 6.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(9, 0);
          ctx.lineTo(17, -6.5);
          ctx.lineTo(17, 6.5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(-6, -1.2, 1.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (tr.kind === 'shield') {
          ctx.fillStyle = '#10b981';
          ctx.strokeStyle = '#a7f3d0';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 13px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🛡', 0, 1);
        } else if (tr.kind === 'magnet') {
          ctx.fillStyle = '#8b5cf6';
          ctx.strokeStyle = '#ddd6fe';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 13px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🧲', 0, 1);
        } else {
          ctx.fillStyle = '#f59e0b';
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#0b1b3a';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('2x', 0, 1);
        }
        ctx.restore();
      }

      // Draw animated Obstacles (2.5D shading)
      for (const ob of st.obstacles) {
        ctx.save();
        ctx.translate(ob.x, ob.y);
        if (ob.kind === 'puddle') {
          ctx.fillStyle = '#451a03';
          ctx.strokeStyle = 'rgba(251,146,60,0.45)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 4, ob.w / 2, ob.h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#92400e';
          ctx.beginPath();
          ctx.ellipse(-7, 1, ob.w / 3, ob.h / 4, 0, 0, Math.PI * 2);
          ctx.fill();
          const bSize = 3 + Math.abs(Math.sin(ob.phase)) * 4;
          ctx.fillStyle = '#d97706';
          ctx.beginPath();
          ctx.arc(10, -2 - bSize * 0.4, bSize, 0, Math.PI * 2);
          ctx.fill();
        } else if (ob.kind === 'monster') {
          ctx.strokeStyle = '#7e22ce';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          for (let k = -1; k <= 1; k++) {
            ctx.beginPath();
            ctx.moveTo(k * 9, 14);
            ctx.quadraticCurveTo(
              k * 12 + Math.sin(ob.phase + k) * 6,
              22,
              k * 14,
              26 + Math.cos(ob.phase + k) * 4
            );
            ctx.stroke();
          }
          const mGrad = ctx.createRadialGradient(-6, -7, 4, 0, 0, 24);
          mGrad.addColorStop(0, '#a855f7');
          mGrad.addColorStop(0.65, '#581c87');
          mGrad.addColorStop(1, '#3b0764');
          ctx.fillStyle = mGrad;
          ctx.strokeStyle = '#e9d5ff';
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.ellipse(0, 0, 21 + Math.sin(ob.phase * 2) * 1.6, 19 - Math.sin(ob.phase * 2) * 1.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(-6, -4, 4.2, 0, Math.PI * 2);
          ctx.arc(6, -4, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(-7.5, -4, 1.9, 0, Math.PI * 2);
          ctx.arc(4.5, -4, 1.9, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Iridescent soap foam tower
          const fGrad = ctx.createLinearGradient(-16, -24, 18, 22);
          fGrad.addColorStop(0, '#ffffff');
          fGrad.addColorStop(0.55, '#bae6fd');
          fGrad.addColorStop(1, '#94a3b8');
          ctx.fillStyle = fGrad;
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 12, 18, 0, Math.PI * 2);
          ctx.arc(-8, -4, 14, 0, Math.PI * 2);
          ctx.arc(8, -6, 13, 0, Math.PI * 2);
          ctx.arc(0, -18, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.beginPath();
          ctx.arc(-5, -21, 3.8, 0, Math.PI * 2);
          ctx.arc(6, -9, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw Boss ("Rei Embaraço Cósmico") with royal aura & attack telegraph
      if (st.boss.active) {
        ctx.save();
        ctx.translate(st.boss.x, st.boss.y);
        const pulse = 1 + Math.sin(st.t * 6) * 0.04;
        ctx.scale(pulse, pulse);

        const bAura = ctx.createRadialGradient(0, 0, 24, 0, 0, 84);
        bAura.addColorStop(0, 'rgba(232,121,249,0.34)');
        bAura.addColorStop(1, 'rgba(88,28,135,0)');
        ctx.fillStyle = bAura;
        ctx.beginPath();
        ctx.arc(0, 0, 84, 0, Math.PI * 2);
        ctx.fill();

        if (st.boss.telegraph > 0) {
          ctx.strokeStyle = `rgba(250, 204, 21, ${0.42 + st.boss.telegraph * 0.58})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(-42, 0, 10 + st.boss.telegraph * 14, 0, Math.PI * 2);
          ctx.stroke();
        }

        const bossFill = ctx.createRadialGradient(-12, -16, 10, 0, 0, 56);
        bossFill.addColorStop(0, '#a21caf');
        bossFill.addColorStop(0.6, '#581c87');
        bossFill.addColorStop(1, '#2e1065');
        ctx.fillStyle = bossFill;
        ctx.strokeStyle = st.boss.telegraph > 0.3 ? '#facc15' : '#e879f9';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, 48, 0, Math.PI * 2);
        ctx.arc(-34, 12, 28, 0, Math.PI * 2);
        ctx.arc(34, 10, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Boss crown
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-22, -40);
        ctx.lineTo(-16, -60);
        ctx.lineTo(-4, -46);
        ctx.lineTo(0, -64);
        ctx.lineTo(8, -46);
        ctx.lineTo(18, -60);
        ctx.lineTo(22, -40);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(-14, -8, 8.5, 0, Math.PI * 2);
        ctx.arc(14, -8, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-16, -8, 4, 0, Math.PI * 2);
        ctx.arc(12, -8, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-24, -20);
        ctx.lineTo(-6, -15);
        ctx.moveTo(24, -20);
        ctx.lineTo(6, -15);
        ctx.stroke();
        ctx.restore();
      }

      // Draw Jetpack Ribbon Trail (Jetpack Joyride feel)
      if (st.jetTrail.length > 1) {
        for (let i = 1; i < st.jetTrail.length; i++) {
          const prev = st.jetTrail[i - 1];
          const cur = st.jetTrail[i];
          const ratio = Math.max(0, cur.life / 0.34);
          ctx.strokeStyle = cur.dashing
            ? `rgba(34, 211, 238, ${ratio * 0.72})`
            : `rgba(251, 191, 36, ${ratio * 0.56})`;
          ctx.lineWidth = 2 + ratio * (cur.dashing ? 11 : 7);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(cur.x, cur.y);
          ctx.stroke();
        }
      }

      // Draw Ozone Bubbles
      for (const b of st.bubbles) {
        ctx.fillStyle = 'rgba(103, 232, 249, 0.52)';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.27, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Player Hero with WCAG 2.3.1 soft translucent invulnerability (no harsh strobing)
      const readyY = PLAYER_REST_Y - 18 + Math.sin(st.t * 3.5) * 9;
      const glidingVisual = st.phase === 'playing' && st.jumpHeld && st.playerVy > 0 && !st.onGround;
      ctx.save();
      if (st.invuln > 0) {
        ctx.globalAlpha = 0.58 + Math.sin(st.t * 9) * 0.16;
      }
      drawPetHero(
        ctx,
        avatarRef.current,
        PLAYER_X,
        st.phase === 'ready' ? readyY : st.playerY,
        st.t,
        st.phase === 'ready' ? st.t * 9 : st.walkPhase,
        st.phase === 'ready' ? Math.cos(st.t * 3.5) * 40 : st.playerVy,
        st.phase === 'ready' ? avatarRef.current.silhouette !== 'cockatiel' : st.onGround,
        st.shield,
        st.dashTimer > 0,
        glidingVisual,
        st.crouchHeld,
        st.landSquash,
        st.happyTimer
      );
      ctx.restore();

      // Draw Particles & shockwave rings
      for (const p of st.particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        if (p.ring) {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.5 * alpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Floating Score/Combo Texts
      for (const ft of st.floatingTexts) {
        const alpha = Math.max(0, ft.life / ft.maxLife);
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${Math.round(15 * (ft.scale || 1))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.8)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore(); // end camera shake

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
          mode: modeRef.current,
          score: st.score,
          distance: Math.floor(st.distance),
          lives: st.lives,
          maxLives: st.maxLives,
          shield: st.shield,
          magnetTimer: st.magnetTimer,
          doubleTimer: st.doubleTimer,
          dashCooldown: st.dashCooldown,
          dashMaxCooldown: avatarRef.current.power === 'comet_dash' ? 1.1 : 2.1,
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
          comboTimer: st.comboTimer,
          gliding: st.jumpHeld && st.playerVy > 0 && !st.onGround,
          crouching: st.crouchHeld && st.onGround,
          lastAnnouncement: st.lastAnnouncement,
        });
      }
    };

    const startLoop = () => {
      if (rafId || !isVisible || !isTabVisible) return;
      last = performance.now();
      const step = (now: number) => {
        if (!isVisible || !isTabVisible) {
          rafId = 0;
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        drawFrame(dt);
        rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const handleAutoPause = () => {
      if (engineRef.current.phase === 'playing') {
        engineRef.current.phase = 'paused';
        setHud((prev) => ({ ...prev, phase: 'paused' }));
      }
    };

    // contentvisibilityautostatechange (primary) + IntersectionObserver fallback
    const onCvState = (event: Event) => {
      const skipped = Boolean((event as Event & { skipped?: boolean }).skipped);
      isVisible = !skipped;
      if (skipped) {
        handleAutoPause();
        stopLoop();
      } else {
        startLoop();
      }
    };
    shellEl.addEventListener('contentvisibilityautostatechange', onCvState);

    let observer: IntersectionObserver | null = null;
    if (!('contentVisibility' in document.documentElement.style)) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          isVisible = Boolean(entry?.isIntersecting);
          if (!isVisible) {
            handleAutoPause();
            stopLoop();
          } else {
            startLoop();
          }
        },
        { rootMargin: '180px' }
      );
      observer.observe(shellEl);
    }

    const onVisibilityChange = () => {
      isTabVisible = document.visibilityState === 'visible';
      if (!isTabVisible) {
        handleAutoPause();
        stopLoop();
      } else {
        startLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    startLoop();

    return () => {
      stopLoop();
      shellEl.removeEventListener('contentvisibilityautostatechange', onCvState);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [executeJump, fireBubble, playSfx]);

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
    { label: 'Derrotar o Rei Embaraço', cur: Math.min(1, hud.bossDefeated), max: 1 },
  ];

  const dashReadyPct =
    hud.dashCooldown <= 0
      ? 100
      : Math.max(0, Math.round((1 - hud.dashCooldown / Math.max(0.1, hud.dashMaxCooldown)) * 100));

  return (
    <div ref={shellRef} className="arcade-shell">
      <div className="sr-only" aria-live="polite">
        {hud.lastAnnouncement}
      </div>

      {/* Mode Selector & Quick Toggles */}
      <div className="arcade-topbar">
        <div className="arcade-mode-pills" role="group" aria-label="Modo de jogo">
          {(Object.keys(MODE_CONFIG) as GameMode[]).map((mKey) => {
            const cfg = MODE_CONFIG[mKey];
            const active = mode === mKey;
            return (
              <button
                key={mKey}
                type="button"
                className={`arcade-mode-pill ${active ? 'arcade-mode-pill--active' : ''}`}
                disabled={hud.phase === 'playing'}
                onClick={() => selectMode(mKey)}
              >
                <span>{cfg.label}</span>
                <small>{cfg.badge}</small>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className={`btn btn--sm ${autoBubble ? 'btn--primary' : 'btn--secondary'}`}
            aria-pressed={autoBubble}
            onClick={() => setAutoBubble((v) => !v)}
          >
            🫧 Auto-Bolha: {autoBubble ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Ligar som do jogo' : 'Desligar som do jogo'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          {hud.phase === 'playing' || hud.phase === 'paused' ? (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={togglePause}
              aria-label={hud.phase === 'paused' ? 'Retomar jogo' : 'Pausar jogo'}
            >
              {hud.phase === 'paused' ? <Play size={15} /> : <Pause size={15} />}
              {hud.phase === 'paused' ? 'Retomar' : 'Pausa'}
            </button>
          ) : null}
        </div>
      </div>

      {/* Canvas Container */}
      <div className="arcade-canvas-wrap">
        <canvas
          ref={canvasRef}
          className="arcade-canvas"
          role="img"
          aria-label={`Jogo SpacePet Odyssey com ${petName || 'seu pet'}. Pontuação: ${hud.score}. Distância: ${hud.distance} metros. Vidas: ${hud.lives}.`}
          onPointerDown={(e) => {
            if (hud.phase !== 'playing') return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / rect.width;
            if (relX < 0.5) pressJump();
            else triggerAction();
          }}
          onPointerUp={releaseJump}
          onPointerLeave={releaseJump}
          onPointerCancel={releaseJump}
        />

        {/* HUD (visible during gameplay, pause & gameover for clean title screen) */}
        {hud.phase !== 'ready' ? (
          <div className="arcade-hud">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span className="arcade-hud__pill" style={{ color: '#fde047' }}>⭐ {hud.score} pts</span>
              <span className="arcade-hud__pill">🚀 {hud.distance} m</span>
              <span className="arcade-hud__pill">
                {'❤️'.repeat(Math.max(0, hud.lives))}
                {hud.shield ? ' 🛡' : ''}
              </span>
              {hud.combo >= 2 ? (
                <span className="arcade-hud__pill arcade-hud__pill--combo">
                  🔥 x{hud.combo}
                </span>
              ) : null}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span className="arcade-hud__pill">{hud.biome}</span>
              {hud.doubleTimer > 0 ? <span className="arcade-hud__pill">2x {Math.ceil(hud.doubleTimer)}s</span> : null}
              {hud.magnetTimer > 0 ? <span className="arcade-hud__pill">🧲 {Math.ceil(hud.magnetTimer)}s</span> : null}
            </div>
          </div>
        ) : null}

        {/* Orbit Progress Bar toward next Boss */}
        {hud.phase === 'playing' && !hud.bossActive ? (
          <div className="arcade-orbit-bar" aria-hidden="true">
            <span className="arcade-orbit-bar__label">
              Órbita do Chefe · {Math.min(560, hud.distance % 560)}/560m 👑
            </span>
            <div className="arcade-orbit-bar__track">
              <div
                className="arcade-orbit-bar__fill"
                style={{ width: `${Math.min(100, Math.round(((hud.distance % 560) / 560) * 100))}%` }}
              />
            </div>
          </div>
        ) : null}

        {/* Combo decay strip */}
        {hud.phase === 'playing' && hud.combo >= 2 ? (
          <div className="arcade-combo-bar" aria-hidden="true">
            <div
              className="arcade-combo-bar__fill"
              style={{ width: `${Math.min(100, Math.round((hud.comboTimer / COMBO_DECAY_TIME) * 100))}%` }}
            />
          </div>
        ) : null}

        {/* Boss HP bar */}
        {hud.bossActive && hud.phase === 'playing' ? (
          <div className="arcade-boss-bar">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', fontWeight: 800 }}>
              <span>👑 Rei Embaraço Cósmico</span>
              <span>{hud.bossHp}/{hud.bossMaxHp}</span>
            </div>
            <div className="arcade-boss-bar__track">
              <div
                className="arcade-boss-bar__fill"
                style={{ width: `${Math.max(0, Math.round((hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100))}%` }}
              />
            </div>
          </div>
        ) : null}

        {/* Ready Overlay — Spotlight Launch Card (leaves hero visible on left on desktop!) */}
        {hud.phase === 'ready' ? (() => {
          const activeSil =
            SILHOUETTE_OPTIONS.find((s) => s.id === avatar.silhouette) || SILHOUETTE_OPTIONS[0];
          const heroDisplayName = (petName || activeSil.heroName).trim();
          return (
            <div className="arcade-overlay arcade-overlay--spotlight">
              <div className="arcade-launch-card">
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className="badge badge--cyan" style={{ background: 'rgba(34,211,238,0.2)', color: '#67e8f9' }}>
                    <Sparkles size={12} /> SpacePet Odyssey
                  </span>
                  <span className="hero-callsign-pill">{activeSil.callsign}</span>
                </div>
                <h2 style={{ fontSize: 'clamp(1.12rem, 2.8vw, 1.72rem)', color: '#fff', lineHeight: 1.15 }}>
                  Missão de {heroDisplayName}
                </h2>
                <p className="arcade-overlay__desc" style={{ fontSize: '0.84rem', color: '#bae6fd', margin: 0 }}>
                  Galope, voe com jetpack, segure para <strong>planar</strong>, mergulhe para
                  desviar e purifique os nós do Rei Embaraço!
                </p>
                <div className="arcade-overlay__actions">
                  <button type="button" id="btn-start-arcade" className="btn btn--primary btn--sm" onClick={resetAndStart}>
                    <Play size={16} /> Decolar Agora!
                  </button>
                  {onOpenAvatarBuilder ? (
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      style={{
                        background: 'rgba(255,255,255,0.12)',
                        color: '#fff',
                        borderColor: 'rgba(255,255,255,0.24)',
                      }}
                      onClick={onOpenAvatarBuilder}
                    >
                      Trocar Herói
                    </button>
                  ) : null}
                </div>
                <span className="arcade-overlay__hint" style={{ fontSize: '0.71rem', color: '#cbd5e1' }}>
                  Espaço/↑ = Pular e Planar · ↓ = Agachar · X/→ = Bolha &amp; Turbo · P = Pausa
                </span>
              </div>
            </div>
          );
        })() : null}

        {/* Paused Overlay */}
        {hud.phase === 'paused' ? (
          <div className="arcade-overlay">
            <Pause size={30} color="#67e8f9" />
            <h2 style={{ fontSize: '1.5rem', color: '#fff' }}>Jogo Pausado</h2>
            <p style={{ fontSize: '0.86rem', color: '#bae6fd' }}>
              {hud.score} pts · {hud.distance} m · {hud.questsDone}/4 missões
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button type="button" className="btn btn--primary" onClick={togglePause}>
                <Play size={16} /> Continuar
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.24)' }}
                onClick={resetAndStart}
              >
                <RotateCcw size={16} /> Reiniciar
              </button>
            </div>
          </div>
        ) : null}

        {/* Game Over Overlay with Medal & New Record celebration */}
        {hud.phase === 'gameover' ? (() => {
          const medal = getMedal(hud.score);
          const isNewBest = hud.score > 0 && hud.score >= hud.bestLocal;
          return (
            <div className="arcade-overlay">
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
                <span className="arcade-medal-pill" style={{ color: medal.color }}>
                  <span aria-hidden="true">{medal.emoji}</span>
                  <span>{medal.label}</span>
                </span>
                {isNewBest ? (
                  <span className="badge badge--mint">🎉 Novo Recorde!</span>
                ) : null}
              </div>
              <h2 style={{ fontSize: 'clamp(1.2rem, 3vw, 1.65rem)', color: '#fff' }}>
                {hud.score} pts · {hud.distance} m
              </h2>
              <p style={{ fontSize: '0.84rem', color: '#bae6fd', margin: 0 }}>
                {getRank(hud.score)} · {hud.treats} petiscos · {hud.questsDone}/4 missões
              </p>
              <div className="arcade-overlay__actions">
                <button type="button" className="btn btn--primary btn--sm" onClick={resetAndStart}>
                  <RotateCcw size={16} /> Jogar Novamente
                </button>
                {!scoreSaved && hud.score >= 20 ? (
                  <button
                    type="button"
                    className="btn btn--whatsapp btn--sm"
                    disabled={savingScore}
                    onClick={() => void handleSaveScore()}
                  >
                    <Trophy size={15} />
                    {savingScore ? 'Publicando...' : 'Publicar no Ranking'}
                  </button>
                ) : scoreSaved ? (
                  <span className="badge badge--mint">Salvo no Ranking!</span>
                ) : null}
              </div>
            </div>
          );
        })() : null}
      </div>

      {/* Tactile 3-Button Mobile Arcade Pad */}
      <div className="arcade-touch-controls arcade-touch-controls--triple">
        <button
          type="button"
          className="arcade-touch-btn arcade-touch-btn--jump"
          onPointerDown={(e) => {
            e.preventDefault();
            pressJump();
          }}
          onPointerUp={releaseJump}
          onPointerLeave={releaseJump}
          onPointerCancel={releaseJump}
        >
          <ArrowUp size={18} />
          <span>PULAR / PLANAR</span>
        </button>

        <button
          type="button"
          className="arcade-touch-btn arcade-touch-btn--dive"
          onPointerDown={(e) => {
            e.preventDefault();
            pressCrouch();
          }}
          onPointerUp={releaseCrouch}
          onPointerLeave={releaseCrouch}
          onPointerCancel={releaseCrouch}
        >
          <ArrowDown size={18} />
          <span>AGACHAR</span>
        </button>

        <button
          type="button"
          className="arcade-touch-btn arcade-touch-btn--action"
          onPointerDown={(e) => {
            e.preventDefault();
            triggerAction();
          }}
        >
          <span className="arcade-touch-btn__charge" style={{ width: `${dashReadyPct}%` }} aria-hidden="true" />
          <Zap size={18} style={{ position: 'relative', zIndex: 1 }} />
          <span style={{ position: 'relative', zIndex: 1 }}>
            {dashReadyPct === 100 ? 'BOLHA & TURBO' : `BOLHA (${dashReadyPct}%)`}
          </span>
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span>
            <Shield size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />
            Patente: <strong>{getRank(hud.score)}</strong>
          </span>
          <span>Combo: <strong>x{Math.max(1, hud.combo)}</strong></span>
          <span>Recorde local: <strong>{hud.bestLocal} pts</strong></span>
        </div>
        <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
          Dica: segure <strong>PULAR</strong> no ar para planar!
        </span>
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
                  <span>{done ? '✅ ' : ''}{q.label}</span>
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

      {/* Hall da Fama & Ranking Galáctico SpacePet */}
      <section className="surface-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <h3 style={{ fontSize: '1.02rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Trophy size={18} color="var(--brand-amber)" /> Hall da Fama SpacePet
          </h3>
          <span className="badge badge--neutral">
            {leaderboard.length > 0 ? `Top ${leaderboard.length} Real` : 'Metas do Esquadrão'}
          </span>
        </div>
        {(() => {
          type DisplayRow = ArcadeHighscore & { isBenchmark?: boolean; callsign?: string };
          const rows: DisplayRow[] =
            leaderboard.length >= 3
              ? leaderboard.slice(0, 10)
              : [...leaderboard, ...SQUAD_BENCHMARK_SCORES]
                  .sort((a, b) => b.score - a.score)
                  .slice(0, 10);
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {leaderboard.length === 0 ? (
                <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginBottom: 2 }}>
                  Supere as metas oficiais do <strong>Esquadrão SpacePet</strong> e coloque o nome
                  do seu pet no topo da galáxia!
                </p>
              ) : null}
              {rows.map((row, idx) => (
                <div
                  key={row.id}
                  className={`leaderboard-row leaderboard-row--avatar ${
                    row.isBenchmark ? 'leaderboard-row--benchmark' : idx < 3 ? 'leaderboard-row--top' : ''
                  }`}
                >
                  <strong style={{ textAlign: 'center' }}>
                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`}
                  </strong>
                  <div className="leaderboard-row__avatar">
                    <PetAvatarSvg config={row.avatarConfig} size={34} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <strong>{row.petName}</strong>
                    {row.isBenchmark ? (
                      <span className="leaderboard-badge-meta">Meta SpacePet</span>
                    ) : null}{' '}
                    <span style={{ color: 'var(--ink-muted)', fontSize: '0.8rem', display: 'inline-block' }}>
                      {row.callsign ? `${row.callsign} · ` : ''}({row.petBreed}) · {row.distanceM} m
                    </span>
                  </div>
                  <strong className="tabular" style={{ color: 'var(--brand-primary)' }}>
                    {row.score} pts
                  </strong>
                </div>
              ))}
            </div>
          );
        })()}
      </section>
    </div>
  );
}
