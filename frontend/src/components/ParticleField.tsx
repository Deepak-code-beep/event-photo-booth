import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  radius: number;
  speed: number;
  drift: number;
  alpha: number;
  hue: number;
}

const HUES = [38, 200, 145, 6];

/**
 * Lightweight drifting embers behind the whole booth UI. Canvas based so it
 * stays cheap on a booth PC, and it stops entirely under reduced motion.
 */
export function ParticleField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let particles: Particle[] = [];

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * ratio);
      canvas.height = Math.floor(window.innerHeight * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);

      const count = reduceMotion ? 0 : Math.min(90, Math.round(window.innerWidth / 22));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        radius: 0.6 + Math.random() * 2.2,
        speed: 0.08 + Math.random() * 0.35,
        drift: (Math.random() - 0.5) * 0.25,
        alpha: 0.15 + Math.random() * 0.45,
        hue: HUES[Math.floor(Math.random() * HUES.length)]
      }));
    };

    const render = () => {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (const particle of particles) {
        particle.y -= particle.speed;
        particle.x += particle.drift;
        if (particle.y < -10) {
          particle.y = window.innerHeight + 10;
          particle.x = Math.random() * window.innerWidth;
        }
        context.beginPath();
        context.fillStyle = `hsla(${particle.hue}, 85%, 62%, ${particle.alpha})`;
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fill();
      }
      frame = window.requestAnimationFrame(render);
    };

    resize();
    window.addEventListener('resize', resize);
    if (!reduceMotion) frame = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="particle-field" aria-hidden="true" />;
}
