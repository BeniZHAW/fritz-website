/**
 * Gewuerzstaub, der beim Aufsetzen des Deckels aus der Dose stiebt (Seite /merci).
 * Zwei Schichten auf einem Canvas: weiche Schwaden, die aufquellen und verwehen, und viele feine Koerner,
 * die schnell herausschiessen, von der Luft gebremst werden und langsam absinken.
 * Farben: --color-spice-* in tokens.css, aus den Produktionsfotos gemessen.
 */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  color: number;
}

const GRAINS = 950;
const PUFFS = 120;

const random = (min: number, max: number) => min + Math.random() * (max - min);

/** Weicher Fleck als Vorlage fuer die Schwaden, einmal pro Farbe gezeichnet. */
function softSprite(color: string): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const ctx = sprite.getContext('2d')!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.45, `color-mix(in srgb, ${color} 45%, transparent)`);
  gradient.addColorStop(1, `color-mix(in srgb, ${color} 0%, transparent)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return sprite;
}

/**
 * @param rim Mitte des Deckelrands und Radien der Oeffnung, in CSS-Pixeln auf dem Canvas
 * @returns Startet die Wolke, eine laufende wird ersetzt
 */
export function setupSpiceDust(canvas: HTMLCanvasElement, rim: { x: number; y: number; rx: number; ry: number }): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const style = getComputedStyle(document.documentElement);
  const colors = ['dark', 'mid', 'base', 'light'].map((name) => style.getPropertyValue(`--color-spice-${name}`).trim());
  const sprites = colors.map(softSprite);
  let frame = 0;

  return () => {
    cancelAnimationFrame(frame);
    const [width, height] = [canvas.clientWidth, canvas.clientHeight];
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.scale(ratio, ratio);

    /** Startpunkt rund um den Rand, Richtung nach aussen. */
    const spawn = (speed: number, lift: number): Pick<Particle, 'x' | 'y' | 'vx' | 'vy'> => {
      const angle = random(0, Math.PI * 2);
      return {
        x: rim.x + Math.cos(angle) * rim.rx,
        y: rim.y + Math.sin(angle) * rim.ry,
        vx: Math.cos(angle) * speed + random(-20, 20),
        vy: Math.sin(angle) * speed * 0.2 - lift,
      };
    };
    const puffs: Particle[] = Array.from({ length: PUFFS }, () => ({
      ...spawn(random(40, 330), random(0, 170)),
      size: random(12, 27),
      alpha: random(0.14, 0.32),
      life: random(1.2, 2.8),
      color: Math.floor(random(0, 3)),
    }));
    const grains: Particle[] = Array.from({ length: GRAINS }, () => ({
      ...spawn(random(20, 560) * random(0.3, 1), random(0, 420) * random(0.2, 1)),
      size: random(0.35, 1.15) * (Math.random() < 0.06 ? 1.6 : 1),
      alpha: random(0.45, 1),
      life: random(0.9, 2.5),
      color: Math.floor(random(0, 4)),
    }));

    const start = performance.now();
    let last = start;
    const draw = (now: number) => {
      const age = Math.max(0, (now - start) / 1000);
      const dt = Math.min(0.04, Math.max(0, (now - last) / 1000));
      last = now;
      ctx.clearRect(0, 0, width, height);
      let alive = false;

      const puffDrag = Math.exp(-3.2 * dt);
      for (const p of puffs) {
        const t = age / p.life;
        if (t >= 1) continue;
        alive = true;
        p.vx *= puffDrag;
        p.vy = p.vy * puffDrag - 5 * dt; // warme Luft traegt die Schwaden leicht nach oben
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const radius = p.size * (1 + 2.1 * Math.sqrt(t));
        ctx.globalAlpha = p.alpha * Math.min(1, age / 0.06) * (1 - t) ** 1.5;
        ctx.drawImage(sprites[p.color], p.x - radius, p.y - radius, radius * 2, radius * 2);
      }

      const grainDrag = Math.exp(-4.2 * dt);
      for (const p of grains) {
        const t = age / p.life;
        if (t >= 1) continue;
        alive = true;
        p.vx *= grainDrag;
        p.vy = p.vy * grainDrag + 150 * p.size * dt; // groessere Koerner sinken schneller
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = p.alpha * (1 - t ** 2);
        ctx.fillStyle = colors[p.color];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      if (alive) frame = requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(draw);
  };
}
