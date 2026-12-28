import React, { useMemo } from 'react';
import { Check, Rocket, Shuffle, Sparkles } from 'lucide-react';
import {
  ACCESSORY_OPTIONS,
  COAT_PALETTE,
  HELMET_OPTIONS,
  PATTERN_OPTIONS,
  POWER_OPTIONS,
  SILHOUETTE_OPTIONS,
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

export function PetAvatarSvg({
  config,
  size = 140,
  animated = false,
  className = '',
  title,
}: {
  config: PetAvatarConfig;
  size?: number;
  animated?: boolean;
  className?: string;
  title?: string;
}) {
  const darkCoat = useMemo(() => shadeHex(config.coatColor, 0.72), [config.coatColor]);
  const lightCoat = useMemo(() => {
    const clean = config.coatColor.replace('#', '');
    if (clean.length !== 6) return '#F8FAFC';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const luma = r * 0.299 + g * 0.587 + b * 0.114;
    return luma > 205 ? '#E2E8F0' : '#FFF7ED';
  }, [config.coatColor]);
  const isDark = config.coatColor.toLowerCase() === '#262b38' || config.coatColor.toLowerCase() === '#6b442a';
  const stroke = isDark ? '#0f172a' : '#334155';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      fill="none"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={`${animated ? 'avatar-float' : ''} ${className}`.trim()}
    >
      {/* Hero Cape behind body */}
      {config.accessory === 'hero_cape' ? (
        <path
          d="M46 84 C20 90, 14 118, 22 128 C44 122, 66 120, 94 126 C100 108, 92 88, 86 84 Z"
          fill="#E11D48"
          stroke="#9F1239"
          strokeWidth="2"
        />
      ) : null}

      {/* Jetpack on back */}
      <g>
        <rect x="28" y="84" width="18" height="28" rx="7" fill="#38BDF8" stroke="#0369A1" strokeWidth="2" />
        <rect x="31" y="90" width="12" height="5" rx="2.5" fill="#E0F2FE" />
        {animated ? (
          <path d="M31 112 L37 129 L43 112 Z" fill="#FBBF24" opacity="0.9">
            <animate attributeName="d" values="M31 112 L37 129 L43 112 Z;M31 112 L37 122 L43 112 Z;M31 112 L37 129 L43 112 Z" dur="0.35s" repeatCount="indefinite" />
          </path>
        ) : null}
      </g>

      {/* Wagging Tail */}
      <path
        className={animated ? 'avatar-tail' : undefined}
        d={
          config.silhouette === 'cat'
            ? 'M42 104 C20 102, 16 74, 30 68'
            : 'M42 104 C26 98, 22 86, 30 80'
        }
        stroke={darkCoat}
        strokeWidth="9"
        strokeLinecap="round"
        fill="none"
      />

      {/* Astronaut Suit Body */}
      <rect x="44" y="82" width="54" height="44" rx="22" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2.5" />
      {/* Chest Badge */}
      <rect x="59" y="96" width="24" height="14" rx="6" fill="#0B1B3A" />
      <circle cx="67" cy="103" r="3" fill="#22D3EE" />
      <circle cx="76" cy="103" r="2.2" fill="#FBBF24" />
      {/* White chest fur peeking at collar */}
      {config.pattern === 'white_chest' ? (
        <ellipse cx="71" cy="87" rx="14" ry="8" fill="#FFFFFF" stroke={stroke} strokeWidth="1" opacity="0.95" />
      ) : null}

      {/* Boots */}
      <rect x="48" y="117" width="19" height="12" rx="6" fill="#0EA5E9" stroke="#0369A1" strokeWidth="2" />
      <rect x="75" y="117" width="19" height="12" rx="6" fill="#0EA5E9" stroke="#0369A1" strokeWidth="2" />

      {/* Ears by silhouette */}
      {config.silhouette === 'dog_floppy' ? (
        <>
          <path d="M44 42 C24 44, 22 78, 36 82 C46 84, 50 64, 48 48 Z" fill={darkCoat} stroke={stroke} strokeWidth="2" />
          <path d="M98 42 C118 44, 120 78, 106 82 C96 84, 92 64, 94 48 Z" fill={darkCoat} stroke={stroke} strokeWidth="2" />
        </>
      ) : null}
      {config.silhouette === 'dog_pointy' ? (
        <>
          <path d="M44 48 L36 16 L62 34 Z" fill={config.coatColor} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
          <path d="M46 42 L41 25 L56 35 Z" fill="#FBCFE8" />
          <path d="M98 48 L106 16 L80 34 Z" fill={config.coatColor} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
          <path d="M96 42 L101 25 L86 35 Z" fill="#FBCFE8" />
        </>
      ) : null}
      {config.silhouette === 'cat' ? (
        <>
          <path d="M44 48 L38 18 L64 33 Z" fill={config.coatColor} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
          <path d="M47 41 L43 26 L58 34 Z" fill="#F9A8D4" />
          <path d="M98 48 L104 18 L78 33 Z" fill={config.coatColor} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
          <path d="M95 41 L99 26 L84 34 Z" fill="#F9A8D4" />
        </>
      ) : null}
      {config.silhouette === 'dog_pug' ? (
        <>
          <path d="M44 38 C32 34, 28 48, 36 56 Z" fill="#1E293B" />
          <path d="M98 38 C110 34, 114 48, 106 56 Z" fill="#1E293B" />
        </>
      ) : null}

      {/* Head */}
      <ellipse
        cx="71"
        cy="60"
        rx={config.silhouette === 'dog_pug' ? 32 : 29}
        ry={config.silhouette === 'dog_pug' ? 27 : 26}
        fill={config.coatColor}
        stroke={stroke}
        strokeWidth="2.2"
      />

      {/* Coat Patterns */}
      {config.pattern === 'patch_eye' ? (
        <ellipse cx="83" cy="56" rx="11" ry="10" fill={isDark ? '#E2E8F0' : darkCoat} opacity="0.88" />
      ) : null}
      {config.pattern === 'stripes' ? (
        <g opacity="0.45" fill={isDark ? '#E2E8F0' : darkCoat}>
          <rect x="61" y="36" width="5" height="12" rx="2.5" />
          <rect x="69" y="34" width="5" height="14" rx="2.5" />
          <rect x="77" y="36" width="5" height="12" rx="2.5" />
        </g>
      ) : null}

      {/* Snout */}
      <ellipse
        cx="71"
        cy="69"
        rx={config.silhouette === 'dog_pug' ? 16 : 13}
        ry={config.silhouette === 'dog_pug' ? 10 : 9.5}
        fill={config.silhouette === 'dog_pug' ? '#334155' : lightCoat}
      />

      {/* Eyes */}
      <g className={animated ? 'avatar-eye' : undefined}>
        <circle cx="58" cy="56" r={config.silhouette === 'dog_pug' ? 5.6 : 4.8} fill="#0F172A" />
        <circle cx="59.6" cy="54.2" r="1.7" fill="#FFFFFF" />
      </g>
      <g className={animated ? 'avatar-eye' : undefined}>
        <circle cx="84" cy="56" r={config.silhouette === 'dog_pug' ? 5.6 : 4.8} fill="#0F172A" />
        <circle cx="85.6" cy="54.2" r="1.7" fill="#FFFFFF" />
      </g>

      {/* Nose & Smile */}
      {config.silhouette === 'cat' ? (
        <path d="M67 65 L75 65 L71 70 Z" fill="#F472B6" />
      ) : (
        <ellipse cx="71" cy="66" rx="5.2" ry="3.8" fill="#0F172A" />
      )}
      <path d="M66 72 Q71 77 76 72" stroke={config.silhouette === 'dog_pug' ? '#F8FAFC' : '#334155'} strokeWidth="2" strokeLinecap="round" fill="none" />
      {/* Cat Whiskers */}
      {config.silhouette === 'cat' ? (
        <g stroke={stroke} strokeWidth="1.4" strokeLinecap="round" opacity="0.65">
          <line x1="48" y1="65" x2="36" y2="63" />
          <line x1="48" y1="69" x2="36" y2="71" />
          <line x1="94" y1="65" x2="106" y2="63" />
          <line x1="94" y1="69" x2="106" y2="71" />
        </g>
      ) : null}

      {/* Neck Accessories */}
      {config.accessory === 'laco' ? (
        <g transform="translate(71,82)">
          <path d="M-13 -5 L0 0 L-13 6 Z" fill="#EC4899" stroke="#9D174D" strokeWidth="1.4" />
          <path d="M13 -5 L0 0 L13 6 Z" fill="#EC4899" stroke="#9D174D" strokeWidth="1.4" />
          <circle cx="0" cy="0" r="3.8" fill="#FDE047" />
        </g>
      ) : null}
      {config.accessory === 'gravata' ? (
        <g transform="translate(71,82)">
          <polygon points="-5,-2 5,-2 3,4 -3,4" fill="#2563EB" />
          <polygon points="-3,4 3,4 6,20 0,25 -6,20" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="1.2" />
        </g>
      ) : null}
      {config.accessory === 'bandana' ? (
        <path d="M51 80 Q71 89 91 80 L71 101 Z" fill="#06B6D4" stroke="#0E7490" strokeWidth="1.6" />
      ) : null}

      {/* Helmet / Headgear */}
      {config.helmet === 'crystal_bubble' ? (
        <g>
          <circle cx="71" cy="58" r="41" fill="rgba(186,230,253,0.16)" stroke="rgba(125,211,252,0.85)" strokeWidth="3" />
          <path d="M44 37 A31 31 0 0 1 65 23" stroke="rgba(255,255,255,0.82)" strokeWidth="4" strokeLinecap="round" fill="none" />
          <rect x="40" y="81" width="62" height="7" rx="3.5" fill="#94A3B8" stroke="#475569" strokeWidth="1.5" />
        </g>
      ) : null}
      {config.helmet === 'neon_visor' ? (
        <g>
          <rect x="44" y="46" width="54" height="19" rx="9.5" fill="rgba(34,211,238,0.34)" stroke="#22D3EE" strokeWidth="2.8" />
          <line x1="50" y1="51" x2="66" y2="51" stroke="rgba(255,255,255,0.75)" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      ) : null}
      {config.helmet === 'star_crown' ? (
        <g transform="translate(71,30)">
          <polygon points="-20,6 -16,-12 -6,0 0,-18 6,0 16,-12 20,6" fill="#FBBF24" stroke="#B45309" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="0" cy="-9" r="3" fill="#22D3EE" />
        </g>
      ) : null}

      {/* Argan Shield Aura */}
      {config.power === 'shield_argan' ? (
        <circle cx="71" cy="70" r="62" stroke="#34D399" strokeWidth="2" strokeDasharray="6 6" opacity="0.65" />
      ) : null}
    </svg>
  );
}

export function PetAvatarStudio({
  petName,
  value,
  onChange,
  onSaveAndPlay,
  saving = false,
}: {
  petName: string;
  value: PetAvatarConfig;
  onChange: (next: PetAvatarConfig) => void;
  onSaveAndPlay?: () => void;
  saving?: boolean;
}) {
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

  const activePower = POWER_OPTIONS.find((p) => p.id === value.power) || POWER_OPTIONS[0];

  return (
    <div className="avatar-studio-grid">
      {/* Live Preview Stage */}
      <div className="avatar-preview-stage">
        <span className="badge badge--cyan" style={{ background: 'rgba(34,211,238,0.18)', color: '#67e8f9' }}>
          <Sparkles size={13} /> Herói Estelar
        </span>

        <PetAvatarSvg config={value} size={200} animated title={`Avatar espacial de ${petName || 'seu pet'}`} />

        <div>
          <h2 style={{ fontSize: '1.35rem', color: '#fff' }}>
            {petName || 'Seu Pet'} Astronauta
          </h2>
          <p style={{ fontSize: '0.84rem', color: '#bae6fd', marginTop: 4 }}>
            Poder ativo: <strong>{activePower.label}</strong>
          </p>
          <p style={{ fontSize: '0.78rem', color: '#cbd5e1', maxWidth: 260, margin: '4px auto 0' }}>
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
              {saving ? 'Salvando Herói...' : 'Salvar Herói & Jogar com meu Pet!'}
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            style={{ width: '100%', background: 'rgba(255,255,255,0.1)', color: '#fff', borderColor: 'rgba(255,255,255,0.22)' }}
            onClick={randomize}
          >
            <Shuffle size={15} /> Sortear Visual Espacial
          </button>
        </div>
      </div>

      {/* Customizer Controls */}
      <div className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <span className="field__label" style={{ display: 'block', marginBottom: 8 }}>
            1. Raça / Silhueta do Herói
          </span>
          <div className="option-grid">
            {SILHOUETTE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`option-pill ${value.silhouette === opt.id ? 'option-pill--active' : ''}`}
                onClick={() => onChange({ ...value, silhouette: opt.id })}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                  <span>{opt.label}</span>
                  {value.silhouette === opt.id ? <Check size={14} /> : null}
                </div>
                <div style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--ink-muted)', marginTop: 2 }}>
                  {opt.hint}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="field__label" style={{ display: 'block', marginBottom: 8 }}>
            2. Cor da Pelagem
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
                onClick={() => onChange({ ...value, power: opt.id })}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{opt.label}</strong>
                  {value.power === opt.id ? <Check size={15} /> : null}
                </div>
                <div style={{ fontSize: '0.77rem', fontWeight: 500, color: 'var(--ink-secondary)', marginTop: 2 }}>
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
