'use client';

import React, { useEffect, useRef } from 'react';

interface WinterBackgroundProps {
  /** Show the sky and mountain ridges as well as the snow. */
  landscape?: boolean;
  /** Snowflakes per 100,000 square pixels. */
  density?: number;
  /** A full snowfall with some large, near flakes. */
  heavy?: boolean;
}

interface Flake { x: number; y: number; r: number; speed: number; sway: number; phase: number }

/** Falling snow, with mountain ridges on the entrance pages. Colours come from globals.css. */
export default function WinterBackground({ landscape = false, density = 5, heavy = false }: WinterBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let frame = 0;
    let last = 0;
    let color = '';
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = color;
      for (const f of flakes) {
        ctx.globalAlpha = Math.min(0.95, 0.35 + (f.r / 3) * 0.6);
        ctx.beginPath();
        ctx.arc(f.x + Math.sin(f.phase) * f.sway, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < 33) return; // about 30 frames a second is enough for snow
      const step = Math.min((now - last) / 1000, 0.1);
      last = now;
      for (const f of flakes) {
        f.y += f.speed * step;
        f.phase += step * 0.7;
        if (f.y > height + 5) { f.y = -5; f.x = Math.random() * width; }
      }
      draw();
    };

    const restart = () => {
      cancelAnimationFrame(frame);
      if (still.matches || document.hidden) draw();
      else frame = requestAnimationFrame(tick);
    };

    const readColor = () => {
      color = getComputedStyle(canvas).getPropertyValue('--snow').trim() || '#ffffff';
      draw();
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = heavy
        ? Math.min(320, Math.max(90, Math.round((width * height) / 4500)))
        : Math.min(140, Math.round((width * height * density) / 100_000));
      flakes = Array.from({ length: count }, () => {
        // squaring keeps most flakes small, with a few large ones up close
        const r = heavy ? 1 + Math.random() ** 2 * 4.5 : 0.8 + Math.random() * 2.2; // bigger flakes are nearer, so they fall faster
        return { x: Math.random() * width, y: Math.random() * height, r, speed: 12 + r * 14, sway: 6 + Math.random() * 14, phase: Math.random() * 6 };
      });
      draw();
    };

    resize();
    readColor();
    restart();
    const themeWatcher = new MutationObserver(readColor);
    themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', restart);
    still.addEventListener('change', restart);

    return () => {
      cancelAnimationFrame(frame);
      themeWatcher.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', restart);
      still.removeEventListener('change', restart);
    };
  }, [density, heavy]);

  return (
    <div className={`fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none ${landscape ? 'winter-sky' : ''} ${heavy ? 'winter-heavy' : ''}`} aria-hidden="true">
      {landscape && (
        <svg className="absolute bottom-0 left-0 w-full h-[46vh] translate-y-20 overflow-visible" viewBox="0 0 1440 560" preserveAspectRatio="xMidYMax slice">
          <path fill="var(--ridge-far)" d="M0 300 L110 214 L176 256 L300 120 L372 196 L430 160 L560 282 L668 196 L742 250 L880 92 L968 188 L1030 150 L1156 270 L1262 178 L1340 232 L1440 156 V560 H0Z" />
          <path fill="var(--ridge-snow)" d="M300 120 L372 196 L340 190 L318 210 L292 178 L262 200 L238 188Z M880 92 L968 188 L930 180 L902 210 L872 168 L838 196 L802 181Z M1262 178 L1306 210 L1280 208 L1258 226 L1236 201Z M110 214 L146 237 L124 240 L104 252 L80 238Z" />
          <path fill="var(--ridge-mid)" d="M0 398 L142 312 L246 366 L396 268 L520 356 L642 306 L800 402 L948 300 L1074 370 L1214 286 L1338 360 L1440 318 V560 H0Z" />
          <path fill="var(--ridge-near)" d="M0 470 C180 408 330 420 500 462 S860 516 1040 456 S1330 408 1440 440 V560 H0Z" />
        </svg>
      )}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
