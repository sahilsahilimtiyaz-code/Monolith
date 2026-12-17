import type { FocusSession } from '../types/monolith';
import { formatDurationLabel } from './focusMath';
import { getThemeById, type ThemePalette } from './themes';

export interface GeneratedReceipt {
  dataUrl: string;
  blob: Blob | null;
  filename: string;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : ['Deep Focus Block'];
}

export async function generateFocusReceiptPng(
  session: FocusSession,
  focusScore: number,
  theme: ThemePalette = getThemeById()
): Promise<GeneratedReceipt> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed cleanly if fonts API rejects
    }
  }

  const W = 1080;
  const H = 1920;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas for receipt');
  }

  const isUnbroken = session.status === 'UNBROKEN';
  const statusRgb = isUnbroken ? theme.successRgb : theme.dangerRgb;
  const statusColor = isUnbroken ? theme.successText : theme.dangerText;
  const accentGlow = `rgba(${statusRgb}, 0.16)`;

  // 1. Theme Background
  ctx.fillStyle = theme.bgCanvas;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient glow behind orbital emblem
  const glow = ctx.createRadialGradient(W / 2, 540, 40, W / 2, 540, 420);
  glow.addColorStop(0, accentGlow);
  glow.addColorStop(1, `rgba(${theme.neutralRgb}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 120, W, 840);

  // Architectural outer frame
  ctx.strokeStyle = theme.borderSubtle;
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, W - 112, H - 112);

  // Top Header: MONOLITH + Date
  const dateObj = new Date(session.endedAt);
  const formattedDate = dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  ctx.fillStyle = theme.textPrimary;
  ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MONOLITH', 110, 148);

  ctx.fillStyle = theme.textSecondary;
  ctx.font = '500 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(formattedDate, W - 110, 148);

  // Hairline divider
  ctx.strokeStyle = theme.borderSubtle;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(110, 196);
  ctx.lineTo(W - 110, 196);
  ctx.stroke();

  // Orbital Kinetic Emblem Ring
  const cx = W / 2;
  const cy = 530;
  const ringR = 205;

  ctx.strokeStyle = theme.borderSubtle;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = statusColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, -Math.PI / 2, Math.PI * 1.5);
  ctx.stroke();

  // Particle dots around ring
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2;
    const jitter = ((i * 17) % 11) - 5;
    const px = cx + Math.cos(angle) * (ringR + jitter);
    const py = cy + Math.sin(angle) * (ringR + jitter);
    ctx.fillStyle =
      i % 3 === 0 ? statusColor : `rgba(${theme.neutralRgb}, 0.58)`;
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center Duration inside ring
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.textSecondary;
  ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('VERIFIED FOCUS', cx, cy - 42);

  ctx.fillStyle = theme.textPrimary;
  ctx.font = '600 84px "JetBrains Mono", monospace';
  ctx.fillText(formatDurationLabel(session.actualDurationSec), cx, cy + 40);

  ctx.fillStyle = statusColor;
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText(session.status, cx, cy + 96);

  // Goal Completed Section
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.textSecondary;
  ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Goal Completed', 110, 860);

  ctx.fillStyle = theme.textPrimary;
  ctx.font = '600 54px "Plus Jakarta Sans", sans-serif';
  const goalLines = wrapLines(ctx, session.goal, W - 220, 3);
  goalLines.forEach((line, idx) => {
    ctx.fillText(line, 110, 932 + idx * 70);
  });

  // Micro-steps summary if present
  const stepBaseY = 932 + goalLines.length * 70 + 30;
  if (session.microSteps.length > 0) {
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
    session.microSteps.slice(0, 4).forEach((step, idx) => {
      const mark = step.done ? '[x]' : '[ ]';
      ctx.fillText(`${mark}  ${step.text}`, 110, stepBaseY + idx * 42);
    });
  }

  // Bottom Metrics Grid Card
  const cardY = 1320;
  const cardH = 360;
  ctx.fillStyle = theme.bgCard;
  ctx.strokeStyle = theme.borderSubtle;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(110, cardY, W - 220, cardH, 32);
  ctx.fill();
  ctx.stroke();

  const metrics: Array<{ label: string; value: string; color: string }> = [
    {
      label: 'Duration',
      value: formatDurationLabel(session.actualDurationSec),
      color: theme.textPrimary,
    },
    {
      label: 'Distractions',
      value: session.breaches === 0 ? '0 Distractions' : `${session.breaches} Breaches`,
      color: session.breaches === 0 ? theme.successText : theme.dangerText,
    },
    {
      label: 'Focus Score',
      value: `${focusScore}/100`,
      color: theme.accentText,
    },
  ];

  metrics.forEach((m, idx) => {
    const rowY = cardY + 95 + idx * 105;
    if (idx > 0) {
      ctx.strokeStyle = theme.borderSubtle;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(156, rowY - 56);
      ctx.lineTo(W - 156, rowY - 56);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.textSecondary;
    ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(m.label, 156, rowY);

    ctx.textAlign = 'right';
    ctx.fillStyle = m.color;
    ctx.font = '600 34px "JetBrains Mono", monospace';
    ctx.fillText(m.value, W - 156, rowY);
  });

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.textMuted;
  ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Built on MONOLITH  •  Free Forever', cx, 1790);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );

  return {
    dataUrl,
    blob,
    filename: `monolith-receipt-${session.dateKey}.png`,
  };
}
