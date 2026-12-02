'use client';

import { useEffect, useRef, useCallback } from 'react';
import { useMotionValue, useSpring } from 'framer-motion';
import { createSeededRandom, getSeed } from '@/lib/seeded-random';

/* ── Real-galaxy background with animated star field ────────
   Base layer: NASA Hubble photo of two spiral galaxies
   (image id GSFC_20171208_Archive_e000097, public domain),
   slowly drifting + rotating for a living, orbital feel.
   Top layer: procedural twinkling stars, mouse parallax and
   shooting stars for depth.                                */

interface Star {
  x: number;
  y: number;
  size: number;
  opacity: number;
  speed: number;
  twinkleSpeed: number;
  twinklePhase: number;
  hue: number;
}

interface ShootingStar {
  x: number;
  y: number;
  length: number;
  speed: number;
  angle: number;
  opacity: number;
  life: number;
  maxLife: number;
}

/** Animate a slightly oversized galaxy image with a slow orbital drift. */
const GALAXY_DRIFT = `
@keyframes galaxy-drift {
  0%   { transform: translate(-6%, -4%) rotate(0deg)   scale(1.10); }
  25%  { transform: translate(-2%, -8%) rotate(4deg)   scale(1.16); }
  50%  { transform: translate(4%, -3%) rotate(9deg)    scale(1.22); }
  75%  { transform: translate(6%, 3%)  rotate(13deg)   scale(1.16); }
  100% { transform: translate(0%, 8%)  rotate(18deg)   scale(1.24); }
}
@keyframes galaxy-breathe {
  0%   { opacity: 0.45; }
  50%  { opacity: 0.68; }
  100% { opacity: 0.45; }
}
`;

export default function GalaxyBackgroundClient() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const starsRef = useRef<Star[]>([]);
  const shootingStarsRef = useRef<ShootingStar[]>([]);
  const mouseRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number>(0);

  const randRef = useRef(createSeededRandom(getSeed()));
  const rand = randRef.current;

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 30, damping: 30 });
  const smoothY = useSpring(mouseY, { stiffness: 30, damping: 30 });

  const initStars = useCallback((width: number, height: number) => {
    const stars: Star[] = [];
    const count = Math.min(Math.floor((width * height) / 3200), 420);
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rand() * width,
        y: rand() * height,
        size: rand() * 1.8 + 0.3,
        opacity: rand() * 0.8 + 0.2,
        speed: rand() * 0.15 + 0.02,
        twinkleSpeed: rand() * 0.02 + 0.005,
        twinklePhase: rand() * Math.PI * 2,
        hue: rand() > 0.7 ? 35 + rand() * 20 : 160 + rand() * 30,
      });
    }
    starsRef.current = stars;
  }, [rand]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.scale(dpr, dpr);
      initStars(window.innerWidth, window.innerHeight);
    };
    resize();
    window.addEventListener('resize', resize);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const handleMouse = (e: MouseEvent) => {
      mouseRef.current = { x: e.clientX, y: e.clientY };
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
    };
    if (!reducedMotion) window.addEventListener('mousemove', handleMouse);

    let time = 0;
    const animate = () => {
      time += 0.016;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      const mx = smoothX.get();
      const my = smoothY.get();
      const parallaxX = (mx - w / 2) / w;
      const parallaxY = (my - h / 2) / h;

      // Draw stars
      starsRef.current.forEach((star) => {
        const twinkle = Math.sin(time * star.twinkleSpeed * 60 + star.twinklePhase) * 0.5 + 0.5;
        const alpha = star.opacity * (0.35 + twinkle * 0.65);
        const px = star.x + parallaxX * star.size * 14;
        const py = star.y + parallaxY * star.size * 14;

        // Star glow
        if (star.size > 1.2) {
          const gradient = ctx.createRadialGradient(px, py, 0, px, py, star.size * 4);
          gradient.addColorStop(0, `hsla(${star.hue}, 60%, 80%, ${alpha * 0.3})`);
          gradient.addColorStop(1, `hsla(${star.hue}, 60%, 80%, 0)`);
          ctx.beginPath();
          ctx.arc(px, py, star.size * 4, 0, Math.PI * 2);
          ctx.fillStyle = gradient;
          ctx.fill();
        }

        // Star core
        ctx.beginPath();
        ctx.arc(px, py, star.size, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${star.hue}, 50%, 90%, ${alpha})`;
        ctx.fill();

        // Slowly drift
        star.y -= star.speed;
        if (star.y < -5) {
          star.y = h + 5;
          star.x = rand() * w;
        }
      });

      // Shooting stars
      if (!reducedMotion && rand() < 0.003) {
        shootingStarsRef.current.push({
          x: rand() * w * 0.8,
          y: rand() * h * 0.3,
          length: 80 + rand() * 120,
          speed: 8 + rand() * 6,
          angle: Math.PI / 4 + (rand() - 0.5) * 0.3,
          opacity: 1,
          life: 0,
          maxLife: 40 + rand() * 30,
        });
      }

      shootingStarsRef.current = shootingStarsRef.current.filter((s) => {
        s.life++;
        s.x += Math.cos(s.angle) * s.speed;
        s.y += Math.sin(s.angle) * s.speed;
        s.opacity = 1 - s.life / s.maxLife;

        if (s.opacity <= 0) return false;

        const tailX = s.x - Math.cos(s.angle) * s.length;
        const tailY = s.y - Math.sin(s.angle) * s.length;

        const gradient = ctx.createLinearGradient(tailX, tailY, s.x, s.y);
        gradient.addColorStop(0, `rgba(255, 255, 255, 0)`);
        gradient.addColorStop(0.7, `rgba(212, 165, 116, ${s.opacity * 0.5})`);
        gradient.addColorStop(1, `rgba(255, 255, 255, ${s.opacity * 0.9})`);

        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(s.x, s.y);
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Bright head
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${s.opacity})`;
        ctx.fill();

        return true;
      });

      if (!reducedMotion) {
        rafRef.current = requestAnimationFrame(animate);
      }
    };

    if (reducedMotion) {
      // One static frame: no rAF loop, no mouse parallax, no shooting stars.
      animate();
    } else {
      rafRef.current = requestAnimationFrame(animate);
    }

    const handleReducedResize = () => {
      resize();
      animate();
    };
    if (reducedMotion) window.addEventListener('resize', handleReducedResize);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', resize);
      window.removeEventListener('resize', handleReducedResize);
      window.removeEventListener('mousemove', handleMouse);
    };
  }, [initStars, mouseX, mouseY, smoothX, smoothY]);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: GALAXY_DRIFT }} />

      {/* Real galaxy photo — slow orbital drift + breathing opacity */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <picture className="absolute inset-[-20%]">
          {/* WebP for modern browsers, JPEG fallback */}
          <source
            type="image/webp"
            srcSet="/galaxy/galaxy-2560.webp"
            media="(min-width: 1200px)"
          />
          <source
            type="image/webp"
            srcSet="/galaxy/galaxy-2560.webp"
            media="(min-width: 700px)"
          />
          <source
            type="image/jpeg"
            srcSet="/galaxy/galaxy-2560.jpg"
            media="(min-width: 1200px)"
          />
          <source
            type="image/jpeg"
            srcSet="/galaxy/galaxy-1600.jpg"
            media="(min-width: 700px)"
          />
          <img
            src="/galaxy/galaxy-1600.jpg"
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
            style={{
              animation: 'galaxy-drift 120s ease-in-out infinite alternate, galaxy-breathe 45s ease-in-out infinite alternate',
              willChange: 'transform, opacity',
            }}
            draggable={false}
          />
        </picture>
      </div>

      {/* Procedural star field + shooting stars on top */}
      <canvas
        ref={canvasRef}
        className="fixed inset-0 z-0 pointer-events-none"
        style={{ opacity: 0.7 }}
      />
    </>
  );
}