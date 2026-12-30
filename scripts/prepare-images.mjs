/**
 * Erzeugt Arbeitsbilder aus den Originalen in assets-src/ (Ergaenzung zu prepare-images.ps1):
 * - Produktbilder gerade stellen: Entzerren statt nur drehen, gelbe Pfeile der Vorlage entfernen
 * - Galerie-Fotos verkleinern
 * Aufruf: node scripts/prepare-images.mjs (laeuft am Ende von `npm run images` mit)
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (name) => path.join(root, 'assets-src', name);
const out = (name) => path.join(root, 'src/assets/images', name);

/** Loest das lineare Gleichungssystem A·x = b (Gauss). */
function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Abbildung Zielpunkt -> Quellpunkt aus vier Punktpaaren. */
function homography(to, from) {
  const A = [];
  const b = [];
  to.forEach(([x, y], i) => {
    const [u, v] = from[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(u, v);
  });
  const h = solve(A, b);
  return (x, y) => {
    const w = h[6] * x + h[7] * y + 1;
    return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
  };
}

/** Entzerrt den Ausschnitt so, dass `quad` (Quelle) auf `rect` (Ziel) zu liegen kommt. */
async function warp(file, quad, rect, width, height) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const map = homography(rect, quad);
  const result = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [u, v] = map(x, y);
      const x0 = Math.floor(u);
      const y0 = Math.floor(v);
      if (x0 < 0 || y0 < 0 || x0 >= info.width - 1 || y0 >= info.height - 1) continue;
      const fx = u - x0;
      const fy = v - y0;
      for (let c = 0; c < 3; c++) {
        const at = (xx, yy) => data[(yy * info.width + xx) * 3 + c];
        result[(y * width + x) * 3 + c] = Math.round(
          (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) +
            (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy,
        );
      }
    }
  }
  return result;
}

const clamp01 = (n) => Math.min(1, Math.max(0, n));

async function saveProduct(pixels, width, height, name) {
  await sharp(pixels, { raw: { width, height, channels: 3 } }).jpeg({ quality: 90 }).toFile(out(name));
  console.log(`${name}  ${width}x${height}`);
}

async function dose() {
  const [w, h] = [800, 1260];
  // Eckpunkte des Dosenkoerpers in Produkte-Preise.png
  const quad = [[3284, 1620], [4094, 1662], [4046, 2766], [3246, 2724]];
  const rect = [[80, 190], [720, 190], [720, 1080], [80, 1080]];
  const px = await warp(src('Produkte-Preise.png'), quad, rect, w, h);
  // Rand weich auf Schwarz, entfernt den Pfeil rechts
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      let f = clamp01((Math.min(x, w - 1 - x) - 25) / 25);
      // Dunkelgrauen Freistell-Rand neben und ueber der Dose wegnehmen, Spiegelung unten auslaufen lassen
      const edge = Math.min(x, w - 1 - x);
      const outside = edge < 78 || y < 90 - (edge - 78) * 0.65;
      if (outside && y < 1180) {
        const cut = 40 * clamp01((1180 - y) / 100);
        f *= clamp01((Math.max(px[i], px[i + 1], px[i + 2]) - cut) / 30);
      }
      f *= clamp01((1240 - y) / 110);
      for (let c = 0; c < 3; c++) px[i + c] *= f;
    }
  }
  await saveProduct(px, w, h, 'produkt-dose.jpg');
}

/**
 * Ersetzt den gelben Pfeil (ragt links in den Beutel) durch das gespiegelte Kraftpapier
 * der rechten Seite, an die Helligkeit links angepasst.
 */
function removeArrow(px, w, h) {
  const at = (x, y, c) => px[(y * w + x) * 3 + c];
  const [maxX, minY, maxY] = [210, 380, 700];
  const mask = new Float32Array(w * h);
  for (let y = minY; y < maxY; y++) {
    for (let x = 0; x < maxX; x++) {
      const [r, g, b] = [at(x, y, 0), at(x, y, 1), at(x, y, 2)];
      if (g - b > 62 && r > 110) mask[y * w + x] = 1;
    }
  }
  // Maske ausweiten: Loecher im Pfeil und weiche Kanten
  const radius = 14;
  const grown = new Uint8Array(w * h);
  for (let y = minY - 20; y < maxY + 20; y++) {
    for (let x = 0; x < maxX + 20; x++) {
      for (let dy = -radius; dy <= radius && !grown[y * w + x]; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (x + dx < 0 || dx * dx + dy * dy > radius * radius) continue;
          if (mask[(y + dy) * w + x + dx]) grown[y * w + x] = 1;
        }
      }
    }
  }
  // Helligkeitsverhaeltnis links/rechts vom Rand der Maske her nach innen verlaufen lassen,
  // damit die Flicke nahtlos ist. Nur innerhalb des Beutels (gespiegelte Seite nicht schwarz).
  const source = Buffer.from(px);
  const mirror = (x, y, c) => source[(y * w + (w - 1 - x)) * 3 + c];
  const smooth = (x, y, c, get) => {
    let sum = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) sum += get(Math.max(0, x + dx), y + dy, c);
    return sum / 49;
  };
  const inBag = (x, y) => x >= 52 && mirror(x, y, 0) > 60;
  const points = [];
  for (let y = minY - 20; y < maxY + 20; y++) {
    for (let x = 0; x < maxX + 20; x++) if (grown[y * w + x]) points.push([x, y]);
  }
  for (let c = 0; c < 3; c++) {
    const ratio = new Float32Array(w * h).fill(1);
    for (let y = minY - 24; y < maxY + 24; y++) {
      for (let x = 46; x < maxX + 24; x++) {
        if (!grown[y * w + x] && inBag(x, y)) {
          ratio[y * w + x] = smooth(x, y, c, (xx, yy) => source[(yy * w + xx) * 3 + c]) / smooth(x, y, c, mirror);
        }
      }
    }
    for (let i = 0; i < 1500; i++) {
      for (const [x, y] of points) {
        if (!inBag(x, y)) continue;
        let sum = 0;
        let n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (!inBag(x + dx, y + dy)) continue;
          sum += ratio[(y + dy) * w + x + dx];
          n++;
        }
        if (n) ratio[y * w + x] = sum / n;
      }
    }
    for (const [x, y] of points) {
      px[(y * w + x) * 3 + c] = inBag(x, y) ? Math.min(255, Math.round(mirror(x, y, c) * ratio[y * w + x])) : 0;
    }
  }
}

async function nachfueller() {
  const [w, h] = [800, 1260];
  // Ecken des Beutels in Produkte-Preise.png
  const quad = [[711, 1145], [1877, 959], [2187, 2893], [1060, 3084]];
  const rect = [[50, 37], [750, 37], [750, 1223], [50, 1223]];
  const px = await warp(src('Produkte-Preise.png'), quad, rect, w, h);
  removeArrow(px, w, h);
  await saveProduct(px, w, h, 'produkt-nachfueller.jpg');
}

/**
 * Etikette der Dose abwickeln (fuer src/scripts/can-spinner.ts, Masse muessen dort passen).
 * Das Foto zeigt gut 120 Grad: diese Vorderseite kommt zweimal (vorne und hinten). Die Luecken dazwischen
 * fuellen Orange und Rot aus dem Foto, getrennt durch ein gelbes Band, das die Welle zur linken Kante hochfuehrt.
 * Nachgebaut, bis es eine echte Dreh-Sequenz gibt.
 */
async function etikett() {
  const { data, info } = await sharp(out('produkt-dose.jpg')).raw().toBuffer({ resolveWithObject: true });
  const [w, top, bottom] = [2400, 190, 1084];
  const h = bottom - top;
  const [center, radius, half] = [400, 320, 60]; // half: brauchbarer Winkel links und rechts der Mitte
  const at = (x, y, ch) => data[(Math.round(y) * info.width + Math.round(x)) * info.channels + ch];
  const smooth = (n) => {
    const t = clamp01(n);
    return t * t * (3 - 2 * t);
  };
  /** Laeuft in einem Ausschnitt hin und her, damit Muster ohne Kante wiederholt werden. */
  const bounce = (n, from, size) => from + size - Math.abs((n % (2 * size)) - size);
  const front = (angle, y, ch) => at(center + Math.sin((angle * Math.PI) / 180) * radius, top + y, ch);
  const band = [226, 142, 36];

  const px = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w; i++) {
    const angle = ((((i / w) * 360 + 90) % 180) + 180) % 180 - 90; // Mitte jeder Vorderseite = 0, eine liegt bei i = w / 2
    const gap = Math.abs(angle) > half;
    const t = gap ? (angle > 0 ? angle - half : angle + 180 - half) / (180 - 2 * half) : 0;
    const border = 800 - 560 * smooth(t);
    const [fromRight, fromLeft] = [1 - smooth(t / 0.3), smooth((t - 0.7) / 0.3)];
    for (let y = 0; y < h; y++) {
      for (let ch = 0; ch < 3; ch++) {
        let value;
        if (!gap) value = front(angle, y, ch);
        else {
          const orange = at(bounce(i, 470, 180), top + 14 + (y / h) * 270, ch);
          const red = at(bounce(i, 130, 70), bounce(y, 900, 150), ch);
          const below = smooth((y - border) / 6 + 0.5);
          const onBand = smooth((26 - Math.abs(y - border)) / 8);
          value = (orange * (1 - below) + red * below) * (1 - onBand) + band[ch] * onBand;
          value = value * (1 - fromRight - fromLeft) + front(half, y, ch) * fromRight + front(-half, y, ch) * fromLeft;
        }
        px[(y * w + i) * 3 + ch] = value;
      }
    }
  }
  await sharp(px, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 86 }).toFile(out('dose-etikett.jpg'));
  console.log(`dose-etikett.jpg  ${w}x${h}`);
}

/** Galerie "Würz dir die Welt": Fotos der bisherigen Webseite, bis das Shooting sie ersetzt. */
const GALLERY = { pasta: 'full_05', poulet: 'full_03', pfanne: 'full_09', bratkartoffeln: 'full_06', spiess: 'full_07', feuer: 'full_10' };

async function galerie() {
  for (const [name, file] of Object.entries(GALLERY)) {
    const image = sharp(src(`galerie/${file}.jpg`));
    if (name === 'pasta') image.extract({ left: 0, top: 260, width: 1600, height: 1740 }); // fremde Marke oben weg
    await image.resize({ width: 1200 }).jpeg({ quality: 84 }).toFile(out(`galerie-${name}.jpg`));
    console.log(`galerie-${name}.jpg`);
  }
}

/**
 * Fotos vom Produktions-Shooting (Dezember 2026), zugeschnitten aus den grossen Originalen.
 * Masse beziehen sich auf 3803 x 5704 und werden auf die Groesse der Datei umgerechnet (Originale sind verschieden gross).
 * [Datei, left, top, width, height, Zielbreite]
 */
const SHOOTING = {
  'produktion-schuessel': ['DSC09847', 0, 570, 3803, 4754, 1400],
  'produktion-team': ['DSC09831', 0, 740, 3803, 4754, 1400],
  'produktion-abfuellen': ['DSC09898', 0, 950, 3803, 4754, 2400],
  'produktion-paket': ['DSC09640', 0, 2900, 3803, 2600, 1800],
  'produktion-beschriften': ['DSC09655', 950, 2300, 2853, 2140, 1200],
  'produktion-kueche': ['DSC09748', 0, 1100, 3803, 3803, 1600],
  'produktion-probieren': ['DSC09811', 0, 700, 3803, 4754, 1400],
  'produktion-karte': ['DSC09636', 0, 1500, 3803, 3803, 1400],
  'making-of-1-paprika': ['DSC09689', 0, 660, 3803, 4754, 1200],
  'making-of-2-mischen': ['DSC09717', 0, 570, 3803, 4754, 1200],
  'making-of-3-kraeuter': ['DSC09777', 0, 570, 3803, 4754, 1200],
  'making-of-4-probieren': ['DSC09814', 0, 590, 3803, 4754, 1200],
  'making-of-5-abfuellen': ['DSC09879', 0, 475, 3803, 4754, 1200],
  'making-of-6-einpacken': ['DSC09663', 0, 200, 3803, 4754, 1200],
};

/** Handgeschriebene Kundennamen unkenntlich machen: [Umriss in denselben Massen wie oben, Unschaerfe]. */
const HIDE = {
  'produktion-paket': ['2452,3493 2536,3555 2675,3670 2464,3823 2244,3823 2209,3749 2316,3684 2388,3641 2448,3615 2443,3550', 22],
  'produktion-karte': ['1357,3138 1476,3156 1588,3146 1631,3176 1662,3194 1631,3213 1538,3208 1438,3188 1364,3166', 12],
  'produktion-beschriften': ['2026,3184 2161,3142 2178,3191 2157,3246 2085,3284 2033,3243', 18],
};

async function hide(image, [points, blur], scale) {
  const { width, height } = await image.metadata();
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><polygon points="${points}" transform="scale(${scale})" fill="#fff"/></svg>`,
  );
  const blurred = await image.clone().blur(blur * scale).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  return sharp(await image.clone().composite([{ input: blurred }]).png({ compressionLevel: 1 }).toBuffer());
}

async function shooting() {
  for (const [name, [file, left, top, width, height, target]] of Object.entries(SHOOTING)) {
    let image = sharp(path.join(root, 'original_pictures/gross', `${file}.jpg`));
    const scale = (await image.metadata()).width / 3803;
    const [x, y, w, h] = [left, top, width, height].map((n) => Math.floor(n * scale));
    if (HIDE[name]) image = await hide(image, HIDE[name], scale);
    await image
      .extract({ left: x, top: y, width: w, height: h })
      .resize({ width: target })
      .jpeg({ quality: 84 })
      .toFile(out(`${name}.jpg`));
    console.log(`${name}.jpg`);
  }
}

await dose();
await etikett();
await nachfueller();
await galerie();
await shooting();
