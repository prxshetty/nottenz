"use client";

import { useEffect, useRef } from "react";

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  sway: number;
  phase: number;
  spin: number;
  alpha: number;
  plain: boolean;
}

interface WindowLight {
  x: number;
  y: number;
  size: number;
  colorIndex: number;
  alpha: number;
  freq: number;
  phase: number;
}

const PALETTES = {
  dark: { flake: "#eaf2fd", ground: "#d9e7f6", lights: ["#ffd76a", "#ffb84d", "#fff0a8", "#ffc46b"] },
  light: { flake: "#728cae", ground: "#ffffff", lights: ["#5b7ca6", "#48688f", "#718fb5", "#3f5f86"] },
} as const;

const hexToRgb = (hex: string) => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const mixHex = (light: string, dark: string, night: number) => {
  const a = hexToRgb(light);
  const b = hexToRgb(dark);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * night)}, ${Math.round(a[1] + (b[1] - a[1]) * night)}, ${Math.round(a[2] + (b[2] - a[2]) * night)})`;
};

const COL_W = 6;
const MAX_GROUND = 34;

export default function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flakesRef = useRef<Flake[]>([]);
  const groundRef = useRef<Float32Array>(new Float32Array(0));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const root = document.documentElement;
    let isLight = root.dataset.theme === "light";
    let night = isLight ? 0 : 1;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let flakes = flakesRef.current;
    let lights: WindowLight[] = [];
    let ground = groundRef.current;
    let pixels: Uint8ClampedArray | null = null;
    let raf = 0;
    let last = performance.now();
    let t = 0;
    let cancelled = false;

    // Snow fades out across the central content zone so it never sits on
    // the headline, form, or buttons.
    const zoneFade = (x: number, y: number, w: number, h: number) => {
      const x0 = w * 0.3;
      const x1 = w * 0.7;
      const y0 = h * 0.26;
      const y1 = h * 0.74;
      const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
      const dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0;
      const f = Math.min(1, Math.max(dx, dy) / 70);
      return f * f * (3 - 2 * f);
    };

    const seedFlakes = (w: number, h: number) => {
      const count = Math.min(130, Math.max(40, Math.round((w * h) / 16000)));
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 3 + Math.random() * 4,
        speed: 16 + Math.random() * 44,
        sway: 6 + Math.random() * 18,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.6,
        alpha: 0.5 + Math.random() * 0.5,
        plain: Math.random() < 0.3,
      }));
      const cols = Math.ceil(w / COL_W);
      const next = new Float32Array(cols);
      for (let i = 0; i < cols; i++) next[i] = ground[i] ?? 0;
      ground = next;
      flakesRef.current = flakes;
      groundRef.current = ground;
    };

    // Building detection from the backdrop pixels: fit the sky gradient
    // from top rows, trace the skyline per column (first sustained
    // deviation), and accept only below-skyline pixels that deviate from
    // the expected sky colour (rejects sky under floating islands too).
    let skyline: Int16Array | null = null;
    let skyFit: { a: number; b: number }[] | null = null;
    const skyDev = (x: number, y: number) => {
      if (!pixels || !skyFit) return 0;
      const i = (y * canvas.width + x) * 4;
      let dev = 0;
      for (let c = 0; c < 3; c++) {
        const exp = Math.max(0, Math.min(255, skyFit[c].a + skyFit[c].b * y));
        dev = Math.max(dev, Math.abs(pixels[i + c] - exp));
      }
      return dev;
    };
    const isBuilding = (x: number, y: number) => {
      if (!pixels || !skyline) return y > canvas.height * 0.82;
      if (y < skyline[x] - 2) return false;
      const cx = (dx: number) => Math.max(0, Math.min(canvas.width - 1, x + dx));
      const cy = (dy: number) => Math.max(0, Math.min(canvas.height - 1, y + dy));
      return (
        skyDev(x, y) > 10 &&
        skyDev(cx(-3), y) > 10 &&
        skyDev(cx(3), y) > 10 &&
        skyDev(x, cy(-3)) > 10 &&
        skyDev(x, cy(3)) > 10
      );
    };

    const seedLights = (w: number, h: number) => {
      const target = Math.round(w / 16);
      lights = [];
      for (let tries = 0; tries < target * 40 && lights.length < target; tries++) {
        const x = Math.random() * w;
        const y = h * (0.52 + Math.random() * 0.46);
        if (!isBuilding(Math.floor(x), Math.floor(y))) continue;
        // Match the backdrop img's left-to-right mask fade, and keep
        // lights out of the central content zone.
        const fade = Math.min(1, x / (w * 0.35)) * zoneFade(x, y, w, h);
        lights.push({
          x: Math.round(x),
          y: Math.round(y),
          size: Math.random() < 0.7 ? 2 : 3,
          colorIndex: Math.floor(Math.random() * PALETTES.light.lights.length),
          alpha: (0.35 + Math.random() * 0.5) * fade,
          freq: 0.4 + Math.random() * 1.6,
          phase: Math.random() * Math.PI * 2,
        });
      }
    };

    const buildMask = (img: HTMLImageElement) => {
      const w = canvas.width;
      const h = canvas.height;
      if (!w || !h) return;
      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const octx = off.getContext("2d");
      if (!octx) return;
      // Replicate CSS object-cover + object-center of the backdrop img.
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      octx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      pixels = octx.getImageData(0, 0, w, h).data;
      // Fit sky gradient from top rows, then trace skyline per column.
      const rowMed: number[][] = [];
      const yTop = Math.floor(h * 0.35);
      for (let y = 0; y < yTop; y += 4) {
        const chans: number[][] = [[], [], []];
        for (let x = 0; x < w; x += 4) {
          const i = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) chans[c].push(pixels[i + c]);
        }
        rowMed.push(
          chans.map((arr) => {
            arr.sort((a, b) => a - b);
            return arr[Math.floor(arr.length / 2)];
          }),
        );
      }
      skyFit = [0, 1, 2].map((c) => {
        let sy = 0, sv = 0, syy = 0, syv = 0;
        const n = rowMed.length;
        rowMed.forEach((m, i) => {
          const y = i * 4;
          sy += y; sv += m[c]; syy += y * y; syv += y * m[c];
        });
        const den = n * syy - sy * sy;
        const b = den ? (n * syv - sy * sv) / den : 0;
        return { a: (sv - b * sy) / n, b };
      });
      skyline = new Int16Array(w);
      for (let x = 0; x < w; x++) {
        let run = 0;
        let start = h;
        for (let y = 0; y < h; y++) {
          if (skyDev(x, y) > 14) {
            run++;
            if (run >= 14) { start = y - 13; break; }
          } else run = 0;
        }
        skyline[x] = Math.min(start, Math.floor(h * 0.8));
      }
      seedLights(w, h);
    };

    const img = new Image();
    img.onload = () => {
      if (!cancelled && canvas.width) buildMask(img);
    };
    img.src = "/badges/haven_dark.jpeg";

    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      const resized = canvas.width !== w || canvas.height !== h;
      canvas.width = w;
      canvas.height = h;
      if (!flakes.length) seedFlakes(w, h);
      if (resized) {
        if (pixels && img.complete && img.naturalWidth) buildMask(img);
        else seedLights(w, h);
        const cols = Math.ceil(w / COL_W);
        if (ground.length !== cols) {
          const next = new Float32Array(cols);
          for (let i = 0; i < cols; i++) next[i] = ground[i] ?? 0;
          ground = next;
          groundRef.current = ground;
        }
      }
    };

    const drawFlake = (f: Flake, fx: number, color: string) => {
      const x = Math.round(fx);
      const y = Math.round(f.y);
      if (f.plain) {
        ctx.fillStyle = color;
        ctx.fillRect(x - 1, y - 1, 2, 2);
        return;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = f.phase + f.spin * t + (i * Math.PI) / 3;
        ctx.moveTo(Math.round(x - Math.cos(a) * f.r), Math.round(y - Math.sin(a) * f.r));
        ctx.lineTo(Math.round(x + Math.cos(a) * f.r), Math.round(y + Math.sin(a) * f.r));
      }
      ctx.stroke();
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const target = isLight ? 0 : 1;
      night += (target - night) * (1 - Math.exp(-4.2 * dt));
      if (Math.abs(target - night) < 0.002) night = target;
      const flakeColor = mixHex(PALETTES.light.flake, PALETTES.dark.flake, night);
      const groundColor = mixHex(PALETTES.light.ground, PALETTES.dark.ground, night);
      const lightColors = PALETTES.light.lights.map((c, i) => mixHex(c, PALETTES.dark.lights[i], night));
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      for (const l of lights) {
        ctx.globalAlpha = l.alpha * (0.6 + 0.4 * Math.sin(t * l.freq + l.phase));
        ctx.fillStyle = lightColors[l.colorIndex];
        ctx.fillRect(l.x, l.y, l.size, l.size);
      }

      // Day melts the pile away; night snow keeps accumulating.
      if (isLight) {
        const melt = Math.exp(-2.4 * dt);
        for (let i = 0; i < ground.length; i++) {
          ground[i] *= melt;
          if (ground[i] < 0.05) ground[i] = 0;
        }
      }

      // Accumulated snow along the bottom edge.
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = groundColor;
      for (let i = 0; i < ground.length; i++) {
        const gh = ground[i];
        if (gh > 0.5) ctx.fillRect(i * COL_W, Math.round(h - gh), COL_W + 1, Math.ceil(gh));
      }

      for (const f of flakes) {
        f.y += f.speed * dt;
        f.phase += dt * 1.4;
        const fx = f.x + Math.sin(f.phase) * f.sway;
        const col = Math.max(0, Math.min(ground.length - 1, Math.floor(fx / COL_W)));
        if (f.y >= h - ground[col] - f.r) {
          if (!isLight) {
            const deposit = 2.2 + f.r * 0.6;
            ground[col] = Math.min(MAX_GROUND, ground[col] + deposit);
            if (col > 0) ground[col - 1] = Math.min(MAX_GROUND, ground[col - 1] + deposit * 0.35);
            if (col < ground.length - 1) ground[col + 1] = Math.min(MAX_GROUND, ground[col + 1] + deposit * 0.35);
          }
          f.y = -8;
          f.x = Math.random() * w;
          continue;
        }
        const fade = zoneFade(fx, f.y, w, h);
        if (fade < 0.03) continue;
        ctx.globalAlpha = f.alpha * fade;
        drawFlake(f, fx, flakeColor);
      }
      ctx.globalAlpha = 1;
      if (!reduced) raf = requestAnimationFrame(draw);
    };

    const observer = new MutationObserver(() => {
      isLight = root.dataset.theme === "light";
      if (reduced) {
        night = isLight ? 0 : 1;
        draw(performance.now());
      }
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });

    resize();
    raf = requestAnimationFrame(draw);
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    window.addEventListener("resize", resize);
    return () => {
      cancelled = true;
      observer.disconnect();
      flakesRef.current = flakes;
      groundRef.current = ground;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="home-snow pixelated pointer-events-none absolute inset-0 h-full w-full" />;
}
