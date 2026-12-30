/**
 * Dreht die Etikette auf dem Foto der Dose (produkt-dose.jpg, 800 x 1260).
 * Die abgewickelte Etikette wird Spalte fuer Spalte auf den Zylinder gelegt:
 * Spalte x im Bild liegt beim Winkel asin((x - Mitte) / Radius).
 * Masse muessen zu etikett() in scripts/prepare-images.mjs passen.
 */
const PHOTO = { width: 800, height: 1260 };
const CAN = { center: 400, radius: 320, left: 106, right: 694, top: 190, bottom: 1084 };
/** Weicher Rand, damit die gedrehte Etikette ins Foto uebergeht. */
const FEATHER = { x: 14, y: 8 };

/** Liefert eine Funktion, die die Dose auf `turn` (0 bis 1 = eine Umdrehung) stellt. */
export async function setupCanSpinner(root: HTMLElement): Promise<(turn: number) => void> {
  const texture = new Image();
  texture.src = root.dataset.labelSrc ?? '';
  await texture.decode();

  const width = CAN.right - CAN.left;
  const height = CAN.bottom - CAN.top;
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO.width;
  canvas.height = PHOTO.height;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas nicht verfügbar');

  // Winkel pro Bildspalte als Anteil einer Umdrehung
  const columns = Array.from({ length: width }, (_, i) => Math.asin((CAN.left + i + 0.5 - CAN.center) / CAN.radius) / (2 * Math.PI));

  const fade = (horizontal: boolean) => {
    const size = horizontal ? width : height;
    const edge = (horizontal ? FEATHER.x : FEATHER.y) / size;
    const g = horizontal
      ? ctx.createLinearGradient(CAN.left, 0, CAN.right, 0)
      : ctx.createLinearGradient(0, CAN.top, 0, CAN.bottom);
    g.addColorStop(0, 'transparent');
    g.addColorStop(edge, '#000');
    g.addColorStop(1 - edge, '#000');
    g.addColorStop(1, 'transparent');
    return g;
  };
  const masks = [fade(true), fade(false)];

  // Zum Rand hin dunkler, das Licht dreht sich nicht mit
  const shade = ctx.createLinearGradient(CAN.left, 0, CAN.right, 0);
  shade.addColorStop(0, 'rgb(0 0 0 / 0.5)');
  shade.addColorStop(0.2, 'rgb(0 0 0 / 0)');
  shade.addColorStop(0.8, 'rgb(0 0 0 / 0)');
  shade.addColorStop(1, 'rgb(0 0 0 / 0.45)');

  root.append(canvas);

  return (turn) => {
    // Vorderseite: das unveraenderte Foto zeigen
    const angle = turn - Math.floor(turn);
    ctx.clearRect(0, 0, PHOTO.width, PHOTO.height);
    if (angle < 0.001 || angle > 0.999) return;

    ctx.globalCompositeOperation = 'source-over';
    columns.forEach((offset, i) => {
      const u = (((0.5 + offset + angle) % 1) + 1) % 1; // Vorderseite liegt in der Mitte der Etikette
      const sx = Math.min(texture.naturalWidth - 1, u * texture.naturalWidth);
      ctx.drawImage(texture, sx, 0, 1, texture.naturalHeight, CAN.left + i, CAN.top, 1, height);
    });
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = shade;
    ctx.fillRect(CAN.left, CAN.top, width, height);
    ctx.globalCompositeOperation = 'destination-in';
    for (const mask of masks) {
      ctx.fillStyle = mask;
      ctx.fillRect(0, 0, PHOTO.width, PHOTO.height);
    }
  };
}
