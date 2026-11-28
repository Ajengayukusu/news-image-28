// news-image-28: one day of world news, Saturday 28 November 2026, drawn as a
// newspaper front page. Node 22, standard library only, no network, no assets.
// The program draws every pixel itself: a 5x7 bitmap font defined below and a
// small PNG encoder written on top of node:zlib. Output is deterministic:
// the same run twice writes byte-identical files.
//
// Run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// ---- canvas ----

const W = 1024;
const H = 1024;
const BLACK: [number, number, number] = [0, 0, 0];
const RED: [number, number, number] = [176, 0, 0];
const GREY: [number, number, number] = [110, 110, 110];
const LIGHT: [number, number, number] = [238, 238, 238];

const img = new Uint8Array(W * H * 3).fill(255);

function px(x: number, y: number, c: [number, number, number]): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  img[i] = c[0];
  img[i + 1] = c[1];
  img[i + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: [number, number, number]): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) px(xx, yy, c);
  }
}

function hline(x: number, y: number, w: number, c: [number, number, number]): void {
  rect(x, y, w, 1, c);
}

function vline(x: number, y: number, h: number, c: [number, number, number]): void {
  rect(x, y, 1, h, c);
}

function frame(x: number, y: number, w: number, h: number, t: number, c: [number, number, number]): void {
  rect(x, y, w, t, c);
  rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c);
  rect(x + w - t, y, t, h, c);
}

function line(x0: number, y0: number, x1: number, y1: number, c: [number, number, number]): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    px(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

// ---- 5x7 bitmap font (each glyph: 7 rows, 5 bits, bit 4 is the left pixel) ----

const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  '2': [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  '3': [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  '6': [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ',': [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  '-': [0, 0, 0, 0x0e, 0, 0, 0],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  ':': [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ';': [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  '?': [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  '/': [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  '(': [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ')': [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  '%': [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  '+': [0, 0x04, 0x04, 0x0e, 0x04, 0x04, 0],
  '&': [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  '=': [0, 0, 0x0e, 0, 0x0e, 0, 0],
  '*': [0, 0x04, 0x15, 0x0e, 0x15, 0x04, 0],
  '"': [0x0a, 0x0a, 0x0a, 0, 0, 0, 0],
};

const ADVANCE = 6; // glyph cells per character, including 1 cell of spacing

function textWidth(s: string, scale: number): number {
  return s.toUpperCase().length * ADVANCE * scale;
}

function drawText(s: string, x: number, y: number, scale: number, c: [number, number, number]): void {
  let cx = x;
  for (const ch of s.toUpperCase()) {
    const g = FONT[ch] ?? FONT[' '];
    for (let r = 0; r < 7; r++) {
      const row = g[r] ?? 0;
      for (let col = 0; col < 5; col++) {
        if (row & (1 << (4 - col))) {
          rect(cx + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += ADVANCE * scale;
  }
}

function drawTextCentered(s: string, cx: number, y: number, scale: number, c: [number, number, number]): void {
  drawText(s, cx - Math.floor(textWidth(s, scale) / 2), y, scale, c);
}

function wrap(s: string, scale: number, maxW: number): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur === '' ? w : `${cur} ${w}`;
    if (textWidth(trial, scale) <= maxW || cur === '') {
      cur = trial;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

// ---- PNG encoder (colour type 2, 8-bit RGB, filter 0 on every row) ----

const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    Buffer.from(img.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- newspaper layout ----

const MARGIN = 32;
const COL_W = 464;
const COL_A_X = MARGIN;
const COL_B_X = 1024 - MARGIN - COL_W;

// One story block: red kicker, bold headline, short body. Returns the y below it.
function story(x: number, y: number, kicker: string, headline: string, body: string): number {
  drawText(kicker, x, y, 2, RED);
  let yy = y + 14 + 3;
  for (const ln of wrap(headline, 3, COL_W)) {
    drawText(ln, x, yy, 3, BLACK);
    yy += 21 + 2;
  }
  yy += 2;
  for (const ln of wrap(body, 2, COL_W)) {
    drawText(ln, x, yy, 2, BLACK);
    yy += 14 + 2;
  }
  return yy;
}

function drawPage(): void {
  // Outer frame.
  frame(8, 8, W - 16, H - 16, 4, BLACK);

  // Masthead.
  drawTextCentered('THE WORLD IN ONE PAGE', 512, 30, 6, BLACK);
  rect(MARGIN, 84, W - 2 * MARGIN, 2, BLACK);
  drawTextCentered('SATURDAY 28 NOVEMBER 2026', 512, 96, 3, BLACK);
  rect(MARGIN, 128, W - 2 * MARGIN, 4, BLACK);
  rect(MARGIN, 136, W - 2 * MARGIN, 1, BLACK);

  // Lead story.
  drawText('LOS ANGELES', MARGIN, 152, 2, RED);
  drawTextCentered('QUAKE SHAKES LOS ANGELES', 512, 176, 6, BLACK);

  // Seismic trace strip: a fixed zigzag, magnitude label at the right.
  const boxY = 232;
  frame(MARGIN, boxY, W - 2 * MARGIN, 44, 2, BLACK);
  const trace = [0, 1, 3, -2, 5, -8, 14, -22, 30, -18, 9, -4, 2, -1, 1, 0, -1, 2, -5, 8, -11, 6, -3, 1, 0, 0, 1, -2, 4, -6, 3, -1, 0];
  const base = boxY + 22;
  let prevX = 56;
  let prevY = base;
  for (let i = 1; i < trace.length; i++) {
    const nx = 56 + i * 24;
    const ny = base - Math.round(trace[i]! * 0.6);
    line(prevX, prevY, nx, ny, BLACK);
    line(prevX, prevY + 1, nx, ny + 1, BLACK);
    prevX = nx;
    prevY = ny;
  }
  drawText('M5.0', 836, boxY + 5, 5, RED);

  // Lead body.
  let yy = 292;
  const lead =
    'A MAGNITUDE 5.0 EARTHQUAKE STRUCK OFF MANHATTAN BEACH ON SATURDAY MORNING, FOLLOWED BY AFTERSHOCKS. ' +
    'A CEILING FELL AT LOS ANGELES INTERNATIONAL AIRPORT. NO MAJOR DAMAGE OR CASUALTIES WERE REPORTED.';
  for (const ln of wrap(lead, 2, W - 2 * MARGIN)) {
    drawText(ln, MARGIN, yy, 2, BLACK);
    yy += 14 + 2;
  }

  // Divider above the columns.
  const colTop = yy + 12;
  rect(MARGIN, colTop, W - 2 * MARGIN, 2, BLACK);
  const colY = colTop + 14;

  // Column A.
  let aY = colY;
  aY = story(COL_A_X, aY, 'KUNAR, AFGHANISTAN', 'BLAST BESIDE SCHOOL KILLS 7 TO 10',
    'AN EXPLOSIVES DEPOT BLEW UP BESIDE A SCHOOL IN ASADABAD, KUNAR. ABOUT 99 TO 110 PEOPLE WERE HURT.') + 6;
  aY = story(COL_A_X, aY, 'RUSSIA - UKRAINE', 'DRONE WAR: RECORD CLAIMS',
    'RUSSIA CLAIMED 1,246 UKRAINIAN DRONES DOWNED OVERNIGHT, A RECORD NOT YET VERIFIED. ' +
    'KYIV SAID RUSSIA SENT 162 DRONES AND PROPOSED A BLACK SEA CEASEFIRE.') + 6;
  aY = story(COL_A_X, aY, 'SAUDI ARABIA', 'THIRD HOUTHI MISSILE STOPPED',
    'SAUDI AIR DEFENCE SHOT DOWN A HOUTHI CRUISE MISSILE HEADED FOR RIYADH, THE THIRD IN 72 HOURS.') + 6;
  aY = story(COL_A_X, aY, 'GAZA', 'ISRAELI STRIKE KILLS TWO MSF STAFF',
    'AN ISRAELI STRIKE IN GAZA CITY KILLED TWO STAFF OF MEDECINS SANS FRONTIERES.');

  // Column B.
  let bY = colY;
  bY = story(COL_B_X, bY, 'AUSTRALIA', 'CONSERVATIVES WIN VICTORIA',
    'A LANDSLIDE WIN IN VICTORIA ENDS 12 YEARS OF LABOR RULE.') + 6;
  bY = story(COL_B_X, bY, 'TAIWAN', 'TAIWAN VOTES AS CHINA SENDS JETS',
    'LOCAL ELECTIONS AND A NUCLEAR REFERENDUM, AS CHINA SENT 33 WARPLANES AND 8 WARSHIPS AROUND THE ISLAND.') + 6;
  bY = story(COL_B_X, bY, 'SPAIN', 'SPAIN VOTES ON SUNDAY',
    "THE PEOPLE'S PARTY LEADS THE POLLS BEFORE SUNDAY'S SNAP ELECTION.") + 6;
  bY = story(COL_B_X, bY, 'GERMANY', 'GERMANY PASSES RECORD BUDGET',
    'THE BUNDESTAG APPROVED A RECORD 556 BILLION EURO BUDGET FOR 2027.') + 6;
  bY = story(COL_B_X, bY, 'KENYA', 'CULT LEADER GUILTY',
    'PAUL MACKENZIE WAS CONVICTED OVER THE DEATHS OF 123 OF HIS FOLLOWERS.');

  // Vertical divider between the columns, now with its true height.
  const colBottom = Math.max(aY, bY);
  vline(512, colY, colBottom - colY, GREY);

  // Also today: four briefs in two columns.
  const footTop = colBottom + 14;
  rect(MARGIN, footTop, W - 2 * MARGIN, 2, BLACK);
  drawText('ALSO TODAY', MARGIN, footTop + 12, 2, RED);
  const briefs: [number, string][] = [
    [COL_A_X, 'PERU: MILITARY HELICOPTER CRASH KILLS 8'],
    [COL_B_X, 'EL NINO FLOODS HIT PERU AND ECUADOR'],
    [COL_A_X, 'MYANMAR AIR STRIKE HITS WEDDING PARTY, ABOUT 20 KILLED'],
    [COL_B_X, 'US DISABLES TANKER PACIFIC ARCHER OVER IRAN BLOCKADE'],
  ];
  let fy = footTop + 34;
  for (let i = 0; i < briefs.length; i += 2) {
    let rowH = 0;
    for (let j = 0; j < 2; j++) {
      const item = briefs[i + j]!;
      const lines = wrap(item[1], 2, COL_W - 18);
      rect(item[0], fy + 2, 8, 8, RED);
      let ly = fy;
      for (const ln of lines) {
        drawText(ln, item[0] + 18, ly, 2, BLACK);
        ly += 14 + 2;
      }
      rowH = Math.max(rowH, ly - fy);
    }
    fy += rowH + 8;
  }
  console.error(`layout: columns end a=${aY} b=${bY}, footer ends y=${fy}`);
}

// ---- run ----

function main(): void {
  drawPage();
  const png = encodePng();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? join(process.cwd(), 'out');
  mkdirSync(outDir, { recursive: true });
  // Clear the contents of the output directory one entry at a time.
  // The directory itself is never removed.
  for (const entry of readdirSync(outDir)) {
    rmSync(join(outDir, entry), { recursive: true, force: true });
  }
  const outPath = join(outDir, 'entry.png');
  writeFileSync(outPath, png);
  const sha = createHash('sha256').update(png).digest('hex');
  console.error(`wrote ${outPath} (${png.length} bytes, sha256 ${sha})`);
}

main();
