import { useEffect, useRef } from "react";
import { PULSE_EVENT, type PulseDetail } from "../lib/pulse.ts";

interface Star {
  x: number;
  y: number;
  z: number;
  twinkle: number;
}

interface Ring {
  born: number;
  color: string;
  strength: number;
}

const INCLINATION = (52 * Math.PI) / 180; // magnetic axis vs rotation axis
const AXIS_TILT = (-18 * Math.PI) / 180; // rotation axis vs screen vertical
const SPIN = 0.9; // radians per second

/**
 * A physically-flavoured pulsar: two beams swept around a tilted rotation
 * axis, projected to 2D. When a beam swings toward the viewer it shortens
 * and flares, which is what makes a real pulsar "pulse". Every mint
 * observed on chain dispatches a pulse event that emits a shockwave ring.
 */
export function PulsarCanvas({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let visible = true;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const rings: Ring[] = [];
    const stars: Star[] = Array.from({ length: 260 }, () => ({
      x: Math.random() * 2 - 1,
      y: Math.random() * 2 - 1,
      z: Math.random() * 0.9 + 0.1,
      twinkle: Math.random() * Math.PI * 2,
    }));

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    const center = () => {
      const wide = width > 860;
      return {
        cx: (wide ? width * 0.68 : width * 0.5) + pointer.x * 14,
        cy: (wide ? height * 0.48 : height * 0.36) + pointer.y * 10,
        scale: Math.min(width, height) * (wide ? 0.62 : 0.55),
      };
    };

    const drawBeam = (cx: number, cy: number, dx: number, dy: number, len: number, alpha: number, spread: number) => {
      const angle = Math.atan2(dy, dx);
      const grad = ctx.createLinearGradient(cx, cy, cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
      grad.addColorStop(0, `rgba(255, 190, 140, ${0.75 * alpha})`);
      grad.addColorStop(0.25, `rgba(255, 107, 44, ${0.38 * alpha})`);
      grad.addColorStop(1, "rgba(255, 107, 44, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle - spread) * len, cy + Math.sin(angle - spread) * len);
      ctx.lineTo(cx + Math.cos(angle + spread) * len, cy + Math.sin(angle + spread) * len);
      ctx.closePath();
      ctx.fill();
    };

    const frame = (now: number) => {
      const t = now / 1000;
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const { cx, cy, scale } = center();

      // Stars drift slowly around the pulsar, nearer ones faster.
      const drift = t * 0.012;
      for (const star of stars) {
        const a = drift * star.z;
        const x = star.x * Math.cos(a) - star.y * Math.sin(a);
        const y = star.x * Math.sin(a) + star.y * Math.cos(a);
        const sx = width / 2 + x * width * 0.75 - pointer.x * 20 * star.z;
        const sy = height / 2 + y * height * 0.75 - pointer.y * 14 * star.z;
        if (sx < -4 || sx > width + 4 || sy < -4 || sy > height + 4) continue;
        const tw = 0.55 + 0.45 * Math.sin(t * 1.3 + star.twinkle);
        ctx.fillStyle = `rgba(242, 239, 232, ${0.55 * star.z * tw})`;
        ctx.fillRect(sx, sy, star.z * 1.6, star.z * 1.6);
      }

      // Beam direction in 3D (y up, z toward viewer), then axis tilt.
      const phase = t * SPIN;
      const bx0 = Math.sin(INCLINATION) * Math.cos(phase);
      const by0 = Math.cos(INCLINATION);
      const bz = Math.sin(INCLINATION) * Math.sin(phase);
      const bx = bx0 * Math.cos(AXIS_TILT) - by0 * Math.sin(AXIS_TILT);
      const by = -(bx0 * Math.sin(AXIS_TILT) + by0 * Math.cos(AXIS_TILT));
      const projected = Math.hypot(bx, by);
      const flare = Math.max(0, bz) ** 6; // beam sweeping across the viewer

      ctx.globalCompositeOperation = "lighter";

      // Magnetosphere: field-line ellipses around the magnetic axis.
      const fieldAngle = Math.atan2(by, bx);
      for (let i = 1; i <= 4; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(fieldAngle);
        ctx.strokeStyle = `rgba(242, 239, 232, ${0.07 - i * 0.012})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0, 0, scale * 0.09 * i, scale * 0.045 * i * (0.6 + projected * 0.4), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Twin beams: the far one is dimmer.
      const len = scale * (0.55 + projected * 0.75);
      const spread = 0.06 + (1 - projected) * 0.14;
      drawBeam(cx, cy, bx, by, len, 0.65 + flare * 0.9, spread);
      drawBeam(cx, cy, -bx, -by, len, 0.35 + Math.max(0, -bz) ** 6 * 0.9, spread);

      // Core glow, brighter during a flare.
      const coreR = scale * (0.12 + flare * 0.05);
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      core.addColorStop(0, "rgba(255, 255, 255, 1)");
      core.addColorStop(0.18, "rgba(255, 226, 200, 0.85)");
      core.addColorStop(0.45, `rgba(255, 107, 44, ${0.28 + flare * 0.25})`);
      core.addColorStop(1, "rgba(255, 107, 44, 0)");
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      // Shockwave rings from on-chain mints (and a slow heartbeat).
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        const age = (now - ring.born) / 2600;
        if (age >= 1) {
          rings.splice(i, 1);
          continue;
        }
        const eased = 1 - (1 - age) ** 3;
        ctx.strokeStyle = ring.color.replace("ALPHA", String((1 - age) * 0.7 * ring.strength));
        ctx.lineWidth = 1.5 + (1 - age) * 3 * ring.strength;
        ctx.beginPath();
        ctx.arc(cx, cy, scale * 0.04 + eased * scale * 0.95 * ring.strength, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Faint whole-scene flash when the beam crosses the line of sight.
      if (flare > 0.02) {
        ctx.fillStyle = `rgba(255, 140, 80, ${flare * 0.045})`;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.globalCompositeOperation = "source-over";

      if (!reduced && visible) raf = requestAnimationFrame(frame);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    };

    const onPulse = (event: Event) => {
      const detail = (event as CustomEvent<PulseDetail>).detail;
      rings.push({
        born: performance.now(),
        color: detail?.tone === "signal" ? "rgba(124, 247, 212, ALPHA)" : "rgba(255, 150, 90, ALPHA)",
        strength: detail?.strength ?? 1,
      });
      if (reduced) start();
    };

    const heartbeat = window.setInterval(() => {
      rings.push({ born: performance.now(), color: "rgba(242, 239, 232, ALPHA)", strength: 0.45 });
    }, 4200);

    const onPointer = (event: PointerEvent) => {
      pointer.tx = (event.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = (event.clientY / window.innerHeight - 0.5) * 2;
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && !document.hidden;
      if (visible) start();
    });
    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) start();
    };

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reduced) start();
    });

    resize();
    resizeObserver.observe(canvas);
    observer.observe(canvas);
    window.addEventListener(PULSE_EVENT, onPulse);
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    start();

    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(heartbeat);
      resizeObserver.disconnect();
      observer.disconnect();
      window.removeEventListener(PULSE_EVENT, onPulse);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
