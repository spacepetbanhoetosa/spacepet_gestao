import React from 'react';
import type { PetAvatarConfig } from '../../shared/avatar';
import { PetAvatarSvg } from './PetAvatarStudio';

export function PetAvatar({
  name,
  photoUrl,
  avatarColor = '#125B8C',
  avatarConfig,
  size = 48,
  preferSvg = false,
}: {
  name: string;
  photoUrl?: string | null;
  avatarColor?: string;
  avatarConfig?: PetAvatarConfig | null;
  size?: number;
  preferSvg?: boolean;
}) {
  const initial = (name || 'P').trim().slice(0, 1).toUpperCase() || 'P';

  if (photoUrl && !preferSvg) {
    return (
      <div
        className="pet-avatar"
        style={{
          width: size,
          height: size,
          background: avatarColor,
          overflow: 'hidden',
          padding: 0,
        }}
      >
        <img
          src={photoUrl}
          alt={`Foto de ${name}`}
          className="pet-avatar__img"
          loading="lazy"
        />
      </div>
    );
  }

  if (avatarConfig) {
    return (
      <div
        className="pet-avatar"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(135deg, #0b1b3a 0%, #154079 100%)',
          overflow: 'hidden',
          padding: 2,
        }}
        title={name}
      >
        <PetAvatarSvg config={avatarConfig} size={size - 4} />
      </div>
    );
  }

  return (
    <div
      className="pet-avatar"
      style={{
        width: size,
        height: size,
        background: avatarColor,
        fontSize: Math.max(14, Math.round(size * 0.42)),
      }}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}
