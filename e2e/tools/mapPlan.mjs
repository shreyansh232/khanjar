// Draws the city plan in docs/ from the game's own layout data (no browser: Vite only loads the modules).
// Usage: node e2e/tools/mapPlan.mjs [out.svg]      North is up, so world +X (west) is on the left.
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const OUT = process.argv[2] ?? 'docs/map-plan.svg';
const SCALE = 3.2;
const VIEW = { x0: -420, x1: 112, z0: -246, z1: 176 };
const INK = '#3a2a1e';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = (path) => vite.ssrLoadModule(path);
const [layout, fort, sites, districts, haveli, registry] = await Promise.all([
  load('/src/world/layout.ts'), load('/src/world/fortLayout.ts'), load('/src/world/agra/sites.ts'),
  load('/src/world/agra/districts.ts'), load('/src/world/agra/haveli.ts'),
  load('/src/world/agra/registry.ts').catch(() => null),
]);

const px = (x) => ((VIEW.x1 - x) * SCALE).toFixed(1);
const py = (z) => ((VIEW.z1 - z) * SCALE).toFixed(1);
const out = [];
const rect = ([x0, z0, x1, z1], style) => out.push(
  `<rect x="${px(x1)}" y="${py(z1)}" width="${((x1 - x0) * SCALE).toFixed(1)}" height="${((z1 - z0) * SCALE).toFixed(1)}" ${style}/>`);
const line = (points, style) => out.push(`<polyline points="${points.map(([x, z]) => `${px(x)},${py(z)}`).join(' ')}" fill="none" ${style}/>`);
const text = (x, z, words, size = 13, style = '') => out.push(
  `<text x="${px(x)}" y="${py(z)}" font-size="${size}" text-anchor="middle" paint-order="stroke" stroke="#f6ecd8" stroke-width="3" fill="${INK}" ${style}>${words}</text>`);

rect([VIEW.x0, VIEW.z0, VIEW.x1, VIEW.z1], 'fill="#ead9b8"');
const water = [...sites.NEAR_BANK, ...[...sites.FAR_BANK].reverse()].map(([x, z]) => `${px(x)},${py(z)}`).join(' ');
out.push(`<polygon points="${water}" fill="#9dbcc0"/>`);
rect(sites.CITY, 'fill="#f1e4c8" fill-opacity="0.65" stroke="#8a6a4c" stroke-dasharray="8 5"');
line(sites.NEAR_BANK, 'stroke="#6f9296" stroke-width="2"');

const SHADES = { mansion: '#cfe0b8', garden: '#cfe0b8', fields: '#dfe2ac', mosque: '#e6b9a2', square: '#f3dfb4' };
const GREAT = ['mosque', 'square', 'mansion', 'ghat', 'nakhas', 'marble', 'sarai', 'katra', 'garden', 'fields'];
for (const d of districts.DISTRICTS) {
  if (GREAT.includes(d.id)) rect(d.area, `fill="${SHADES[d.id] ?? '#ecd2ae'}" stroke="#a8764e" stroke-width="1.2"`);
}
const box = (b, fill) => rect([b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2], `fill="${fill}" stroke="${INK}" stroke-width="0.6"`);
for (const p of registry?.agraKit?.().pieces ?? []) {
  const [x0, y0, z0, x1, y1, z1] = p.box;
  if (p.hit !== 'none' && y1 >= 1 && y0 < 3) rect([x0, z0, x1, z1], 'fill="#b9704f" fill-opacity="0.75"');
}
for (const b of layout.BUILDINGS) box(b, '#c9a27c');
const added = districts.DISTRICTS.flatMap((d) => [...d.houses, ...d.havelis.flatMap(haveli.haveliHouses)]);
for (const b of added) box(b, '#d88b5f');
for (const w of fort.WALLS) box(w, '#b05a3c');
for (const t of fort.TOWERS) out.push(`<circle cx="${px(t.x)}" cy="${py(t.z)}" r="${t.r * SCALE}" fill="#b05a3c" stroke="${INK}" stroke-width="0.6"/>`);
rect([sites.TAJ.x - 63, sites.TAJ.z - 12, sites.TAJ.x + 63, sites.TAJ.z + 34], 'fill="#f7f2e8" stroke="#a8764e"');
for (const d of districts.DISTRICTS) for (const p of d.paths) line(p, 'stroke="#7a4a32" stroke-width="1.4" stroke-dasharray="4 4"');
for (const p of layout.CROWD_PATHS) line(p, 'stroke="#7a4a32" stroke-width="1" stroke-dasharray="2 4"');

for (const d of districts.DISTRICTS) text((d.area[0] + d.area[2]) / 2, d.id === 'northside' ? 128 : (d.area[1] + d.area[3]) / 2, d.name.replace('&', '&amp;'), 14, 'font-weight="600"');
text(0, 0, 'The bazaar', 15, 'font-weight="600"');
text(-121, 0, 'The Red Fort', 17, 'font-weight="600"');
text(-65, 0, 'Maidan', 12);
text(-225, 60, 'YAMUNA', 24, 'font-style="italic" fill-opacity="0.7"');
text(sites.TAJ.x, sites.TAJ.z + 8, 'The tomb of Mumtaz Mahal (seen, not reached)', 14);
text(-340, 40, 'Far bank: gardens and tombs', 15, 'font-style="italic"');
text(layout.PLAYER_SPAWN[0], layout.PLAYER_SPAWN[1], 'start', 11);
text(sites.OLD_GATE.x, sites.OLD_GATE.z - 1, 'old gate', 11);
text(98, 168, 'N &#8593;', 20);
line([[90, -236], [40, -236]], `stroke="${INK}" stroke-width="3"`);
text(65, -232, '50 m', 13);

const [w, h] = [(VIEW.x1 - VIEW.x0) * SCALE, (VIEW.z1 - VIEW.z0) * SCALE];
writeFileSync(OUT, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Georgia, serif">\n${out.join('\n')}\n</svg>\n`);
console.log(`${OUT}: ${added.length} houses in ${districts.DISTRICTS.length} districts`);
await vite.close();
