import React, { useId, useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { compressPetPhotoFile } from '../lib/imageCompressor';

export function PetPhotoPicker({
  petName,
  value,
  onChange,
  label = 'Foto do Pet (opcional)',
  compact = false,
}: {
  petName?: string;
  value?: string | null;
  onChange: (next: string | null) => void;
  label?: string;
  compact?: boolean;
}) {
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setProcessing(true);
    try {
      const dataUrl = await compressPetPhotoFile(file, 320);
      onChange(dataUrl);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setProcessing(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="field field--full">
      <span className="field__label">{label}</span>
      <div className="pet-photo-picker" style={compact ? { padding: 10, gap: 10 } : undefined}>
        <div
          className="pet-photo-picker__preview"
          style={compact ? { width: 56, height: 56, borderRadius: 14 } : undefined}
        >
          {processing ? (
            <Loader2 size={22} color="var(--brand-primary)" />
          ) : value ? (
            <img src={value} alt={`Prévia da foto de ${petName || 'pet'}`} />
          ) : (
            <Camera size={24} color="var(--ink-muted)" />
          )}
        </div>

        <div className="pet-photo-picker__meta">
          <div className="pet-photo-picker__actions">
            <input
              ref={fileRef}
              id={inputId}
              type="file"
              accept="image/*"
              className="visually-hidden"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
            <label htmlFor={inputId} className="btn btn--soft btn--sm" style={{ cursor: 'pointer' }}>
              <ImagePlus size={15} />
              {processing ? 'Otimizando...' : value ? 'Trocar foto' : 'Tirar Foto / Galeria'}
            </label>
            {value ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                style={{ color: 'var(--brand-coral)' }}
                onClick={() => {
                  setError('');
                  onChange(null);
                }}
              >
                <Trash2 size={14} /> Remover foto
              </button>
            ) : null}
          </div>
          <span style={{ fontSize: '0.76rem', color: error ? 'var(--brand-coral)' : 'var(--ink-muted)' }}>
            {error
              ? error
              : value
                ? 'Foto compactada automaticamente (leve e rápida).'
                : 'JPG, PNG ou WebP — reduzida direto no seu celular para carregar rápido.'}
          </span>
        </div>
      </div>
    </div>
  );
}
