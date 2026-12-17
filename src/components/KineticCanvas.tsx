import { useEffect, useRef } from 'react';
import { getThemeById, type ThemePalette } from '../utils/themes';

export type KineticPhase = 'idle' | 'focusing' | 'completed';

interface KineticCanvasProps {
  phase: KineticPhase;
  progress: number; // 0..1
  fractureToken: number; // increments when breach or early abandon occurs
  breachedState?: boolean;
  theme?: ThemePalette;
  audioActive?: boolean;
  className?: string;
}

interface Particle {
  angle: number;
  baseRadiusOffset: number;
  speed: number;
  size: number;
  phaseOffset: number;
  fractureVx: number;
  fractureVy: number;
  layer: 0 | 1 | 2;
  trailScale: number;
  isAccent: boolean;
}

const PARTICLE_COUNT = 88;

export function KineticCanvas({
  phase,
  progress,
  fractureToken,
  breachedState = false,
  theme = getThemeById(),
  audioActive = false,
  className = '',
}: KineticCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    phase,
    progress,
    breachedState,
    theme,
    audioActive,
    fractureIntensity: 0,
    completionWave: 0,
    smoothProgress: progress,
    focusBlend: phase === 'focusing' ? 1 : 0,
    lastFractureToken: fractureToken,
    lastPhase: phase,
  });

  useEffect(() => {
    const s = stateRef.current;
    s.phase = phase;
    s.progress = Math.max(0, Math.min(1, progress));
    s.breachedState = breachedState;
    s.theme = theme;
    s.audioActive = audioActive;

    if (fractureToken !== s.lastFractureToken) {
      s.lastFractureToken = fractureToken;
      s.fractureIntensity = 1;
    }
    if (phase === 'completed' && s.lastPhase !== 'completed') {
      s.completionWave = 1;
    }
    s.lastPhase = phase;
  }, [phase, progress, fractureToken, breachedState, theme, audioActive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const particles: Particle[] = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const layer: 0 | 1 | 2 = i % 5 === 0 ? 2 : i % 3 === 0 ? 0 : 1;
      const dir = layer === 0 ? -0.82 : layer === 1 ? 1 : 0.45;
      return {
        angle: (i / PARTICLE_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.16,
        baseRadiusOffset:
          layer === 0
            ? -14 + (Math.random() - 0.5) * 10
            : layer === 1
              ? (Math.random() - 0.5) * 20
              : 14 + Math.random() * 16,
        speed: (0.14 + Math.random() * 0.22) * dir,
        size:
          layer === 0
            ? 1.05 + Math.random() * 1.05
            : layer === 1
              ? 1.3 + Math.random() * 1.4
              : 0.9 + Math.random() * 1.0,
        phaseOffset: Math.random() * Math.PI * 2,
        fractureVx: (Math.random() - 0.5) * 52,
        fractureVy: (Math.random() - 0.5) * 52,
        layer,
        trailScale: 0.048 + Math.random() * 0.052,
        isAccent: i % 4 !== 0,
      };
    });

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        width = 0;
        height = 0;
        return;
      }
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let rafId = 0;
    let lastTime = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (width > 0 && height > 0 && !document.hidden) {
        const s = stateRef.current;
        const activeTheme = s.theme;
        const isLight = activeTheme.scheme === 'light';

        if (s.fractureIntensity > 0) {
          s.fractureIntensity = Math.max(0, s.fractureIntensity - dt * 0.7);
        }
        if (s.completionWave > 0) {
          s.completionWave = Math.max(0, s.completionWave - dt * 0.85);
        }

        const targetFocusBlend = s.phase === 'focusing' ? 1 : 0;
        s.focusBlend += (targetFocusBlend - s.focusBlend) * Math.min(1, dt * 5);
        s.smoothProgress += (s.progress - s.smoothProgress) * Math.min(1, dt * 8);

        ctx.clearRect(0, 0, width, height);

        const cx = width / 2;
        const cy = height / 2;
        const baseR = Math.min(width, height) * 0.375;
        const frac = s.fractureIntensity;
        const p = s.smoothProgress;
        const fb = s.focusBlend;
        const tSec = now * 0.001;

        const accentRgb = activeTheme.accentRgb;
        const neutralRgb = activeTheme.neutralRgb;
        const successRgb = activeTheme.successRgb;
        const dangerRgb = activeTheme.dangerRgb;

        // 1. Atmospheric Layered Halo
        let haloRgb = neutralRgb;
        let haloAlpha = isLight ? 0.03 : 0.024;
        if (frac > 0.08) {
          haloRgb = dangerRgb;
          haloAlpha = (isLight ? 0.14 : 0.11) * frac;
        } else if (s.phase === 'completed') {
          haloRgb = s.breachedState ? dangerRgb : successRgb;
          haloAlpha = isLight ? 0.11 : 0.095;
        } else if (s.phase === 'focusing') {
          haloRgb = accentRgb;
          haloAlpha = (isLight ? 0.065 : 0.045) + p * 0.07;
        }

        const breath = 1 + Math.sin(tSec * 1.35) * (s.audioActive ? 0.026 : 0.012);

        ctx.fillStyle = `rgba(${haloRgb}, ${(haloAlpha * 0.42).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 1.32 * breath, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(${haloRgb}, ${haloAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 0.94 * breath, 0, Math.PI * 2);
        ctx.fill();

        // 2. Counter-Rotating Segmented Vernier Bezel (batched into 1 stroke)
        const vernierR = baseR * 1.185;
        const vernierRot = prefersReducedMotion ? 0 : -tSec * (0.09 + fb * 0.07);
        const segmentSpan = (Math.PI * 2) / 4;
        ctx.lineCap = 'round';
        ctx.lineWidth = 1.1;
        ctx.strokeStyle =
          frac > 0.1
            ? `rgba(${dangerRgb}, ${(0.28 * frac).toFixed(3)})`
            : s.phase === 'focusing'
              ? `rgba(${accentRgb}, ${(0.18 + p * 0.18).toFixed(3)})`
              : `rgba(${neutralRgb}, ${isLight ? '0.13' : '0.075'})`;
        ctx.beginPath();
        for (let seg = 0; seg < 4; seg++) {
          const a0 = vernierRot + seg * segmentSpan + 0.14;
          const a1 = vernierRot + (seg + 1) * segmentSpan - 0.14;
          ctx.moveTo(cx + Math.cos(a0) * vernierR, cy + Math.sin(a0) * vernierR);
          ctx.arc(cx, cy, vernierR, a0, a1);
        }
        ctx.stroke();

        // 3. Precision 60-Tick Chronograph Dial (batched into 3 strokes instead of 60)
        const tickOuterR = baseR * 1.105;
        const tickCount = 60;

        // Pass A: Unlit minor ticks
        ctx.lineWidth = 0.9;
        ctx.strokeStyle =
          frac > 0.12
            ? `rgba(${dangerRgb}, ${(0.28 + frac * 0.5).toFixed(2)})`
            : `rgba(${neutralRgb}, ${isLight ? '0.09' : '0.055'})`;
        ctx.beginPath();
        for (let i = 0; i < tickCount; i++) {
          if (i % 5 === 0) continue;
          const lit =
            (s.phase === 'focusing' && i / tickCount <= p) ||
            s.phase === 'completed';
          if (lit && frac <= 0.12) continue;
          const ta = -Math.PI / 2 + (i / tickCount) * Math.PI * 2;
          const innerR = tickOuterR - 3.5;
          ctx.moveTo(cx + Math.cos(ta) * innerR, cy + Math.sin(ta) * innerR);
          ctx.lineTo(cx + Math.cos(ta) * tickOuterR, cy + Math.sin(ta) * tickOuterR);
        }
        ctx.stroke();

        // Pass B: Unlit major ticks
        ctx.lineWidth = 1.35;
        ctx.strokeStyle =
          frac > 0.12
            ? `rgba(${dangerRgb}, ${(0.35 + frac * 0.5).toFixed(2)})`
            : `rgba(${neutralRgb}, ${isLight ? '0.24' : '0.16'})`;
        ctx.beginPath();
        for (let i = 0; i < tickCount; i += 5) {
          const lit =
            (s.phase === 'focusing' && i / tickCount <= p) ||
            s.phase === 'completed';
          if (lit && frac <= 0.12) continue;
          const ta = -Math.PI / 2 + (i / tickCount) * Math.PI * 2;
          const innerR = tickOuterR - 7.5;
          ctx.moveTo(cx + Math.cos(ta) * innerR, cy + Math.sin(ta) * innerR);
          ctx.lineTo(cx + Math.cos(ta) * tickOuterR, cy + Math.sin(ta) * tickOuterR);
        }
        ctx.stroke();

        // Pass C: Lit progress ticks
        if ((s.phase === 'focusing' || s.phase === 'completed') && frac <= 0.12) {
          const litRgb =
            s.phase === 'completed'
              ? s.breachedState
                ? dangerRgb
                : successRgb
              : accentRgb;
          ctx.lineWidth = 1.3;
          ctx.strokeStyle = `rgba(${litRgb}, ${s.phase === 'completed' ? '0.72' : '0.78'})`;
          ctx.beginPath();
          for (let i = 0; i < tickCount; i++) {
            if (s.phase === 'focusing' && i / tickCount > p) continue;
            const ta = -Math.PI / 2 + (i / tickCount) * Math.PI * 2;
            const innerR = tickOuterR - (i % 5 === 0 ? 7.5 : 3.8);
            ctx.moveTo(cx + Math.cos(ta) * innerR, cy + Math.sin(ta) * innerR);
            ctx.lineTo(cx + Math.cos(ta) * tickOuterR, cy + Math.sin(ta) * tickOuterR);
          }
          ctx.stroke();
        }

        // 4. Primary Structural Track & Inner Harmonic Orbital Wave
        ctx.strokeStyle = `rgba(${neutralRgb}, ${isLight ? '0.12' : '0.075'})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx.stroke();

        const waveBaseR = baseR * 0.84;
        const waveAmp =
          (s.phase === 'focusing'
            ? (1 - p * 0.55) * (s.audioActive ? 4.2 : 2.6)
            : s.phase === 'completed'
              ? 1.2
              : 3.2) +
          frac * 8;
        const waveRgb =
          frac > 0.1
            ? dangerRgb
            : s.phase === 'completed'
              ? s.breachedState
                ? dangerRgb
                : successRgb
              : s.phase === 'focusing'
                ? accentRgb
                : neutralRgb;
        const waveAlpha =
          frac > 0.1
            ? 0.45 * frac
            : s.phase === 'focusing'
              ? 0.18 + p * 0.18
              : s.phase === 'completed'
                ? 0.25
                : isLight
                  ? 0.12
                  : 0.085;

        ctx.strokeStyle = `rgba(${waveRgb}, ${waveAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        const waveSegments = 64;
        for (let i = 0; i <= waveSegments; i++) {
          const a = (i / waveSegments) * Math.PI * 2;
          const harmonic =
            Math.sin(a * 3 + tSec * 1.45) * waveAmp * 0.62 +
            Math.cos(a * 5 - tSec * 1.05) * waveAmp * 0.38;
          const r = waveBaseR + harmonic;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();

        // 5. Expanding Dual Completion Shockwave Ripples
        if (s.completionWave > 0.01) {
          const w1 = 1 - s.completionWave;
          const waveColor = s.breachedState ? dangerRgb : successRgb;

          ctx.strokeStyle = `rgba(${waveColor}, ${(s.completionWave * 0.72).toFixed(3)})`;
          ctx.lineWidth = 2.6 * s.completionWave;
          ctx.beginPath();
          ctx.arc(cx, cy, baseR * (1 + w1 * 0.42), 0, Math.PI * 2);
          ctx.stroke();

          const w2 = Math.max(0, w1 - 0.14);
          if (w2 > 0) {
            ctx.strokeStyle = `rgba(${waveColor}, ${(s.completionWave * 0.45).toFixed(3)})`;
            ctx.lineWidth = 1.4 * s.completionWave;
            ctx.beginPath();
            ctx.arc(cx, cy, baseR * (1 + w2 * 0.28), 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // 6. Breach Radial Fracture Rays (batched into 1 stroke)
        if (frac > 0.08) {
          ctx.strokeStyle = `rgba(${dangerRgb}, ${(frac * 0.55).toFixed(3)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let rIdx = 0; rIdx < 12; rIdx++) {
            const ra = (rIdx / 12) * Math.PI * 2 + Math.sin(tSec * 8 + rIdx) * 0.08;
            const rInner = baseR * 0.94;
            const rOuter = baseR * (1.14 + frac * 0.22);
            ctx.moveTo(cx + Math.cos(ra) * rInner, cy + Math.sin(ra) * rInner);
            ctx.lineTo(cx + Math.cos(ra) * rOuter, cy + Math.sin(ra) * rOuter);
          }
          ctx.stroke();
        }

        // 7. Multi-Stage Glowing Progress Sweep + Luminous Comet Head
        if (s.phase === 'focusing' || s.phase === 'completed') {
          const startAngle = -Math.PI / 2;
          const arcProgress = s.phase === 'completed' ? 1 : Math.max(0.014, p);
          const endAngle = startAngle + arcProgress * Math.PI * 2;

          let strokeRgb = accentRgb;
          let coreAlpha = 0.62 + p * 0.38;
          if (frac > 0.1) {
            strokeRgb = dangerRgb;
            coreAlpha = 0.5 + 0.5 * frac;
          } else if (s.phase === 'completed') {
            strokeRgb = s.breachedState ? dangerRgb : successRgb;
            coreAlpha = 0.95;
          }

          ctx.lineCap = 'round';

          ctx.strokeStyle = `rgba(${strokeRgb}, ${(coreAlpha * 0.13).toFixed(3)})`;
          ctx.lineWidth = 11;
          ctx.beginPath();
          ctx.arc(cx, cy, baseR, startAngle, endAngle);
          ctx.stroke();

          ctx.strokeStyle = `rgba(${strokeRgb}, ${(coreAlpha * 0.3).toFixed(3)})`;
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          ctx.arc(cx, cy, baseR, startAngle, endAngle);
          ctx.stroke();

          ctx.strokeStyle = `rgba(${strokeRgb}, ${coreAlpha.toFixed(3)})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(cx, cy, baseR, startAngle, endAngle);
          ctx.stroke();

          if (s.phase === 'focusing' && frac <= 0.1) {
            const tipX = cx + Math.cos(endAngle) * baseR;
            const tipY = cy + Math.sin(endAngle) * baseR;

            ctx.fillStyle = `rgba(${accentRgb}, 0.24)`;
            ctx.beginPath();
            ctx.arc(tipX, tipY, 9.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(${accentRgb}, 0.65)`;
            ctx.beginPath();
            ctx.arc(tipX, tipY, 5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = isLight ? activeTheme.accent : '#FFFFFF';
            ctx.beginPath();
            ctx.arc(tipX, tipY, 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 8. Orbiting Micro-Particles & Directional Comet Trails (batched into 4 paths total!)
        const stability =
          s.phase === 'completed'
            ? 0.96
            : s.phase === 'focusing'
              ? 0.28 + p * 0.69
              : 0.12;
        const scatterScale = (1 - stability) * (1 + frac * 1.9);

        const coordsX = new Float32Array(particles.length);
        const coordsY = new Float32Array(particles.length);
        const radii = new Float32Array(particles.length);

        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          if (!prefersReducedMotion) {
            const speedMult = s.phase === 'focusing' ? 0.85 + p * 0.55 : 0.48;
            pt.angle += pt.speed * speedMult * dt;
          }

          const radialWave =
            Math.sin(tSec * 1.45 + pt.phaseOffset) * 6.0 * (1 - stability);
          const layerOffset = pt.layer === 2 ? (1 - stability) * 6 : 0;
          const r =
            baseR +
            layerOffset +
            pt.baseRadiusOffset * scatterScale +
            radialWave +
            frac * (22 + Math.abs(pt.fractureVx) * 0.65);

          const jitterX = frac * pt.fractureVx * Math.sin(tSec * 18 + i);
          const jitterY = frac * pt.fractureVy * Math.cos(tSec * 17 + i);

          coordsX[i] = cx + Math.cos(pt.angle) * r + jitterX;
          coordsY[i] = cy + Math.sin(pt.angle) * r + jitterY;
          radii[i] = r;
        }

        // Batched trails
        if (!prefersReducedMotion && frac <= 0.1) {
          const trailRgb =
            s.phase === 'completed'
              ? s.breachedState
                ? dangerRgb
                : successRgb
              : accentRgb;
          const trailAlpha = s.phase === 'focusing' ? 0.22 + p * 0.14 : 0.12;
          ctx.strokeStyle = `rgba(${trailRgb}, ${trailAlpha.toFixed(3)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let i = 0; i < particles.length; i++) {
            const pt = particles[i];
            if (pt.layer === 2) continue;
            const tailAngle =
              pt.angle - Math.sign(pt.speed) * pt.trailScale * (0.6 + fb * 0.8);
            const r = radii[i];
            ctx.moveTo(cx + Math.cos(tailAngle) * r, cy + Math.sin(tailAngle) * r);
            ctx.lineTo(coordsX[i], coordsY[i]);
          }
          ctx.stroke();
        }

        // Batched dots: Primary bucket + Accent bucket
        const primaryRgb =
          frac > 0.08
            ? dangerRgb
            : s.phase === 'completed'
              ? s.breachedState
                ? dangerRgb
                : successRgb
              : s.phase === 'focusing'
                ? accentRgb
                : neutralRgb;
        const primaryAlpha =
          frac > 0.08
            ? 0.52 + frac * 0.44
            : s.phase === 'completed'
              ? 0.72
              : s.phase === 'focusing'
                ? Math.min(0.95, 0.42 + p * 0.5)
                : isLight
                  ? 0.34
                  : 0.24;

        ctx.fillStyle = `rgba(${primaryRgb}, ${primaryAlpha.toFixed(3)})`;
        ctx.beginPath();
        for (let i = 0; i < particles.length; i++) {
          if (!particles[i].isAccent && s.phase !== 'completed' && frac <= 0.08) continue;
          const x = coordsX[i];
          const y = coordsY[i];
          const sz = particles[i].size * (s.phase === 'focusing' ? 0.94 + p * 0.22 : 0.9);
          ctx.moveTo(x + sz, y);
          ctx.arc(x, y, sz, 0, Math.PI * 2);
        }
        ctx.fill();

        if (frac <= 0.08 && s.phase !== 'completed') {
          const secondaryRgb = s.phase === 'focusing' ? neutralRgb : accentRgb;
          const secondaryAlpha =
            s.phase === 'focusing'
              ? isLight
                ? 0.42
                : 0.48
              : isLight
                ? 0.45
                : 0.38;
          ctx.fillStyle = `rgba(${secondaryRgb}, ${secondaryAlpha.toFixed(3)})`;
          ctx.beginPath();
          for (let i = 0; i < particles.length; i++) {
            if (particles[i].isAccent) continue;
            const x = coordsX[i];
            const y = coordsY[i];
            const sz = particles[i].size;
            ctx.moveTo(x + sz, y);
            ctx.arc(x, y, sz, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    if (prefersReducedMotion) {
      drawFrame(performance.now());
    } else {
      rafId = window.requestAnimationFrame(drawFrame);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="kinetic-focus-canvas"
      aria-hidden="true"
      className={`pointer-events-none block h-full w-full ${className}`}
    />
  );
}
