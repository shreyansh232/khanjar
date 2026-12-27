// The clerk's pass as it is held up to be read: a small folded sheet of old paper, written across and sealed in red wax.
// Its written face is toward +Z, drawn once on a canvas.
import { CanvasTexture, DoubleSide, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';

/** Its size, m, and how far back its two halves lie from the fold across its middle. */
export const SHEET = { wide: 0.105, tall: 0.14 } as const;
const FOLD = 0.009;
/** Canvas pixels to the metre. */
const DPM = 2000;

let sheet: { geometry: PlaneGeometry; material: MeshStandardMaterial } | null = null;

export function passProp(): Mesh {
  sheet ??= make();
  const mesh = new Mesh(sheet.geometry, sheet.material);
  mesh.name = 'pass';
  return mesh;
}

function make(): { geometry: PlaneGeometry; material: MeshStandardMaterial } {
  const geometry = new PlaneGeometry(SHEET.wide, SHEET.tall, 1, 2);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setZ(i, at.getY(i) === 0 ? 0 : -FOLD);
  geometry.computeVertexNormals();
  const map = new CanvasTexture(written());
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return { geometry, material: new MeshStandardMaterial({ map, roughness: 0.95, side: DoubleSide }) };
}

function written(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const [w, h] = [Math.round(SHEET.wide * DPM), Math.round(SHEET.tall * DPM)];
  Object.assign(canvas, { width: w, height: h });
  const draw = canvas.getContext('2d')!;
  let seed = 41;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  draw.fillStyle = '#d8c08c';
  draw.fillRect(0, 0, w, h);
  // Foxing, and edges browned by handling.
  for (let i = 0; i < 600; i++) {
    draw.fillStyle = `rgba(105, 72, 30, ${0.05 + random() * 0.12})`;
    draw.fillRect(random() * w, random() * h, 1 + random() * 3, 1 + random() * 3);
  }
  draw.strokeStyle = 'rgba(110, 76, 36, 0.45)';
  draw.lineWidth = 8;
  draw.strokeRect(0, 0, w, h);
  // The fold across it: a dark line with a light one under.
  for (const [dy, ink] of [[-2, 'rgba(100, 70, 32, 0.45)'], [2, 'rgba(255, 244, 214, 0.55)']] as const) {
    draw.strokeStyle = ink;
    draw.lineWidth = 3;
    draw.beginPath();
    draw.moveTo(0, h / 2 + dy);
    draw.lineTo(w, h / 2 + dy);
    draw.stroke();
  }
  // Lines of a running hand, right to left, with their dots.
  draw.strokeStyle = draw.fillStyle = 'rgba(46, 28, 14, 0.85)';
  draw.lineCap = 'round';
  for (let y = h * 0.56; y < h * 0.92; y += h * 0.075) {
    const end = w * (0.12 + random() * 0.18);
    for (let x = w * 0.88; x > end;) {
      const long = 7 + random() * 18;
      draw.lineWidth = 2 + random() * 1.5;
      draw.beginPath();
      draw.moveTo(x, y + random() * 3 - 1.5);
      draw.quadraticCurveTo(x - long * 0.5, y + 4 + random() * 6, x - long, y - random() * 5);
      draw.stroke();
      if (random() < 0.45) draw.fillRect(x - long * 0.5, y - 9 + (random() < 0.3 ? 17 : 0), 3, 3);
      x -= long + 3 + random() * 4;
    }
  }
  // At the head of the sheet, clear of the thumb that holds it by the foot.
  seal(draw, w * 0.5, h * 0.27, w * 0.24);
  return canvas;
}

/** Wax pressed with a ring and a name. */
function seal(draw: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  for (const [radius, fill] of [[1.12, '#6f100a'], [1, '#a82414'], [0.72, '#86170e'], [0.62, '#a82414']] as const) {
    draw.fillStyle = fill;
    draw.beginPath();
    draw.arc(x, y, r * radius, 0, Math.PI * 2);
    draw.fill();
  }
  draw.strokeStyle = '#640d08';
  draw.lineWidth = 3;
  for (const dy of [-0.25, 0.05, 0.32]) {
    draw.beginPath();
    draw.moveTo(x + r * 0.4, y + r * dy);
    draw.quadraticCurveTo(x, y + r * (dy + 0.22), x - r * 0.42, y + r * (dy - 0.04));
    draw.stroke();
  }
}
