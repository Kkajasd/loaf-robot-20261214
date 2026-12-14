// Loaf Achieved — make.fun entry. Programmatically paints a tiny earnest
// kitchen robot, dusted in flour, hoisting its first lopsided sourdough.
// Deterministic, Node stdlib only (zlib PNG encoder, SDF rasteriser).
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024, H = 1024;
type RGB = [number, number, number];
const px = new Float32Array(W * H * 3);

const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v;
// deterministic hash noise
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

function blend(x: number, y: number, c: RGB, a: number) {
  if (a <= 0) return;
  const i = (y * W + x) * 3;
  px[i] += (c[0] - px[i]) * a; px[i + 1] += (c[1] - px[i + 1]) * a; px[i + 2] += (c[2] - px[i + 2]) * a;
}
// paint a shape given by signed distance fn over a bounding box
function shape(x0: number, y0: number, x1: number, y1: number,
               sdf: (x: number, y: number) => number,
               color: (x: number, y: number, d: number) => RGB, alpha = 1) {
  const ix0 = Math.max(0, Math.floor(x0)), iy0 = Math.max(0, Math.floor(y0));
  const ix1 = Math.min(W - 1, Math.ceil(x1)), iy1 = Math.min(H - 1, Math.ceil(y1));
  for (let y = iy0; y <= iy1; y++) for (let x = ix0; x <= ix1; x++) {
    const d = sdf(x, y);
    const a = clamp01(0.5 - d / 2.2) * alpha;
    if (a > 0) blend(x, y, color(x, y, d), a);
  }
}
const circ = (cx: number, cy: number, r: number) => (x: number, y: number) => Math.hypot(x - cx, y - cy) - r;
const ell = (cx: number, cy: number, rx: number, ry: number, rot = 0) => (x: number, y: number) => {
  const dx = x - cx, dy = y - cy, c = Math.cos(rot), s = Math.sin(rot);
  const u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry;
  return (Math.hypot(u, v) - 1) * Math.min(rx, ry);
};
const rrect = (cx: number, cy: number, hw: number, hh: number, r: number) => (x: number, y: number) => {
  const qx = Math.abs(x - cx) - (hw - r), qy = Math.abs(y - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const capsule = (ax: number, ay: number, bx: number, by: number, r: number) => (x: number, y: number) => {
  const vx = bx - ax, vy = by - ay;
  const t = clamp01(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy));
  return Math.hypot(x - (ax + vx * t), y - (ay + vy * t)) - r;
};
const solid = (c: RGB) => () => c;
// vertical gradient between two colours across y range
const vgrad = (top: RGB, bot: RGB, y0: number, y1: number) =>
  (_x: number, y: number) => mix(top, bot, clamp01((y - y0) / (y1 - y0)));

// ---- background: warm kitchen wall, window glow left, counter below ----
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  let c = mix(hex("#f7d9a8"), hex("#e8a869"), y / H);
  const glow = Math.exp(-(((x - 230) / 420) ** 2 + ((y - 300) / 420) ** 2));
  c = mix(c, hex("#fff3d0"), glow * 0.75);
  const vig = Math.hypot(x - 512, y - 470) / 760;
  c = mix(c, hex("#b96f3e"), clamp01(vig - 0.55) * 0.55);
  const i = (y * W + x) * 3; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
// window with panes, top-left
shape(70, 60, 380, 470, rrect(225, 265, 150, 200, 26), solid(hex("#8a5a33")));
shape(88, 78, 362, 452, rrect(225, 265, 132, 182, 18), vgrad(hex("#fff8dc"), hex("#ffd98f"), 80, 450));
shape(214, 80, 236, 450, rrect(225, 265, 9, 182, 4), solid(hex("#8a5a33")));
shape(90, 254, 360, 276, rrect(225, 265, 132, 9, 4), solid(hex("#8a5a33")));
// shelf with jars, top-right
shape(640, 300, 980, 330, rrect(810, 315, 172, 13, 6), solid(hex("#9c6536")));
for (const [jx, jw, jh, jc] of [[700, 42, 92, "#e4572e"], [790, 36, 72, "#f2a541"], [872, 46, 104, "#7fb069"], [948, 32, 64, "#bc4b51"]] as const) {
  shape(jx - jw, 315 - jh - 16, jx + jw, 315, rrect(jx, 315 - jh / 2, jw, jh / 2, 14), solid(hex(jc)));
  shape(jx - jw, 315 - jh - 22, jx + jw, 315 - jh + 12, rrect(jx, 315 - jh - 4, jw * 0.82, 11, 5), solid(hex("#6b4226")));
}
// bunting across the top
for (let k = 0; k < 7; k++) {
  const bx = 430 + k * 82, by = 66 + Math.sin(k / 6 * Math.PI) * 34;
  const cols = ["#e4572e", "#f2a541", "#7fb069", "#bc4b51"];
  shape(bx - 34, by, bx + 34, by + 62, (x, y) => Math.max(Math.abs(x - bx) - 32 * (1 - (y - by) / 60), by - y, y - by - 60), solid(hex(cols[k % 4])));
}
// counter
shape(0, 800, W, H, (_x, y) => 806 - y, vgrad(hex("#b97a45"), hex("#8a5527"), 806, 1024));
shape(0, 790, W, 830, (_x, y) => Math.abs(y - 806) - 9, solid(hex("#d99a5b")));
for (let k = 0; k < 5; k++) shape(0, 850 + k * 38, W, 858 + k * 38, (_x, y) => Math.abs(y - (854 + k * 38)) - 2, solid(hex("#7c4c22")), 0.5);

// soft shadow under robot
shape(300, 860, 730, 960, ell(512, 912, 205, 40), solid(hex("#5f3a1a")), 0.35);

// ---- the lopsided loaf, hoisted high (centre joke: it sags to one side) ----
// steam curls
for (const [sx, ph] of [[430, 0], [512, 2.1], [596, 4.2]] as const)
  for (let t = 0; t < 1; t += 0.02) {
    const cx = sx + Math.sin(ph + t * 5.2) * 20, cy = 210 - t * 105;
    shape(cx - 16, cy - 16, cx + 16, cy + 16, circ(cx, cy, 7 + t * 8), solid(hex("#ffffff")), 0.16 * (1 - t));
  }
// loaf body: big left dome, drooping right end
const loaf = (x: number, y: number) => Math.min(
  ell(468, 268, 168, 96, -0.06)(x, y),
  ell(622, 300, 96, 66, 0.38)(x, y),
  ell(392, 292, 92, 70, 0.15)(x, y));
shape(250, 150, 760, 420, loaf, (x, y) => {
  let c = mix(hex("#e8a34c"), hex("#b96a24"), clamp01((y - 190) / 190));
  c = mix(c, hex("#f6c877"), Math.exp(-(((x - 440) / 150) ** 2 + ((y - 215) / 70) ** 2)) * 0.8);
  return c;
});
// scoring slashes on the crust
for (const [sx, sy, rot] of [[408, 222, -0.5], [492, 208, -0.45], [572, 232, -0.3]] as const)
  shape(sx - 52, sy - 26, sx + 52, sy + 26, ell(sx, sy, 46, 10, rot), solid(hex("#f9e2b0")), 0.95);
// flour dusting on loaf
for (let k = 0; k < 260; k++) {
  const x = 300 + hash(k, 1) * 400, y = 185 + hash(k, 2) * 150;
  if (loaf(x, y) < -6) shape(x - 4, y - 4, x + 4, y + 4, circ(x, y, 1.5 + hash(k, 3) * 2.5), solid(hex("#fffaf0")), 0.75);
}

// ---- robot arms raised, holding the loaf ----
const armC = vgrad(hex("#d8dee2"), hex("#9fb0ba"), 330, 640);
shape(300, 320, 470, 680, capsule(428, 640, 356, 392, 30), armC);
shape(560, 320, 730, 680, capsule(596, 640, 668, 400, 30), armC);
// mittens / hands gripping loaf underside
shape(300, 330, 420, 430, ell(358, 382, 46, 34, -0.4), solid(hex("#e4572e")));
shape(610, 340, 730, 440, ell(668, 390, 46, 34, 0.4), solid(hex("#e4572e")));
for (const fx of [330, 356, 382]) shape(fx - 14, 336, fx + 14, 392, capsule(fx, 386, fx - 4, 348, 11), solid(hex("#c94a26")));
for (const fx of [642, 668, 694]) shape(fx - 14, 344, fx + 14, 400, capsule(fx, 394, fx + 4, 356, 11), solid(hex("#c94a26")));

// ---- robot body: cream enamel, belly dial, stubby legs ----
shape(430, 820, 520, 930, capsule(472, 830, 466, 902, 26), solid(hex("#8fa3ae")));
shape(505, 820, 595, 930, capsule(552, 830, 558, 902, 26), solid(hex("#8fa3ae")));
shape(400, 880, 540, 945, ell(468, 916, 62, 24), solid(hex("#5d6d76")));
shape(490, 880, 630, 945, ell(556, 916, 62, 24), solid(hex("#5d6d76")));
shape(360, 590, 665, 880, rrect(512, 732, 148, 142, 62), (x, y) =>
  mix(vgrad(hex("#fdf6e9"), hex("#e8d9bd"), 590, 875)(x, y), hex("#ffffff"),
      Math.exp(-(((x - 440) / 90) ** 2 + ((y - 660) / 130) ** 2)) * 0.55));
// belly panel + gauge
shape(425, 665, 600, 825, rrect(512, 745, 84, 76, 30), solid(hex("#f3e5c8")));
shape(455, 685, 570, 800, circ(512, 742, 52), solid(hex("#fffdf6")));
shape(455, 685, 570, 800, (x, y) => Math.abs(Math.hypot(x - 512, y - 742) - 52) - 5, solid(hex("#b08954")));
shape(500, 690, 575, 760, capsule(512, 742, 548, 706, 6), solid(hex("#e4572e")));
shape(498, 728, 526, 756, circ(512, 742, 11), solid(hex("#6b4226")));
for (const bx of [462, 512, 562]) shape(bx - 16, 796, bx + 16, 828, circ(bx, 812, 13), solid(hex(bx === 512 ? "#7fb069" : "#f2a541")));

// ---- head: dome, one huge glowing eye squinting with pride ----
shape(355, 395, 670, 660, rrect(512, 528, 152, 128, 84), (x, y) =>
  mix(vgrad(hex("#fdf6e9"), hex("#ecdcc0"), 400, 656)(x, y), hex("#ffffff"),
      Math.exp(-(((x - 438) / 95) ** 2 + ((y - 470) / 110) ** 2)) * 0.6));
// ear caps + antenna with a tiny wheat sprig
shape(330, 500, 385, 580, circ(358, 540, 30), solid(hex("#e4572e")));
shape(640, 500, 695, 580, circ(666, 540, 30), solid(hex("#e4572e")));
shape(500, 330, 525, 420, capsule(512, 408, 512, 348, 7), solid(hex("#8fa3ae")));
shape(482, 292, 542, 360, ell(512, 326, 17, 30), solid(hex("#e4572e")));
shape(496, 306, 520, 330, circ(508, 318, 6), solid(hex("#ffd9c9")));
// eye socket, glow, squinting happy eye (crescent), highlight
shape(420, 440, 605, 625, ell(512, 532, 88, 88), solid(hex("#3d2c22")));
shape(420, 440, 605, 625, ell(512, 532, 88, 88), solid(hex("#000000")), 0);
for (let r = 120; r > 84; r -= 6)
  shape(512 - r, 532 - r, 512 + r, 532 + r, circ(512, 532, r), solid(hex("#ffd98f")), 0.05);
shape(435, 458, 590, 608, ell(512, 533, 74, 74), vgrad(hex("#ffe9a8"), hex("#f5a623"), 460, 606));
// squint: dark lid sweeping down over the top of the eye, proud arc
shape(430, 445, 595, 545, (x, y) => Math.max(ell(512, 533, 76, 76)(x, y), (y - (498 + 30 * Math.cos((x - 512) / 76 * Math.PI / 2))) ), solid(hex("#3d2c22")));
// pupil peeking under the lid, sparkles — one glowing eye, squinting with pride
shape(486, 528, 542, 584, circ(514, 556, 21), solid(hex("#5a3405")));
shape(498, 534, 522, 558, circ(510, 546, 8), solid(hex("#ffffff")));
shape(524, 556, 540, 572, circ(532, 564, 5), solid(hex("#fff6d8")));
// rosy cheeks, tiny proud smile, flour smudge on cheek
shape(372, 560, 452, 625, ell(412, 592, 38, 24), solid(hex("#f49c8a")), 0.75);
shape(572, 560, 652, 625, ell(612, 592, 38, 24), solid(hex("#f49c8a")), 0.75);
shape(466, 608, 559, 664, (x, y) => Math.abs(Math.hypot((x - 512) / 38, (y - 618) / 26) - 1) * 22 - 5.5 + (y < 618 ? 60 : 0), solid(hex("#7a4a22")));
shape(575, 582, 645, 628, ell(610, 605, 30, 15, 0.3), solid(hex("#fffaf0")), 0.75);

// flour dust everywhere: on head/body, drifting in the air, pile on counter
for (let k = 0; k < 420; k++) {
  const x = 330 + hash(k, 11) * 370, y = 400 + hash(k, 12) * 460;
  shape(x - 4, y - 4, x + 4, y + 4, circ(x, y, 1.2 + hash(k, 13) * 2.6), solid(hex("#fffaf0")), 0.55);
}
for (let k = 0; k < 130; k++) {
  const x = 120 + hash(k, 21) * 790, y = 140 + hash(k, 22) * 640;
  shape(x - 4, y - 4, x + 4, y + 4, circ(x, y, 1 + hash(k, 23) * 2.2), solid(hex("#fff6e0")), 0.4);
}
for (const [fx, fy, fr] of [[190, 842, 62], [252, 836, 52], [222, 828, 44], [770, 844, 56], [828, 838, 46]] as const)
  shape(fx - fr, fy - 30, fx + fr, fy + 30, ell(fx, fy, fr, 20), solid(hex("#fffaf0")), 0.85);
// rolling pin + scattered wheat on counter
shape(690, 845, 960, 905, capsule(725, 878, 925, 862, 17), solid(hex("#d99a5b")));
shape(678, 852, 740, 900, capsule(700, 880, 728, 877, 9), solid(hex("#9c6536")));
shape(910, 838, 972, 888, capsule(922, 864, 950, 860, 9), solid(hex("#9c6536")));

// ---- PNG encode (RGBA, filter 0) ----
const crcTable = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0;
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3, o = y * (1 + W * 4) + 1 + x * 4;
    raw[o] = Math.round(Math.min(255, Math.max(0, px[i])));
    raw[o + 1] = Math.round(Math.min(255, Math.max(0, px[i + 1])));
    raw[o + 2] = Math.round(Math.min(255, Math.max(0, px[i + 2])));
    raw[o + 3] = 255;
  }
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
const outDir = process.env.OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`entry.png ${W}x${H} ${png.length} bytes`);
