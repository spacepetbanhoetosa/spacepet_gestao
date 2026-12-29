import React, { useId, useMemo, useState } from 'react';
import { Check, Play, Rocket, Shuffle, Sparkles } from 'lucide-react';
import {
  ACCESSORY_OPTIONS,
  AVATAR_PRESETS,
  COAT_PALETTE,
  HELMET_OPTIONS,
  PATTERN_OPTIONS,
  POWER_OPTIONS,
  SILHOUETTE_OPTIONS,
  type AvatarCategory,
  type AvatarPreset,
  type PetAvatarConfig,
} from '../../shared/avatar';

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

export function PetAvatarSvg({
  config,
  size = 140,
  animated = false,
  motionMode = 'idle',
  className = '',
  title,
}: {
  config: PetAvatarConfig;
  size?: number;
  animated?: boolean;
  motionMode?: 'idle' | 'run';
  className?: string;
  title?: string;
}) {
  const rawUid = useId();
  const uid = rawUid.replace(/:/g, '');
  const luma = useMemo(() => getLuma(config.coatColor), [config.coatColor]);
  const isDark = luma < 92;
  const isVeryLight = luma > 212;
  const darkCoat = useMemo(
    () => (isDark ? shadeHex(config.coatColor, 1.48) : shadeHex(config.coatColor, 0.72)),
    [config.coatColor, isDark]
  );
  const shadowCoat = useMemo(() => shadeHex(config.coatColor, 0.8), [config.coatColor]);
  const accentCoat = useMemo(
    () => (isVeryLight ? '#CBD5E1' : '#FFF8EE'),
    [isVeryLight]
  );
  const spotColor = useMemo(
    () => (isDark ? '#E2E8F0' : isVeryLight ? '#1E293B' : shadeHex(config.coatColor, 0.55)),
    [config.coatColor, isDark, isVeryLight]
  );
  const stroke = isDark ? '#0B1220' : '#334155';

  const isRunning = animated && motionMode === 'run';
  const s = config.silhouette;
  const isBird = s === 'cockatiel';
  const isBunny = s === 'bunny';
  const isHamster = s === 'hamster';
  const isDachshund = s === 'dog_dachshund';
  const isCurly = s === 'dog_curly';
  const isPug = s === 'dog_pug';
  const isPersian = s === 'cat_persian';
  const isCat = s === 'cat' || isPersian;

  // Center coordinates for 3/4 natural animal silhouette
  const headX = isDachshund ? 90 : isBird ? 78 : isHamster ? 77 : 80;
  const headY = isDachshund ? 62 : isBird ? 51 : isHamster ? 61 : isBunny ? 60 : 54;
  const headRx = isPug ? 26 : isPersian ? 25 : isHamster ? 25 : isBird ? 18 : isBunny ? 21 : 23;
  const headRy = isPug ? 22 : isPersian ? 22 : isHamster ? 22 : isBird ? 19 : isBunny ? 20 : 21;

  const bodyX = isDachshund ? 56 : isBird ? 62 : isHamster ? 64 : 60;
  const bodyY = isDachshund ? 89 : isBird ? 83 : isHamster ? 89 : 88;
  const bodyRx = isDachshund ? 36 : isBird ? 20 : isHamster ? 28 : isPersian ? 28 : 26;
  const bodyRy = isDachshund ? 15 : isBird ? 24 : isHamster ? 22 : isPersian ? 21 : 19;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      fill="none"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={`pet-avatar-svg ${animated ? (isRunning ? 'avatar-run-body' : 'avatar-float') : ''} ${className}`.trim()}
    >
      <defs>
        <radialGradient id={`${uid}-sheen`} cx="38%" cy="24%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0.22" />
        </radialGradient>
        <linearGradient id={`${uid}-visor`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#A5F3FC" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#0284C7" stopOpacity="0.35" />
        </linearGradient>
      </defs>

      {/* Argan Shield Aura */}
      {config.power === 'shield_argan' ? (
        <circle
          cx="70"
          cy="72"
          r="63"
          stroke="#34D399"
          strokeWidth="2"
          strokeDasharray="6 6"
          opacity="0.7"
        />
      ) : null}

      {/* Ground shadow */}
      <ellipse
        cx="68"
        cy={isRunning ? '126' : '125'}
        rx={isDachshund ? '40' : '30'}
        ry="5.5"
        fill="rgba(2, 6, 23, 0.28)"
      />

      {/* Hero Cape behind body */}
      {config.accessory === 'hero_cape' ? (
        <path
          className={animated ? 'avatar-cape' : undefined}
          d={
            isBird
              ? 'M56 64 C28 68, 12 86, 10 100 C28 96, 46 92, 62 94 Z'
              : 'M72 68 C42 66, 18 76, 12 96 C30 94, 48 92, 66 96 Z'
          }
          fill="#E11D48"
          stroke="#9F1239"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      ) : null}

      {/* Tail by species */}
      {isBird ? (
        <g className={animated ? 'avatar-tail' : undefined} style={{ transformOrigin: '52px 98px' }}>
          <path
            d="M52 96 L18 118 L26 123 L56 104 Z"
            fill={shadowCoat}
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M50 93 L14 109 L22 114 L54 99 Z"
            fill={config.coatColor}
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </g>
      ) : isBunny ? (
        <circle
          className={animated ? 'avatar-tail' : undefined}
          style={{ transformOrigin: '36px 92px' }}
          cx="34"
          cy="92"
          r="9"
          fill="#FFFFFF"
          stroke={stroke}
          strokeWidth="1.8"
        />
      ) : isHamster ? (
        <circle
          cx="36"
          cy="96"
          r="5"
          fill={accentCoat}
          stroke={stroke}
          strokeWidth="1.5"
        />
      ) : isCurly ? (
        <g className={animated ? 'avatar-tail' : undefined} style={{ transformOrigin: '36px 86px' }}>
          <path d="M36 88 Q27 77 25 71" stroke={darkCoat} strokeWidth="5" strokeLinecap="round" />
          <circle cx="24" cy="68" r="9.5" fill={config.coatColor} stroke={stroke} strokeWidth="1.8" />
          <circle cx="29" cy="64" r="5" fill={config.coatColor} />
        </g>
      ) : isPersian ? (
        <path
          className={animated ? 'avatar-tail' : undefined}
          style={{ transformOrigin: '35px 88px' }}
          d="M37 92 C14 86, 10 56, 26 48 C34 44, 38 56, 30 66 C26 72, 34 80, 42 84 Z"
          fill={darkCoat}
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      ) : isCat ? (
        <path
          className={animated ? 'avatar-tail' : undefined}
          style={{ transformOrigin: '38px 88px' }}
          d="M39 90 C18 86, 15 62, 26 48 C31 42, 36 46, 32 54"
          stroke={darkCoat}
          strokeWidth="7.5"
          strokeLinecap="round"
          fill="none"
        />
      ) : isPug ? (
        <path
          className={animated ? 'avatar-tail' : undefined}
          style={{ transformOrigin: '36px 82px' }}
          d="M38 86 C26 84, 24 68, 35 67 C42 66, 42 75, 36 77"
          stroke={darkCoat}
          strokeWidth="6.5"
          strokeLinecap="round"
          fill="none"
        />
      ) : s === 'dog_pointy' ? (
        <path
          className={animated ? 'avatar-tail' : undefined}
          style={{ transformOrigin: '37px 86px' }}
          d="M39 90 C18 82, 16 56, 34 52 C42 50, 44 62, 36 68"
          fill={config.coatColor}
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ) : (
        <path
          className={animated ? 'avatar-tail' : undefined}
          style={{ transformOrigin: '36px 86px' }}
          d="M38 88 C20 80, 18 64, 29 58"
          stroke={darkCoat}
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
        />
      )}

      {/* Far-side legs (behind torso) */}
      {isBird ? (
        <g stroke="#EA580C" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M58 105 L56 121 L63 121 M56 121 L52 121" />
          <path d="M68 105 L68 121 L75 121 M68 121 L64 121" />
        </g>
      ) : (
        <g>
          {/* Far hind leg */}
          <g className={isRunning ? 'avatar-leg-b' : undefined} style={{ transformOrigin: `${bodyX - bodyRx * 0.5}px ${bodyY + 4}px` }}>
            <path
              d={
                isDachshund
                  ? `M${bodyX - 24} ${bodyY + 4} L${bodyX - 27} 118 L${bodyX - 18} 118`
                  : isBunny
                    ? `M${bodyX - 16} ${bodyY + 6} Q${bodyX - 25} 112 ${bodyX - 10} 118 L${bodyX + 2} 118`
                    : isHamster
                      ? `M${bodyX - 14} ${bodyY + 12} L${bodyX - 15} 118`
                      : `M${bodyX - 16} ${bodyY + 5} L${bodyX - 20} 116 L${bodyX - 11} 116`
              }
              stroke={shadowCoat}
              strokeWidth={isHamster ? 8 : isDachshund ? 9 : 11}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          {/* Far front leg */}
          <g className={isRunning ? 'avatar-leg-d' : undefined} style={{ transformOrigin: `${bodyX + bodyRx * 0.52}px ${bodyY + 4}px` }}>
            <path
              d={
                isDachshund
                  ? `M${bodyX + 22} ${bodyY + 4} L${bodyX + 24} 118 L${bodyX + 31} 118`
                  : isHamster
                    ? `M${bodyX + 16} ${bodyY + 11} L${bodyX + 18} 117`
                    : `M${bodyX + 16} ${bodyY + 4} L${bodyX + 19} 116 L${bodyX + 27} 116`
              }
              stroke={shadowCoat}
              strokeWidth={isHamster ? 7.5 : isDachshund ? 8.5 : 10}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
      )}

      {/* Organic Animal Torso */}
      <ellipse
        cx={bodyX}
        cy={bodyY}
        rx={bodyRx}
        ry={bodyRy}
        fill={config.coatColor}
        stroke={stroke}
        strokeWidth="2"
      />
      <ellipse
        cx={bodyX}
        cy={bodyY}
        rx={bodyRx - 1}
        ry={bodyRy - 1}
        fill={`url(#${uid}-sheen)`}
        pointerEvents="none"
      />

      {/* Torso fur patterns */}
      {config.pattern === 'white_chest' || config.pattern === 'bicolor' ? (
        <ellipse
          cx={bodyX + bodyRx * 0.55}
          cy={bodyY + 2}
          rx={isBird ? 13 : isDachshund ? 12 : 13}
          ry={isBird ? 17 : 12}
          fill="#FFFFFF"
          opacity="0.92"
        />
      ) : null}
      {config.pattern === 'bicolor' ? (
        <path
          d={`M${bodyX - bodyRx * 0.85} ${bodyY + 2} Q${bodyX} ${bodyY + bodyRy * 1.15} ${bodyX + bodyRx * 0.82} ${bodyY + 3} L${bodyX + bodyRx * 0.6} ${bodyY + bodyRy * 0.82} Q${bodyX} ${bodyY + bodyRy * 1.08} ${bodyX - bodyRx * 0.72} ${bodyY + bodyRy * 0.72} Z`}
          fill="#FFFFFF"
          opacity="0.88"
        />
      ) : null}
      {config.pattern === 'stripes' ? (
        <g fill={spotColor} opacity="0.48">
          <rect x={bodyX - 18} y={bodyY - bodyRy + 3} width="5" height="14" rx="2.5" transform={`rotate(8 ${bodyX - 18} ${bodyY - 12})`} />
          <rect x={bodyX - 7} y={bodyY - bodyRy + 2} width="5" height="16" rx="2.5" transform={`rotate(6 ${bodyX - 7} ${bodyY - 12})`} />
          <rect x={bodyX + 4} y={bodyY - bodyRy + 4} width="5" height="14" rx="2.5" transform={`rotate(5 ${bodyX + 4} ${bodyY - 12})`} />
        </g>
      ) : null}
      {config.pattern === 'spots' ? (
        <g fill={spotColor} opacity="0.72">
          <circle cx={bodyX - 16} cy={bodyY - 4} r="4.5" />
          <circle cx={bodyX - 4} cy={bodyY + 6} r="3.6" />
          <circle cx={bodyX + 8} cy={bodyY - 6} r="3.8" />
          <circle cx={bodyX - 10} cy={bodyY + 9} r="2.6" />
        </g>
      ) : null}

      {/* Persian fluffy chest ruff */}
      {isPersian ? (
        <path
          d="M66 68 Q78 86 96 72 Q98 88 80 96 Q62 94 60 76 Z"
          fill="#FFFFFF"
          stroke={stroke}
          strokeWidth="1.4"
          opacity="0.95"
        />
      ) : null}

      {/* Curly poodle chest puff */}
      {isCurly ? (
        <g fill={config.coatColor} stroke={stroke} strokeWidth="1.4">
          <circle cx="72" cy="77" r="9" />
          <circle cx="80" cy="81" r="8" />
          <circle cx="64" cy="82" r="7.5" />
        </g>
      ) : null}

      {/* SpaceJetpack & Ergonomic Harness Saddle (keeps fur visible!) */}
      <g>
        {/* Saddle strap */}
        <path
          d={
            isBird
              ? 'M52 74 Q64 80 76 74'
              : `M${bodyX - 4} ${bodyY - bodyRy} L${bodyX - 10} ${bodyY + bodyRy - 2}`
          }
          stroke="#0EA5E9"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d={
            isBird
              ? 'M56 76 Q66 88 76 76'
              : `M${bodyX - 14} ${bodyY - 2} Q${bodyX + 4} ${bodyY + 10} ${bodyX + bodyRx * 0.72} ${bodyY - 6}`
          }
          stroke="#1E293B"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        {/* Jetpack pod on back */}
        <rect
          x={isDachshund ? 40 : isBird ? 40 : 42}
          y={isBird ? 68 : 66}
          width="17"
          height="14"
          rx="6"
          fill="#38BDF8"
          stroke="#0369A1"
          strokeWidth="1.8"
        />
        <rect
          x={isDachshund ? 43 : isBird ? 43 : 45}
          y={isBird ? 71 : 69}
          width="11"
          height="4.5"
          rx="2.2"
          fill="#E0F2FE"
        />
        {animated ? (
          <path
            d={
              isRunning
                ? 'M42 73 L22 76 L42 79 Z'
                : 'M42 73 L30 75 L42 78 Z'
            }
            fill={isRunning ? '#22D3EE' : '#FBBF24'}
            opacity="0.92"
          >
            <animate
              attributeName="opacity"
              values="0.95;0.55;0.95"
              dur={isRunning ? '0.18s' : '0.45s'}
              repeatCount="indefinite"
            />
          </path>
        ) : null}
        {/* Chest badge */}
        <circle cx={isBird ? 70 : bodyX + 12} cy={isBird ? 86 : bodyY + 1} r="4.5" fill="#0B1B3A" stroke="#38BDF8" strokeWidth="1.2" />
        <circle cx={isBird ? 70 : bodyX + 12} cy={isBird ? 86 : bodyY + 1} r="1.9" fill="#22D3EE" />
      </g>

      {/* Near-side articulated limbs (or bird wing!) */}
      {isBird ? (
        <g
          className={animated ? 'avatar-wing' : undefined}
          style={{ transformOrigin: '60px 78px' }}
        >
          <path
            d="M58 74 C40 76, 30 92, 38 106 C56 104, 70 94, 72 80 Z"
            fill={isVeryLight ? '#E2E8F0' : shadeHex(config.coatColor, 0.86)}
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M42 96 Q54 92 65 84" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.72" />
        </g>
      ) : (
        <g>
          {/* Near hind leg */}
          <g className={isRunning ? 'avatar-leg-a' : undefined} style={{ transformOrigin: `${bodyX - bodyRx * 0.34}px ${bodyY + 4}px` }}>
            <path
              d={
                isDachshund
                  ? `M${bodyX - 15} ${bodyY + 4} L${bodyX - 14} 120 L${bodyX - 4} 120`
                  : isBunny
                    ? `M${bodyX - 10} ${bodyY + 6} Q${bodyX - 16} 114 ${bodyX - 2} 120 L${bodyX + 12} 120`
                    : isHamster
                      ? `M${bodyX - 8} ${bodyY + 12} L${bodyX - 7} 120 L${bodyX} 120`
                      : `M${bodyX - 9} ${bodyY + 5} L${bodyX - 11} 119 L${bodyX - 1} 119`
              }
              stroke={config.coatColor}
              strokeWidth={isHamster ? 8.5 : isDachshund ? 9.5 : 11.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={
                isDachshund
                  ? `M${bodyX - 15} ${bodyY + 4} L${bodyX - 14} 120 L${bodyX - 4} 120`
                  : isBunny
                    ? `M${bodyX - 10} ${bodyY + 6} Q${bodyX - 16} 114 ${bodyX - 2} 120 L${bodyX + 12} 120`
                    : isHamster
                      ? `M${bodyX - 8} ${bodyY + 12} L${bodyX - 7} 120 L${bodyX} 120`
                      : `M${bodyX - 9} ${bodyY + 5} L${bodyX - 11} 119 L${bodyX - 1} 119`
              }
              stroke={stroke}
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              opacity="0.35"
            />
            {isCurly ? (
              <circle cx={bodyX - 8} cy="112" r="7" fill={config.coatColor} stroke={stroke} strokeWidth="1.5" />
            ) : null}
          </g>

          {/* Near front leg */}
          <g className={isRunning ? 'avatar-leg-c' : undefined} style={{ transformOrigin: `${bodyX + bodyRx * 0.42}px ${bodyY + 4}px` }}>
            <path
              d={
                isDachshund
                  ? `M${bodyX + 14} ${bodyY + 5} L${bodyX + 16} 120 L${bodyX + 25} 120`
                  : isHamster
                    ? `M${bodyX + 11} ${bodyY + 10} L${bodyX + 13} 119 L${bodyX + 19} 119`
                    : `M${bodyX + 10} ${bodyY + 4} L${bodyX + 12} 119 L${bodyX + 22} 119`
              }
              stroke={config.coatColor}
              strokeWidth={isHamster ? 8 : isDachshund ? 9 : 10.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={
                isDachshund
                  ? `M${bodyX + 14} ${bodyY + 5} L${bodyX + 16} 120 L${bodyX + 25} 120`
                  : isHamster
                    ? `M${bodyX + 11} ${bodyY + 10} L${bodyX + 13} 119 L${bodyX + 19} 119`
                    : `M${bodyX + 10} ${bodyY + 4} L${bodyX + 12} 119 L${bodyX + 22} 119`
              }
              stroke={stroke}
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              opacity="0.35"
            />
            {isCurly ? (
              <circle cx={bodyX + 13} cy="112" r="6.5" fill={config.coatColor} stroke={stroke} strokeWidth="1.5" />
            ) : null}
          </g>
        </g>
      )}

      {/* Ears / Crest behind Head */}
      {s === 'dog_pointy' ? (
        <g>
          <path d={`M${headX - 16} ${headY - 8} L${headX - 24} ${headY - 34} L${headX - 3} ${headY - 17} Z`} fill={config.coatColor} stroke={stroke} strokeWidth="1.9" strokeLinejoin="round" />
          <path d={`M${headX - 14} ${headY - 11} L${headX - 19} ${headY - 26} L${headX - 7} ${headY - 16} Z`} fill="#FBCFE8" />
          <path d={`M${headX + 6} ${headY - 12} L${headX + 14} ${headY - 35} L${headX + 22} ${headY - 9} Z`} fill={config.coatColor} stroke={stroke} strokeWidth="1.9" strokeLinejoin="round" />
          <path d={`M${headX + 9} ${headY - 13} L${headX + 13} ${headY - 27} L${headX + 18} ${headY - 12} Z`} fill="#FBCFE8" />
        </g>
      ) : null}

      {isCat ? (
        <g>
          <path
            d={
              isPersian
                ? `M${headX - 18} ${headY - 8} L${headX - 22} ${headY - 25} L${headX - 6} ${headY - 16} Z`
                : `M${headX - 17} ${headY - 8} L${headX - 22} ${headY - 33} L${headX - 2} ${headY - 17} Z`
            }
            fill={config.coatColor}
            stroke={stroke}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d={
              isPersian
                ? `M${headX - 15} ${headY - 10} L${headX - 18} ${headY - 20} L${headX - 9} ${headY - 15} Z`
                : `M${headX - 14} ${headY - 11} L${headX - 18} ${headY - 26} L${headX - 6} ${headY - 16} Z`
            }
            fill="#F9A8D4"
          />
          <path
            d={
              isPersian
                ? `M${headX + 7} ${headY - 14} L${headX + 16} ${headY - 26} L${headX + 21} ${headY - 7} Z`
                : `M${headX + 6} ${headY - 14} L${headX + 18} ${headY - 34} L${headX + 22} ${headY - 8} Z`
            }
            fill={config.coatColor}
            stroke={stroke}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d={
              isPersian
                ? `M${headX + 10} ${headY - 14} L${headX + 15} ${headY - 21} L${headX + 18} ${headY - 10} Z`
                : `M${headX + 9} ${headY - 14} L${headX + 16} ${headY - 27} L${headX + 19} ${headY - 11} Z`
            }
            fill="#F9A8D4"
          />
        </g>
      ) : null}

      {isBunny ? (
        <g>
          <g className={animated ? 'avatar-ear-l' : undefined} style={{ transformOrigin: `${headX - 8}px ${headY - 12}px` }}>
            <path d={`M${headX - 12} ${headY - 12} C${headX - 24} ${headY - 38}, ${headX - 14} ${headY - 52}, ${headX - 4} ${headY - 46} C${headX + 2} ${headY - 42}, ${headX - 2} ${headY - 24}, ${headX - 2} ${headY - 14} Z`} fill={config.coatColor} stroke={stroke} strokeWidth="1.9" />
            <ellipse cx={headX - 10} cy={headY - 32} rx="4" ry="13" transform={`rotate(-10 ${headX - 10} ${headY - 32})`} fill="#FBCFE8" />
          </g>
          <g className={animated ? 'avatar-ear-r' : undefined} style={{ transformOrigin: `${headX + 4}px ${headY - 14}px` }}>
            <path d={`M${headX + 2} ${headY - 14} C${headX + 4} ${headY - 38}, ${headX + 18} ${headY - 48}, ${headX + 25} ${headY - 38} C${headX + 28} ${headY - 32}, ${headX + 16} ${headY - 18}, ${headX + 12} ${headY - 12} Z`} fill={config.coatColor} stroke={stroke} strokeWidth="1.9" />
            <ellipse cx={headX + 14} cy={headY - 30} rx="3.8" ry="11" transform={`rotate(24 ${headX + 14} ${headY - 30})`} fill="#FBCFE8" />
          </g>
        </g>
      ) : null}

      {isHamster ? (
        <g>
          <circle cx={headX - 17} cy={headY - 16} r="7.5" fill={config.coatColor} stroke={stroke} strokeWidth="1.8" />
          <circle cx={headX - 17} cy={headY - 16} r="4" fill="#FBCFE8" />
          <circle cx={headX + 13} cy={headY - 16} r="7.5" fill={config.coatColor} stroke={stroke} strokeWidth="1.8" />
          <circle cx={headX + 13} cy={headY - 16} r="4" fill="#FBCFE8" />
        </g>
      ) : null}

      {isBird ? (
        <g className={animated ? 'avatar-ear-l' : undefined} style={{ transformOrigin: `${headX - 2}px ${headY - 16}px` }}>
          <path d={`M${headX - 4} ${headY - 16} Q${headX - 14} ${headY - 40} ${headX - 26} ${headY - 36} Q${headX - 10} ${headY - 26} ${headX - 8} ${headY - 12} Z`} fill="#FACC15" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
          <path d={`M${headX + 2} ${headY - 18} Q${headX - 4} ${headY - 42} ${headX - 16} ${headY - 42} Q${headX - 2} ${headY - 30} ${headX - 2} ${headY - 14} Z`} fill="#FDE047" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
        </g>
      ) : null}

      {/* Head */}
      <ellipse
        cx={headX}
        cy={headY}
        rx={headRx}
        ry={headRy}
        fill={config.coatColor}
        stroke={stroke}
        strokeWidth="2"
      />
      <ellipse
        cx={headX}
        cy={headY}
        rx={headRx - 1}
        ry={headRy - 1}
        fill={`url(#${uid}-sheen)`}
        pointerEvents="none"
      />

      {/* Curly Poodle Topknot */}
      {isCurly ? (
        <g fill={config.coatColor} stroke={stroke} strokeWidth="1.6">
          <circle cx={headX - 8} cy={headY - 18} r="9" />
          <circle cx={headX + 3} cy={headY - 20} r="10" />
          <circle cx={headX + 13} cy={headY - 15} r="8" />
        </g>
      ) : null}

      {/* Head Coat Patterns */}
      {config.pattern === 'patch_eye' ? (
        <ellipse cx={headX + 10} cy={headY - 2} rx="9.5" ry="9" fill={spotColor} opacity="0.88" />
      ) : null}
      {config.pattern === 'stripes' ? (
        <g fill={spotColor} opacity="0.48">
          <rect x={headX - 7} y={headY - headRy + 3} width="4" height="11" rx="2" />
          <rect x={headX} y={headY - headRy + 2} width="4" height="13" rx="2" />
          <rect x={headX + 7} y={headY - headRy + 3} width="4" height="10" rx="2" />
        </g>
      ) : null}
      {config.pattern === 'spots' ? (
        <g fill={spotColor} opacity="0.72">
          <circle cx={headX - 9} cy={headY - 9} r="3.4" />
          <circle cx={headX + 14} cy={headY - 8} r="2.8" />
        </g>
      ) : null}

      {/* Hamster chubby cheeks & Bird coral cheek */}
      {isHamster ? (
        <>
          <circle cx={headX - 10} cy={headY + 6} r="9" fill="#FFF7ED" opacity="0.92" />
          <circle cx={headX + 15} cy={headY + 6} r="8.5" fill="#FFF7ED" opacity="0.92" />
          <circle cx={headX - 9} cy={headY + 7} r="4.5" fill="#FDA4AF" opacity="0.5" />
          <circle cx={headX + 15} cy={headY + 7} r="4.5" fill="#FDA4AF" opacity="0.5" />
        </>
      ) : null}
      {isBird ? (
        <circle cx={headX + 4} cy={headY + 5} r="6.2" fill="#FB7185" opacity="0.9" />
      ) : null}

      {/* Snout / Muzzle / Beak */}
      {isBird ? (
        <path
          d={`M${headX + 15} ${headY - 1} Q${headX + 27} ${headY} ${headX + 22} ${headY + 9} Q${headX + 16} ${headY + 9} ${headX + 14} ${headY + 5} Z`}
          fill="#64748B"
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      ) : isDachshund ? (
        <ellipse
          cx={headX + 18}
          cy={headY + 4}
          rx="13"
          ry="8.5"
          fill={config.pattern === 'bicolor' ? '#E09F7D' : config.coatColor}
          stroke={stroke}
          strokeWidth="1.8"
        />
      ) : (
        <ellipse
          cx={headX + 7}
          cy={headY + 7}
          rx={isPug ? 13 : 11}
          ry={isPug ? 9 : 7.5}
          fill={isPug ? '#334155' : accentCoat}
        />
      )}

      {/* Pug forehead wrinkle */}
      {isPug ? (
        <path d={`M${headX - 4} ${headY - 12} Q${headX + 4} ${headY - 16} ${headX + 13} ${headY - 11}`} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" opacity="0.45" />
      ) : null}

      {/* Floppy / Curly / Dachshund ears in front layer */}
      {s === 'dog_floppy' || isDachshund ? (
        <g className={animated ? 'avatar-ear-l' : undefined} style={{ transformOrigin: `${headX - 18}px ${headY - 4}px` }}>
          <path
            d={
              isDachshund
                ? `M${headX - 14} ${headY - 8} C${headX - 30} ${headY - 4}, ${headX - 32} ${headY + 24}, ${headX - 18} ${headY + 25} C${headX - 10} ${headY + 25}, ${headX - 10} ${headY + 6}, ${headX - 14} ${headY - 8} Z`
                : `M${headX - 16} ${headY - 10} C${headX - 32} ${headY - 4}, ${headX - 32} ${headY + 24}, ${headX - 18} ${headY + 24} C${headX - 10} ${headY + 24}, ${headX - 11} ${headY + 4}, ${headX - 16} ${headY - 10} Z`
            }
            fill={darkCoat}
            stroke={stroke}
            strokeWidth="1.8"
          />
        </g>
      ) : null}
      {isCurly ? (
        <g className={animated ? 'avatar-ear-l' : undefined} style={{ transformOrigin: `${headX - 18}px ${headY - 2}px` }} fill={darkCoat} stroke={stroke} strokeWidth="1.7">
          <circle cx={headX - 18} cy={headY - 1} r="8.5" />
          <circle cx={headX - 21} cy={headY + 9} r="8" />
          <circle cx={headX - 17} cy={headY + 18} r="7" />
        </g>
      ) : null}
      {isPug ? (
        <path
          d={`M${headX - 14} ${headY - 13} C${headX - 28} ${headY - 16}, ${headX - 30} ${headY + 2}, ${headX - 19} ${headY + 7} Z`}
          fill="#1E293B"
          stroke="#0F172A"
          strokeWidth="1.5"
        />
      ) : null}

      {/* Expressive Studio Eyes with iris ring, double catchlight & blinking */}
      {!isHamster && !isBird ? (
        <ellipse cx={headX - 6} cy={headY + 6} rx="4.2" ry="2.2" fill="#FDA4AF" opacity="0.34" />
      ) : null}
      <g className={animated ? 'avatar-eye' : undefined}>
        <circle cx={headX - 1} cy={headY - 2} r={isPug ? 5.6 : isBird ? 3.8 : 4.5} fill="#0F172A" />
        <circle cx={headX - 0.6} cy={headY - 1.2} r={isPug ? 3.2 : isBird ? 1.8 : 2.5} fill="#1E293B" />
        <circle cx={headX + 0.5} cy={headY - 3.7} r={isBird ? 1.35 : 1.7} fill="#FFFFFF" />
        <circle cx={headX - 2.3} cy={headY - 0.2} r="0.85" fill="#E0F2FE" opacity="0.88" />
      </g>
      {!isBird ? (
        <g className={animated ? 'avatar-eye' : undefined}>
          <circle cx={headX + 15} cy={headY - 2} r={isPug ? 5.2 : 4.3} fill="#0F172A" />
          <circle cx={headX + 15.3} cy={headY - 1.2} r={isPug ? 2.9 : 2.3} fill="#1E293B" />
          <circle cx={headX + 16.4} cy={headY - 3.5} r="1.55" fill="#FFFFFF" />
          <circle cx={headX + 13.7} cy={headY - 0.3} r="0.78" fill="#E0F2FE" opacity="0.88" />
        </g>
      ) : null}

      {/* Nose & Mouth */}
      {!isBird ? (
        <>
          {isCat || isBunny || isHamster ? (
            <path
              d={`M${headX + 6} ${headY + 4} L${headX + 14} ${headY + 4} L${headX + 10} ${headY + 9} Z`}
              fill="#F472B6"
            />
          ) : (
            <ellipse
              cx={isDachshund ? headX + 26 : headX + 11}
              cy={isDachshund ? headY + 2 : headY + 5}
              rx="4.8"
              ry="3.6"
              fill="#0F172A"
            />
          )}
          {isBunny ? (
            <rect x={headX + 8.5} y={headY + 10} width="3.8" height="4.2" rx="1" fill="#FFFFFF" stroke={stroke} strokeWidth="0.9" />
          ) : null}
          <path
            d={
              isDachshund
                ? `M${headX + 16} ${headY + 8} Q${headX + 21} ${headY + 12} ${headX + 25} ${headY + 8}`
                : `M${headX + 5} ${headY + 10} Q${headX + 10} ${headY + 14} ${headX + 15} ${headY + 10}`
            }
            stroke={isPug ? '#F8FAFC' : '#334155'}
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
        </>
      ) : null}

      {/* Whiskers for cats, bunny & hamster */}
      {isCat || isBunny || isHamster ? (
        <g stroke={stroke} strokeWidth="1.2" strokeLinecap="round" opacity="0.6">
          <line x1={headX - 3} y1={headY + 6} x2={headX - 15} y2={headY + 4} />
          <line x1={headX - 3} y1={headY + 9} x2={headX - 15} y2={headY + 11} />
          <line x1={headX + 20} y1={headY + 6} x2={headX + 31} y2={headY + 4} />
          <line x1={headX + 20} y1={headY + 9} x2={headX + 31} y2={headY + 11} />
        </g>
      ) : null}

      {/* Neck Accessories */}
      {config.accessory === 'laco' ? (
        <g transform={`translate(${headX - 6}, ${headY + headRy - 3})`}>
          <path d="M-11 -4 L0 0 L-11 5 Z" fill="#EC4899" stroke="#9D174D" strokeWidth="1.3" />
          <path d="M11 -4 L0 0 L11 5 Z" fill="#EC4899" stroke="#9D174D" strokeWidth="1.3" />
          <circle cx="0" cy="0" r="3.2" fill="#FDE047" />
        </g>
      ) : null}
      {config.accessory === 'gravata' ? (
        <g transform={`translate(${headX - 1}, ${headY + headRy - 2})`}>
          <polygon points="-4,-2 4,-2 2.5,3 -2.5,3" fill="#2563EB" />
          <polygon points="-2.5,3 2.5,3 5,16 0,21 -5,16" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="1.2" />
        </g>
      ) : null}
      {config.accessory === 'bandana' ? (
        <path
          d={`M${headX - 17} ${headY + headRy - 5} Q${headX - 2} ${headY + headRy + 4} ${headX + 12} ${headY + headRy - 4} L${headX - 1} ${headY + headRy + 16} Z`}
          fill="#06B6D4"
          stroke="#0E7490"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      ) : null}

      {/* Helmet / Headgear */}
      {config.helmet === 'crystal_bubble' ? (
        <g>
          <circle
            cx={headX + 3}
            cy={headY - 2}
            r={isBunny ? 31 : 33}
            fill="rgba(186,230,253,0.14)"
            stroke="rgba(125,211,252,0.88)"
            strokeWidth="2.6"
          />
          <path
            d={`M${headX - 19} ${headY - 19} A25 25 0 0 1 ${headX} ${headY - 29}`}
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      ) : null}
      {config.helmet === 'neon_visor' ? (
        <g>
          <rect
            x={headX - 10}
            y={headY - 10}
            width="34"
            height="14"
            rx="7"
            fill="rgba(34,211,238,0.34)"
            stroke="#22D3EE"
            strokeWidth="2.4"
          />
          <line
            x1={headX - 4}
            y1={headY - 5}
            x2={headX + 12}
            y2={headY - 5}
            stroke="rgba(255,255,255,0.78)"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </g>
      ) : null}
      {config.helmet === 'star_crown' ? (
        <g transform={`translate(${headX}, ${headY - headRy - 3})`}>
          <polygon
            points="-16,6 -13,-10 -5,0 0,-15 5,0 13,-10 16,6"
            fill="#FBBF24"
            stroke="#B45309"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="0" cy="-7" r="2.6" fill="#22D3EE" />
        </g>
      ) : null}
    </svg>
  );
}

const CATEGORY_TABS: Array<{ id: 'all' | AvatarCategory; label: string; count: number }> = [
  { id: 'all', label: 'Todos', count: SILHOUETTE_OPTIONS.length },
  {
    id: 'caes',
    label: '🐶 Cães',
    count: SILHOUETTE_OPTIONS.filter((s) => s.category === 'caes').length,
  },
  {
    id: 'gatos',
    label: '🐱 Gatos',
    count: SILHOUETTE_OPTIONS.filter((s) => s.category === 'gatos').length,
  },
  {
    id: 'exoticos',
    label: '🐰🦜 Coelhos & Aves',
    count: SILHOUETTE_OPTIONS.filter((s) => s.category === 'exoticos').length,
  },
];

export function PetAvatarStudio({
  petName,
  value,
  onChange,
  onSelectPreset,
  onSaveAndPlay,
  saving = false,
}: {
  petName: string;
  value: PetAvatarConfig;
  onChange: (next: PetAvatarConfig) => void;
  onSelectPreset?: (preset: AvatarPreset) => void;
  onSaveAndPlay?: () => void;
  saving?: boolean;
}) {
  const [motionMode, setMotionMode] = useState<'idle' | 'run'>('run');
  const [category, setCategory] = useState<'all' | AvatarCategory>('all');

  const randomize = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    onChange({
      silhouette: pick(SILHOUETTE_OPTIONS).id,
      coatColor: pick(COAT_PALETTE).hex,
      pattern: pick(PATTERN_OPTIONS).id,
      helmet: pick(HELMET_OPTIONS).id,
      accessory: pick(ACCESSORY_OPTIONS).id,
      power: pick(POWER_OPTIONS).id,
    });
  };

  const filteredSilhouettes = useMemo(
    () =>
      category === 'all'
        ? SILHOUETTE_OPTIONS
        : SILHOUETTE_OPTIONS.filter((s) => s.category === category),
    [category]
  );

  const activePower = POWER_OPTIONS.find((p) => p.id === value.power) || POWER_OPTIONS[0];
  const activeSilhouette =
    SILHOUETTE_OPTIONS.find((s) => s.id === value.silhouette) || SILHOUETTE_OPTIONS[0];
  const cleanName = (petName || activeSilhouette.heroName).trim();

  return (
    <div className="avatar-studio-grid">
      {/* Live Preview Stage */}
      <div className="avatar-preview-stage">
        <div className="avatar-motion-toggle" role="group" aria-label="Modo de animação da prévia">
          <button
            type="button"
            className={`avatar-motion-btn ${motionMode === 'idle' ? 'avatar-motion-btn--active' : ''}`}
            onClick={() => setMotionMode('idle')}
          >
            <Sparkles size={13} /> Flutuando
          </button>
          <button
            type="button"
            className={`avatar-motion-btn ${motionMode === 'run' ? 'avatar-motion-btn--active' : ''}`}
            onClick={() => setMotionMode('run')}
          >
            <Play size={13} /> {value.silhouette === 'cockatiel' ? 'Voando' : 'Galopando'}
          </button>
        </div>

        <PetAvatarSvg
          config={value}
          size={216}
          animated
          motionMode={motionMode}
          title={`Avatar de ${cleanName}`}
        />

        <div className="avatar-nameplate">
          <span className="hero-callsign-pill">
            <Sparkles size={12} /> {activeSilhouette.callsign}
          </span>
          <h2 style={{ fontSize: '1.48rem', color: '#fff', marginTop: 6, lineHeight: 1.15 }}>
            {cleanName}
          </h2>
          <p style={{ fontSize: '0.8rem', color: '#7dd3fc', fontWeight: 700, marginTop: 3 }}>
            {activeSilhouette.emoji} {activeSilhouette.label} · Esquadrão SpacePet
          </p>
          <p style={{ fontSize: '0.84rem', color: '#bae6fd', marginTop: 8 }}>
            Poder ativo: <strong>{activePower.label}</strong>
          </p>
          <p style={{ fontSize: '0.78rem', color: '#cbd5e1', maxWidth: 270, margin: '4px auto 0' }}>
            {activePower.desc}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
          {onSaveAndPlay ? (
            <button
              type="button"
              id="btn-save-avatar-play"
              className="btn btn--primary"
              style={{ width: '100%', minHeight: 48 }}
              disabled={saving}
              onClick={onSaveAndPlay}
            >
              <Rocket size={18} />
              {saving ? 'Salvando Herói...' : `Decolar com ${cleanName}!`}
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            style={{
              width: '100%',
              background: 'rgba(255,255,255,0.1)',
              color: '#fff',
              borderColor: 'rgba(255,255,255,0.22)',
            }}
            onClick={randomize}
          >
            <Shuffle size={15} /> Sortear Visual Espacial
          </button>
        </div>

        {/* One-click Presets */}
        <div style={{ width: '100%', textAlign: 'left', marginTop: 4 }}>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 800,
              color: '#bae6fd',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              display: 'block',
              marginBottom: 8,
            }}
          >
            Esquadrão SpacePet (1 toque)
          </span>
          <div className="avatar-preset-grid">
            {AVATAR_PRESETS.map((preset) => {
              const active =
                value.silhouette === preset.config.silhouette && cleanName === preset.name;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`avatar-preset-chip ${active ? 'avatar-preset-chip--active' : ''}`}
                  title={`${preset.name} — ${preset.callsign} (${preset.breedLabel})`}
                  onClick={() => {
                    if (onSelectPreset) onSelectPreset(preset);
                    else onChange({ ...preset.config });
                  }}
                >
                  <span aria-hidden="true">{preset.emoji}</span>
                  <span>{preset.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Customizer Controls */}
      <div className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
              marginBottom: 10,
            }}
          >
            <span className="field__label">1. Espécie / Raça do Herói ({SILHOUETTE_OPTIONS.length})</span>
            <div className="animal-category-tabs" role="tablist" aria-label="Filtrar animais">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={category === tab.id}
                  className={`animal-category-tab ${category === tab.id ? 'animal-category-tab--active' : ''}`}
                  onClick={() => setCategory(tab.id)}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>
          </div>

          <div className="option-grid option-grid--animals">
            {filteredSilhouettes.map((opt) => {
              const active = value.silhouette === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`option-pill silhouette-card ${active ? 'option-pill--active silhouette-card--active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onChange({ ...value, silhouette: opt.id })}
                >
                  <div className="silhouette-card__thumb">
                    <PetAvatarSvg
                      config={{ ...value, silhouette: opt.id, helmet: 'none' }}
                      size={44}
                    />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span>{opt.label}</span>
                      {active ? <Check size={14} /> : null}
                    </div>
                    <div
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 500,
                        color: 'var(--ink-muted)',
                        marginTop: 2,
                      }}
                    >
                      {opt.hint}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="field__label" style={{ display: 'block', marginBottom: 8 }}>
            2. Cor da Pelagem ({COAT_PALETTE.length} cores)
          </span>
          <div className="swatch-grid">
            {COAT_PALETTE.map((c) => (
              <button
                key={c.hex}
                type="button"
                className={`swatch-dot ${value.coatColor.toLowerCase() === c.hex.toLowerCase() ? 'swatch-dot--active' : ''}`}
                style={{ background: c.hex }}
                title={c.label}
                aria-label={`Pelagem ${c.label}`}
                aria-pressed={value.coatColor.toLowerCase() === c.hex.toLowerCase()}
                onClick={() => onChange({ ...value, coatColor: c.hex })}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="field__label" style={{ display: 'block', marginBottom: 8 }}>
            3. Marcação / Padrão
          </span>
          <div className="option-grid">
            {PATTERN_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`option-pill ${value.pattern === opt.id ? 'option-pill--active' : ''}`}
                aria-pressed={value.pattern === opt.id}
                onClick={() => onChange({ ...value, pattern: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="field__label" style={{ display: 'block', marginBottom: 8 }}>
            4. Capacete / Coroa
          </span>
          <div className="option-grid">
            {HELMET_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`option-pill ${value.helmet === opt.id ? 'option-pill--active' : ''}`}
                aria-pressed={value.helmet === opt.id}
                onClick={() => onChange({ ...value, helmet: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="field__label" style={{ display: 'block', marginBottom: 8 }}>
            5. Acessório de Estilo
          </span>
          <div className="option-grid">
            {ACCESSORY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`option-pill ${value.accessory === opt.id ? 'option-pill--active' : ''}`}
                aria-pressed={value.accessory === opt.id}
                onClick={() => onChange({ ...value, accessory: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="field__label" style={{ display: 'block', marginBottom: 8 }}>
            6. Poder Especial na Corrida
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {POWER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`option-pill ${value.power === opt.id ? 'option-pill--active' : ''}`}
                aria-pressed={value.power === opt.id}
                onClick={() => onChange({ ...value, power: opt.id })}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{opt.label}</strong>
                  {value.power === opt.id ? <Check size={15} /> : null}
                </div>
                <div
                  style={{
                    fontSize: '0.77rem',
                    fontWeight: 500,
                    color: 'var(--ink-secondary)',
                    marginTop: 2,
                  }}
                >
                  {opt.desc}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
