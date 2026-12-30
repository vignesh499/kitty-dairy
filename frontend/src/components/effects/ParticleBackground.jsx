import { useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';

/**
 * AnimatedMeshGradient
 * ─────────────────────────────────────────────────────────────────────
 * Renders 6 soft colour blobs on a lightweight quarter-resolution canvas
 * that scales smoothly across the viewport. Because radial gradients are
 * already soft-edged, we avoid expensive full-screen CSS blur filters —
 * delivering the exact same dreamy mesh look at a silky 60fps with tiny
 * GPU/battery usage. Automatically pauses when the tab is hidden.
 */

const RENDER_SCALE = 0.25;

export default function ParticleBackground() {
  const canvasRef = useRef(null);
  const { user }  = useAuth();
  const isDark    = user?.preferences?.theme === 'dark';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let W = 0;
    let H = 0;
    let animId = null;
    let t = 0;
    let paused = document.hidden;

    const BLOBS_LIGHT = [
      [255, 182, 218], // rose pink
      [200, 162, 255], // soft purple
      [255, 213, 178], // peach
      [178, 220, 255], // sky blue
      [230, 180, 255], // lilac
      [255, 230, 178], // warm cream
    ];
    const BLOBS_DARK = [
      [180,  60, 120], // deep rose
      [100,  40, 180], // violet
      [ 60,  20, 140], // indigo
      [140,  40, 180], // plum
      [200,  60, 100], // magenta
      [ 80,  60, 200], // cobalt
    ];
    const palette = isDark ? BLOBS_DARK : BLOBS_LIGHT;

    const blobs = palette.map((col, i) => ({
      col,
      cx: 0,
      cy: 0,
      rx: 0,
      ry: 0,
      radius: 0,
      speed: 0.002 + i * 0.0004,
      phase: (Math.PI * 2 * i) / palette.length,
    }));

    const layout = () => {
      W = Math.max(1, Math.round(window.innerWidth * RENDER_SCALE));
      H = Math.max(1, Math.round(window.innerHeight * RENDER_SCALE));
      canvas.width = W;
      canvas.height = H;
      const base = Math.min(W, H);
      blobs.forEach((b, i) => {
        b.cx = W * (0.15 + (i % 3) * 0.35);
        b.cy = H * (0.2 + Math.floor(i / 3) * 0.55);
        b.rx = W * (0.22 + 0.08 * (i % 2));
        b.ry = H * (0.18 + 0.07 * (i % 3));
        b.radius = base * (0.62 + 0.1 * (i % 3));
      });
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const angle = t * b.speed + b.phase;
        const x = b.cx + Math.cos(angle) * b.rx;
        const y = b.cy + Math.sin(angle * 0.73) * b.ry;
        const [r, g, bl] = b.col;

        const grad = ctx.createRadialGradient(x, y, 0, x, y, b.radius);
        grad.addColorStop(0, isDark ? `rgba(${r},${g},${bl},0.52)` : `rgba(${r},${g},${bl},0.50)`);
        grad.addColorStop(0.4, isDark ? `rgba(${r},${g},${bl},0.20)` : `rgba(${r},${g},${bl},0.18)`);
        grad.addColorStop(0.75, isDark ? `rgba(${r},${g},${bl},0.05)` : `rgba(${r},${g},${bl},0.04)`);
        grad.addColorStop(1, `rgba(${r},${g},${bl},0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, b.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = () => {
      if (paused) {
        animId = null;
        return;
      }
      t += 1;
      drawFrame();
      animId = requestAnimationFrame(loop);
    };

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused && !prefersReduced && animId === null) {
        animId = requestAnimationFrame(loop);
      }
    };

    layout();
    drawFrame();

    window.addEventListener('resize', layout, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    if (!prefersReduced) {
      animId = requestAnimationFrame(loop);
    }

    return () => {
      if (animId !== null) cancelAnimationFrame(animId);
      window.removeEventListener('resize', layout);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isDark]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none"
      style={{
        zIndex: 0,
        opacity: isDark ? 0.85 : 0.72,
        willChange: 'transform',
        transform: 'translateZ(0)',
      }}
    />
  );
}
