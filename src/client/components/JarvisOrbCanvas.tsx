import React, { useEffect, useRef } from 'react';
import { readOrbAudioMetrics } from '../lib/jarvisAudioDsp';

export interface JarvisOrbCanvasProps {
  size?: number;
  status: 'idle' | 'loading' | 'playing' | 'paused';
  isListening?: boolean;
  isNativeEngine?: boolean;
  onClick?: () => void;
  title?: string;
}

export function JarvisOrbCanvas({
  size = 68,
  status,
  isListening = false,
  isNativeEngine = false,
  onClick,
  title,
}: JarvisOrbCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let smoothRms = 0;
    let smoothBass = 0;
    let angle = 0;

    const drawFrame = () => {
      const cx = size / 2;
      const cy = size / 2;
      const r = size * 0.44;
      const isSpeaking = status === 'playing';
      const isLoading = status === 'loading';

      const metrics = isSpeaking
        ? readOrbAudioMetrics(isNativeEngine)
        : isListening
          ? { bass: 0.42, mid: 0.52, treble: 0.35, rms: 0.48 }
          : isLoading
            ? { bass: 0.25, mid: 0.35, treble: 0.2, rms: 0.28 }
            : { bass: 0.06, mid: 0.05, treble: 0.04, rms: 0.06 };

      smoothRms += (metrics.rms - smoothRms) * 0.22;
      smoothBass += (metrics.bass - smoothBass) * 0.2;
      angle += isSpeaking ? 0.032 : isLoading ? 0.045 : isListening ? 0.038 : 0.008;

      const palette = isListening
        ? { outer: '#f43f5e', mid: '#c084fc', core: '#ffe4e6', glow: 'rgba(244, 63, 94, 0.45)' }
        : isLoading
          ? { outer: '#f59e0b', mid: '#fbbf24', core: '#fef3c7', glow: 'rgba(245, 158, 11, 0.42)' }
          : isSpeaking
            ? { outer: '#06b6d4', mid: '#34d399', core: '#ecfeff', glow: 'rgba(6, 182, 212, 0.5)' }
            : { outer: '#0284c7', mid: '#38bdf8', core: '#e0f2fe', glow: 'rgba(2, 132, 199, 0.28)' };

      ctx.clearRect(0, 0, size, size);

      // Ambient halo
      const halo = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r * 1.18);
      halo.addColorStop(0, palette.glow);
      halo.addColorStop(1, 'rgba(11, 31, 68, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Deep space backing disc
      ctx.fillStyle = '#07142b';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
      ctx.fill();

      // Outer segmented telemetry ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.strokeStyle = palette.outer;
      ctx.lineWidth = Math.max(1.8, size * 0.032);
      for (let i = 0; i < 3; i++) {
        const start = i * ((Math.PI * 2) / 3) + 0.18;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.84, start, start + 1.25);
        ctx.stroke();
      }
      ctx.restore();

      // Counter-rotating inner orbital arc + tick dots
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-angle * 1.5);
      ctx.strokeStyle = palette.mid;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = Math.max(1.2, size * 0.02);
      ctx.setLineDash([size * 0.06, size * 0.05]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.64 + smoothBass * r * 0.08, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.fillStyle = palette.core;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64, Math.max(1.1, size * 0.02), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Reactive Arc-Reactor core plasma
      const coreRadius = r * (0.28 + smoothRms * 0.24);
      const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreRadius);
      coreGrad.addColorStop(0, palette.core);
      coreGrad.addColorStop(0.55, palette.mid);
      coreGrad.addColorStop(1, palette.outer);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
      ctx.fill();

      // Audio-reactive radial bars around core
      if (isSpeaking || isListening) {
        const barCount = 18;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = palette.core;
        ctx.lineWidth = Math.max(1.2, size * 0.022);
        for (let i = 0; i < barCount; i++) {
          const theta = (i / barCount) * Math.PI * 2 + angle * 0.5;
          const wave =
            0.35 +
            0.65 * Math.abs(Math.sin(angle * 4 + i * 0.9)) * (0.4 + smoothRms);
          const inner = r * 0.42;
          const outer = inner + wave * r * 0.2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(theta) * inner, Math.sin(theta) * inner);
          ctx.lineTo(Math.cos(theta) * outer, Math.sin(theta) * outer);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [size, status, isListening, isNativeEngine]);

  if (onClick) {
    return (
      <button
        type="button"
        className="jarvis-orb-btn"
        onClick={onClick}
        title={title || 'Ativar ou pausar assistente de voz'}
        aria-label={title || 'Ativar ou pausar assistente de voz'}
        style={{ width: size, height: size }}
      >
        <canvas ref={canvasRef} style={{ width: size, height: size, display: 'block' }} />
      </button>
    );
  }

  return (
    <div className="jarvis-orb-wrap" style={{ width: size, height: size }}>
      <canvas ref={canvasRef} style={{ width: size, height: size, display: 'block' }} />
    </div>
  );
}
