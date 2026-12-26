// Server-only greeting-card photo: renders a real PNG (1600x900) with no
// image dependencies. Gmail/phones cannot open SVG attachments or data-URI
// SVG images, so the holiday email must carry a PNG (CID-inline + attached).
import { deflateSync } from "node:zlib";
import type { HolidayOccasion } from "./holiday-wishes.ts";

// Compact 5x7 bitmap font (rows top-to-bottom, '#' = ink).
const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["###..", "#..#.", "#...#", "#...#", "#...#", "#..#.", "###.."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", ".#.#.", "..#..", "..#..", "..#..", ".#.#.", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  a: [".....", ".....", ".####", "....#", ".####", "#...#", ".####"],
  b: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "####."],
  c: [".....", ".....", ".####", "#....", "#....", "#....", ".####"],
  d: ["....#", "....#", ".####", "#...#", "#...#", "#...#", ".####"],
  e: [".....", ".....", ".###.", "#...#", "#####", "#....", ".###."],
  f: ["..##.", ".#...", ".#...", "####.", ".#...", ".#...", ".#..."],
  g: [".....", ".####", "#...#", "#...#", ".####", "....#", ".###."],
  h: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "#...#"],
  i: ["..#..", ".....", ".##..", "..#..", "..#..", "..#..", ".###."],
  j: ["...#.", ".....", "..##.", "...#.", "...#.", "...#.", ".##.."],
  k: ["#....", "#....", "#..#.", "#.#..", "##...", "#.#..", "#..#."],
  l: [".##..", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  m: [".....", ".....", "##.#.", "#.#.#", "#.#.#", "#...#", "#...#"],
  n: [".....", ".....", "####.", "#...#", "#...#", "#...#", "#...#"],
  o: [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###."],
  p: [".....", "####.", "#...#", "#...#", "####.", "#....", "#...."],
  q: [".....", ".####", "#...#", "#...#", ".####", "....#", "....#"],
  r: [".....", ".....", "#.##.", "##..#", "#....", "#....", "#...."],
  s: [".....", ".....", ".####", "#....", ".###.", "....#", "####."],
  t: [".#...", ".#...", "####.", ".#...", ".#...", ".#...", "..##."],
  u: [".....", ".....", "#...#", "#...#", "#...#", "#..##", ".##.#"],
  v: [".....", ".....", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  w: [".....", ".....", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  x: [".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  y: [".....", "#...#", "#...#", "#...#", ".####", "....#", ".###."],
  z: [".....", ".....", "#####", "...#.", "..#..", ".#...", "#####"],
  "0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": ["..#..", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".#..."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", "..#..", ".#..."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "&": [".#...", "#.#..", "#.#..", ".#...", "#.#.#", "#..#.", ".##.#"],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  "?": [".###.", "#...#", "....#", "..##.", "..#..", ".....", "..#.."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
};

type RGB = [number, number, number];
const hex = (h: string): RGB => {
  const n = parseInt(h.replace("#", ""), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [20, 83, 45];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

const SS = 3; // supersample factor, downscaled for smooth edges
const W = 1600, H = 900;

class Canvas {
  px: Uint8Array; w: number; h: number;
  constructor(w: number, h: number) { this.w = w; this.h = h; this.px = new Uint8Array(w * h * 3); }
  set(x: number, y: number, c: RGB, alpha = 1) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    if (alpha >= 1) { this.px[i] = c[0]; this.px[i + 1] = c[1]; this.px[i + 2] = c[2]; }
    else {
      this.px[i] = Math.round(this.px[i] + (c[0] - this.px[i]) * alpha);
      this.px[i + 1] = Math.round(this.px[i + 1] + (c[1] - this.px[i + 1]) * alpha);
      this.px[i + 2] = Math.round(this.px[i + 2] + (c[2] - this.px[i + 2]) * alpha);
    }
  }
  rect(x: number, y: number, w: number, h: number, c: RGB, alpha = 1) {
    for (let j = Math.max(0, y | 0); j < Math.min(this.h, y + h); j++)
      for (let i = Math.max(0, x | 0); i < Math.min(this.w, x + w); i++) this.set(i, j, c, alpha);
  }
  circle(cx: number, cy: number, r: number, c: RGB, alpha = 1) {
    for (let y = Math.max(0, cy - r | 0); y < Math.min(this.h, cy + r); y++)
      for (let x = Math.max(0, cx - r | 0); x < Math.min(this.w, cx + r); x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.set(x, y, c, alpha);
  }
  triangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: RGB, alpha = 1) {
    const minX = Math.max(0, Math.min(x1, x2, x3) | 0), maxX = Math.min(this.w, Math.max(x1, x2, x3));
    const minY = Math.max(0, Math.min(y1, y2, y3) | 0), maxY = Math.min(this.h, Math.max(y1, y2, y3));
    const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
    if (!d) return;
    for (let y = minY; y < maxY; y++) for (let x = minX; x < maxX; x++) {
      const a = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / d;
      const b = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / d;
      if (a >= 0 && b >= 0 && a + b <= 1) this.set(x, y, c, alpha);
    }
  }
  text(str: string, cx: number, top: number, scale: number, c: RGB) {
    const advance = 6 * scale;
    let x = cx - (str.length * advance - scale) / 2;
    for (const ch of str) {
      const glyph = FONT[ch] ?? FONT["?"];
      for (let row = 0; row < 7; row++)
        for (let col = 0; col < 5; col++)
          if (glyph[row][col] === "#") this.rect(x + col * scale, top + row * scale, scale, scale, c);
      x += advance;
    }
  }

  roundRect(x:number,y:number,w:number,h:number,r:number,c:RGB,alpha=1){
    this.rect(x+r,y,w-2*r,h,c,alpha); this.rect(x,y+r,w,h-2*r,c,alpha);
    for(const [cx,cy] of [[x+r,y+r],[x+w-r,y+r],[x+r,y+h-r],[x+w-r,y+h-r]]) this.circle(cx,cy,r,c,alpha);
  }
  line(x1:number,y1:number,x2:number,y2:number,t:number,c:RGB,alpha=1){
    const steps=Math.max(2,Math.ceil(Math.hypot(x2-x1,y2-y1)/2));
    for(let i=0;i<=steps;i++) this.circle(x1+(x2-x1)*i/steps,y1+(y2-y1)*i/steps,t/2,c,alpha);
  }
  textWidth(str:string,scale:number){return str.length*6*scale-scale;}
  textAt(str:string,x:number,top:number,scale:number,c:RGB){ // left-aligned
    const advance=6*scale; let cx=x;
    for(const ch of str){const glyph=FONT[ch]??FONT["?"];
      for(let row=0;row<7;row++)for(let col=0;col<5;col++)
        if(glyph[row][col]==="#")this.rect(cx+col*scale,top+row*scale,scale,scale,c);
      cx+=advance;}
  }
  boldText(str:string,cx:number,top:number,scale:number,c:RGB,outline:RGB){
    const o=Math.max(2,Math.round(scale*0.34));
    for(const [dx,dy] of [[-o,0],[o,0],[0,-o],[0,o],[-o,-o],[o,-o],[-o,o],[o,o],[0,o*1.6]])
      this.text(str,cx+dx,top+dy,scale,outline);
    this.text(str,cx,top,scale,c);
  }
  downscale(f: number): Canvas {
    const out = new Canvas(this.w / f, this.h / f);
    for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) {
        const p = ((y * f + j) * this.w + x * f + i) * 3;
        r += this.px[p]; g += this.px[p + 1]; b += this.px[p + 2];
      }
      const n = f * f, o = (y * out.w + x) * 3;
      out.px[o] = Math.round(r / n); out.px[o + 1] = Math.round(g / n); out.px[o + 2] = Math.round(b / n);
    }
    return out;
  }
}

function motif(cv: Canvas, key: string, cx: number, cy: number, s: number) {
  const gold: RGB = [249, 199, 79], white: RGB = [255, 255, 255];
  if (key === "christmas" || key === "boxing-day") {
    // Christmas tree: layered triangles, trunk, star, baubles.
    cv.triangle(cx, cy - 95 * s, cx - 62 * s, cy - 10 * s, cx + 62 * s, cy - 10 * s, [22, 101, 52]);
    cv.triangle(cx, cy - 62 * s, cx - 82 * s, cy + 38 * s, cx + 82 * s, cy + 38 * s, [21, 128, 61]);
    cv.triangle(cx, cy - 24 * s, cx - 100 * s, cy + 82 * s, cx + 100 * s, cy + 82 * s, [22, 163, 74]);
    cv.rect(cx - 13 * s, cy + 82 * s, 26 * s, 30 * s, [120, 72, 20]);
    star(cv, cx, cy - 108 * s, 24 * s, gold);
    const baubles: Array<[number, number, RGB]> = [
      [-34, -34, [239, 68, 68]], [30, -18, gold], [-52, 22, gold],
      [48, 34, [239, 68, 68]], [0, 52, white], [-18, 66, [239, 68, 68]], [66, 66, gold],
    ];
    for (const [dx, dy, c] of baubles) cv.circle(cx + dx * s, cy + dy * s, 9 * s, c);
  } else if (key === "valentines" || key === "mothers-day-note") {
    // Heart via implicit curve.
    const r = 78 * s;
    for (let y = cy - r; y < cy + r; y++) for (let x = cx - r; x < cx + r; x++) {
      const nx = (x - cx) / (r * 0.92), ny = -(y - cy) / (r * 0.92) + 0.12;
      if ((nx * nx + ny * ny - 1) ** 3 - nx * nx * ny ** 3 <= 0) cv.set(x, y, [236, 72, 153]);
    }
  } else {
    star(cv, cx, cy, 82 * s, gold);
    cv.circle(cx, cy, 26 * s, white, 0.9);
  }
}
function star(cv: Canvas, cx: number, cy: number, r: number, c: RGB) {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.45 : r;
    pts.push([cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)]);
  }
  for (let i = 1; i < 9; i++) cv.triangle(pts[0][0], pts[0][1], pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], c);
}

// --- PNG encoding (IHDR/IDAT/IEND, filter 0, zlib deflate) ---
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(cv: Canvas): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cv.w, 0); ihdr.writeUInt32BE(cv.h, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  const raw = Buffer.alloc(cv.h * (1 + cv.w * 3));
  for (let y = 0; y < cv.h; y++) {
    raw[y * (1 + cv.w * 3)] = 0;
    raw.set(cv.px.subarray(y * cv.w * 3, (y + 1) * cv.w * 3), y * (1 + cv.w * 3) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Greeting-card photo as PNG bytes (1600x900), safe to attach/inline in email.
 *  Rich festive card in a rich festive style: string lights, gifts, tree,
 *  subtitle pill, school + motto, and both portal domains in a pill. */
export function bannerPng(o: HolidayOccasion, school = "KIWANJA NDEGE JUNIOR SECONDARY SCHOOL", motto = "ARISE AND SHINE THE SKY IS THE LIMIT"): Buffer {
  const cv = new Canvas(W * SS, H * SS);
  const c1 = hex(o.colors[0]), c2 = hex(o.colors[1]);
  const festive = ["christmas", "boxing-day", "new-year", "new-years-eve"].includes(o.key);
  const deep: RGB = festive ? [88, 10, 18] : mix(c1, [0, 0, 0], 0.45);
  const warm: RGB = festive ? [185, 28, 28] : c1;
  const glow: RGB = festive ? [217, 119, 6] : c2;
  // Vertical festive gradient with a warm centre glow.
  for (let y = 0; y < cv.h; y++) {
    const t = y / cv.h;
    const row = t < 0.55 ? mix(deep, warm, t / 0.55) : mix(warm, glow, (t - 0.55) / 0.45);
    cv.rect(0, y, cv.w, 1, row);
  }
  cv.circle(800 * SS, 330 * SS, 520 * SS, [255, 214, 120], 0.16);
  cv.circle(800 * SS, 330 * SS, 330 * SS, [255, 230, 160], 0.14);
  // Snow / sparkle.
  let seed = 1234567;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 260; i++)
    cv.circle(rand() * cv.w, rand() * cv.h, (1.5 + rand() * 3.5) * SS, [255, 250, 230], 0.35 + rand() * 0.5);
  // String lights across the top (two swags, coloured bulbs with glow).
  const bulbCols: RGB[] = [[239,68,68],[249,199,79],[34,197,94],[59,130,246],[236,72,153],[255,255,255]];
  for (const [x0, x1, sag] of [[-40, 820, 120], [780, 1640, 120]] as const) {
    let px = x0 * SS, py = 6 * SS;
    for (let i = 1; i <= 60; i++) {
      const t = i / 60, x = (x0 + (x1 - x0) * t) * SS;
      const y = (6 + sag * 4 * t * (1 - t)) * SS;
      cv.line(px, py, x, y, 3 * SS, [40, 20, 10], 0.85); px = x; py = y;
      if (i % 4 === 0) {
        const col = bulbCols[(i / 4) % bulbCols.length];
        cv.circle(x, y + 16 * SS, 17 * SS, col, 0.28);
        cv.circle(x, y + 16 * SS, 9 * SS, col);
        cv.circle(x - 3 * SS, y + 12 * SS, 3 * SS, [255, 255, 255], 0.9);
      }
    }
  }
  // Snowy ground hills.
  cv.circle(240 * SS, 1010 * SS, 420 * SS, [255, 248, 235], 0.92);
  cv.circle(1420 * SS, 1030 * SS, 480 * SS, [255, 244, 220], 0.92);
  cv.circle(820 * SS, 1080 * SS, 520 * SS, [255, 250, 240], 0.95);
  // Decorated tree, right side.
  const tx = 1335 * SS, ty = 470 * SS;
  cv.triangle(tx, ty - 250 * SS, tx - 130 * SS, ty - 60 * SS, tx + 130 * SS, ty - 60 * SS, [20, 83, 45]);
  cv.triangle(tx, ty - 170 * SS, tx - 165 * SS, ty + 60 * SS, tx + 165 * SS, ty + 60 * SS, [22, 101, 52]);
  cv.triangle(tx, ty - 80 * SS, tx - 200 * SS, ty + 185 * SS, tx + 200 * SS, ty + 185 * SS, [21, 128, 61]);
  cv.rect(tx - 24 * SS, ty + 185 * SS, 48 * SS, 55 * SS, [120, 72, 20]);
  star(cv, tx, ty - 275 * SS, 42 * SS, [249, 199, 79]);
  for (let i = 0; i < 42; i++) {
    const yy = ty - 220 * SS + rand() * 380 * SS;
    const spread = 30 * SS + ((yy - (ty - 250 * SS)) / (435 * SS)) * 165 * SS;
    cv.circle(tx + (rand() * 2 - 1) * spread, yy, (6 + rand() * 6) * SS, bulbCols[i % bulbCols.length]);
  }
  // Gift boxes, bottom corners.
  const gift = (gx: number, gy: number, gw: number, gh: number, box: RGB, ribbon: RGB) => {
    cv.roundRect(gx * SS, gy * SS, gw * SS, gh * SS, 10 * SS, box);
    cv.rect((gx - 8) * SS, (gy - 22) * SS, (gw + 16) * SS, 26 * SS, mix(box, [255,255,255], 0.18));
    cv.rect((gx + gw / 2 - 11) * SS, (gy - 22) * SS, 22 * SS, (gh + 22) * SS, ribbon);
    cv.circle((gx + gw / 2 - 20) * SS, (gy - 34) * SS, 16 * SS, ribbon);
    cv.circle((gx + gw / 2 + 20) * SS, (gy - 34) * SS, 16 * SS, ribbon);
  };
  gift(70, 700, 150, 130, [185, 28, 28], [249, 199, 79]);
  gift(215, 745, 110, 95, [22, 101, 52], [239, 68, 68]);
  gift(1160, 760, 105, 90, [29, 78, 216], [249, 199, 79]);
  gift(90, 300, 92, 82, [22, 101, 52], [249, 199, 79]);
  // Gold double border with corner baubles.
  const gold: RGB = [212, 175, 55];
  for (const inset of [16, 27]) {
    const t = 4 * SS, a = inset * SS;
    cv.rect(a, a, cv.w - 2 * a, t, gold, 0.95);
    cv.rect(a, cv.h - a - t, cv.w - 2 * a, t, gold, 0.95);
    cv.rect(a, a, t, cv.h - 2 * a, gold, 0.95);
    cv.rect(cv.w - a - t, a, t, cv.h - 2 * a, gold, 0.95);
  }
  const fit = (str: string, maxScale: number, maxW = 1380) =>
    Math.max(3, Math.min(maxScale, Math.floor((maxW * SS) / (Math.max(1, str.length) * 6))));
  // Headline, word-coloured with a thick outline, thick dark outline.
  const words = o.headline.split(" ");
  const wordCols: RGB[] = [[255, 213, 79], [255, 255, 255], [74, 222, 128], [255, 213, 79]];
  const hs = fit(o.headline, 17 * SS, 1180);
  const totalW = cv.textWidth(o.headline, hs);
  let wx = 800 * SS - totalW / 2;
  words.forEach((word, i) => {
    const ww = cv.textWidth(word, hs);
    cv.boldText(word, wx + ww / 2, 205 * SS, hs, wordCols[i % wordCols.length], [60, 8, 8]);
    wx += ww + 6 * hs;
  });
  // Subtitle pill.
  const sub = festive
    ? "Wishing our learners, parents and staff a blessed festive season."
    : "Wishing our learners, parents and staff a wonderful day.";
  const ss2 = fit(sub, 5.2 * SS, 1050);
  const subW = cv.textWidth(sub, ss2) + 70 * SS;
  cv.roundRect(800 * SS - subW / 2, 345 * SS, subW, 62 * SS, 31 * SS, [255, 251, 235], 0.96);
  cv.text(sub, 800 * SS, 362 * SS, ss2, [120, 53, 15]);
  // School name + motto.
  cv.boldText(school, 800 * SS, 452 * SS, fit(school, 7.5 * SS, 1250), [255, 247, 214], [60, 8, 8]);
  const mottoText = motto || "ARISE AND SHINE THE SKY IS THE LIMIT";
  cv.boldText(mottoText, 800 * SS, 545 * SS, fit(mottoText, 5.6 * SS, 1100), [255, 213, 79], [60, 8, 8]);
  // Both portal domains in one maroon pill (main + Vercel alternative).
  const domains = "kiwanja.briantech.eu.cc  -  Alternative: kiwanjandege.vercel.app";
  const ds = fit(domains, 4.6 * SS, 1150);
  const domW = cv.textWidth(domains, ds) + 80 * SS;
  cv.roundRect(800 * SS - domW / 2, 632 * SS, domW, 58 * SS, 29 * SS, [88, 10, 18], 0.95);
  cv.text(domains, 800 * SS, 649 * SS, ds, [255, 255, 255]);
  return encodePng(cv.downscale(SS));
}

// Photographic festive cards (pre-composited 1600x900 JPGs in public/, from
// holiday-banner-bg.jpg): clear learner photo card, with
// Kiwanja name, motto and BOTH domains baked in. Server fetches the JPG and
// attaches it CID-inline; illustrated bannerPng above is the fallback.
export const PHOTO_BANNER_KEYS = ["christmas", "boxing-day", "christmas-eve", "new-year", "new-years-eve"] as const;
export function photoBannerPath(key: string): string | null {
  return (PHOTO_BANNER_KEYS as readonly string[]).includes(key) ? `/holiday-banner-${key}.jpg` : null;
}
