import { useEffect, useRef } from 'react';

const GLYPHS = [
  '@', '#', '$', '%', '&', '*', '+', '=', '/', '\\',
  '<', '>', '{', '}', '[', ']', '0', '1', '~', ':', ';',
];

function getResponsiveCount(viewportWidth) {
  // Mobile (<640px): ~25, Tablet (640-1023px): ~50, Desktop (>=1024px): ~80
  if (viewportWidth < 640) return 25;
  if (viewportWidth < 1024) return 50;
  return 80;
}

function createParticles(width, height, count) {
  const particles = [];

  for (let i = 0; i < count; i += 1) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      char: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
      size: width < 640 ? 11 + Math.floor(Math.random() * 8) : 12 + Math.floor(Math.random() * 11),
      baseAlpha: 0.06 + Math.random() * 0.14,
      peakAlpha: 0.3 + Math.random() * 0.58,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 2.1,
      driftY: (Math.random() - 0.5) * 6,
      mutateTimer: 0.5 + Math.random() * 3.5,
    });
  }

  return particles;
}

export default function AsciiBackground({ opacity = 1, maxCount }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = motionQuery.matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let particles = [];
    let frameId = null;
    let lastTime = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const baseCount = getResponsiveCount(width);
      const count = typeof maxCount === 'number' ? Math.min(baseCount, maxCount) : baseCount;
      particles = createParticles(width, height, count);
    };

    const drawFrame = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];

        if (!prefersReducedMotion) {
          p.phase += dt * p.speed;
          p.y += p.driftY * dt;
          if (p.y < -20) p.y = height + 20;
          if (p.y > height + 20) p.y = -20;

          p.mutateTimer -= dt;
          if (p.mutateTimer <= 0) {
            p.char = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
            p.mutateTimer = 0.6 + Math.random() * 4.0;
          }
        }

        const wave = (Math.sin(p.phase) + 1) / 2;
        const sparkle = Math.pow(wave, 3.2);
        const alpha = (p.baseAlpha + (p.peakAlpha - p.baseAlpha) * sparkle) * opacity;

        ctx.font = `${p.size}px "JetBrains Mono", ui-monospace, monospace`;

        if (sparkle > 0.68) {
          ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
          ctx.shadowBlur = sparkle > 0.85 ? 14 : 9;
        } else {
          ctx.shadowBlur = 0;
        }

        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        ctx.fillText(p.char, p.x, p.y);
      }

      ctx.shadowBlur = 0;

      if (!prefersReducedMotion) {
        frameId = window.requestAnimationFrame(drawFrame);
      }
    };

    const handleMotionChange = (event) => {
      prefersReducedMotion = event.matches;
      if (prefersReducedMotion && frameId !== null) {
        window.cancelAnimationFrame(frameId);
        frameId = null;
        drawFrame(performance.now());
      } else if (!prefersReducedMotion && frameId === null) {
        lastTime = performance.now();
        frameId = window.requestAnimationFrame(drawFrame);
      }
    };

    resize();
    drawFrame(performance.now());

    window.addEventListener('resize', resize);
    if (motionQuery.addEventListener) {
      motionQuery.addEventListener('change', handleMotionChange);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (motionQuery.removeEventListener) {
        motionQuery.removeEventListener('change', handleMotionChange);
      }
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [opacity, maxCount]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 h-full w-full pointer-events-none select-none bg-black"
    />
  );
}
