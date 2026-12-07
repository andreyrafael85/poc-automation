#!/usr/bin/env node
// The Dynatrace horizontal logo for the problem-impact report's PDF (3.9.8, the owner's request of 2026-12-06: "no título
// superior … incluir a logo da Dynatrace"), as PDF path operators — vector, so it stays sharp, and pure ASCII, as every stream
// of that PDF is. Read from the brand kit's reversed horizontal logo (white wordmark, for the PDF's dark band); called by
// `npm run brand:install`, and runnable alone:
//
//   node scripts/gen-pdf-logo.mjs <Dt_Logo_Color-Rev-Horizontal.svg>
//
// It understands what that artwork uses: <path> (M L H V C S Q T Z, absolute and relative) and <polygon>, each with its own
// fill; no transform, no stroke. Anything else stops it, rather than draw a logo wrong.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PDF_LOGO_OUT = path.join(ROOT, 'ui/app/features/builder/impactPdfLogo.ts');

const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
const round = (v) => {
  const r = Math.round(v * 100) / 100;
  return String(Object.is(r, -0) ? 0 : r);
};

/** One SVG path's data as PDF operators in the artwork's own coordinates (y down; the writer flips it). */
export function pathOps(d) {
  const tokens = [...d.matchAll(/([MmLlHhVvCcSsQqTtZz])|([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g)].map((m) => (m[1] !== undefined ? m[1] : Number(m[2])));
  const out = [];
  let i = 0;
  let cmd = null;
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let lastCtrl = null; // the previous cubic's second control point, for S
  let lastQuad = null; // the previous quadratic's control point, for T
  const num = () => {
    const v = tokens[i];
    if (typeof v !== 'number') throw new Error(`a number was expected in the path at ${i}`);
    i += 1;
    return v;
  };
  const curve = (x1, y1, x2, y2, x3, y3) => out.push(`${round(x1)} ${round(y1)} ${round(x2)} ${round(y2)} ${round(x3)} ${round(y3)} c`);
  while (i < tokens.length) {
    if (typeof tokens[i] === 'string') {
      cmd = tokens[i];
      i += 1;
      if (cmd === 'Z' || cmd === 'z') {
        out.push('h');
        x = sx;
        y = sy;
        lastCtrl = null;
        lastQuad = null;
        continue;
      }
    } else if (cmd === null) throw new Error('the path starts with a number');
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case 'M': {
        x = ox + num();
        y = oy + num();
        sx = x;
        sy = y;
        out.push(`${round(x)} ${round(y)} m`);
        cmd = rel ? 'l' : 'L'; // further pairs are lines
        lastCtrl = null;
        lastQuad = null;
        break;
      }
      case 'L':
        x = ox + num();
        y = oy + num();
        out.push(`${round(x)} ${round(y)} l`);
        lastCtrl = null;
        lastQuad = null;
        break;
      case 'H':
        x = (rel ? x : 0) + num();
        out.push(`${round(x)} ${round(y)} l`);
        lastCtrl = null;
        lastQuad = null;
        break;
      case 'V':
        y = (rel ? y : 0) + num();
        out.push(`${round(x)} ${round(y)} l`);
        lastCtrl = null;
        lastQuad = null;
        break;
      case 'C': {
        const x1 = ox + num();
        const y1 = oy + num();
        const x2 = ox + num();
        const y2 = oy + num();
        x = ox + num();
        y = oy + num();
        curve(x1, y1, x2, y2, x, y);
        lastCtrl = [x2, y2];
        lastQuad = null;
        break;
      }
      case 'S': {
        const [x1, y1] = lastCtrl === null ? [x, y] : [2 * x - lastCtrl[0], 2 * y - lastCtrl[1]];
        const x2 = ox + num();
        const y2 = oy + num();
        x = ox + num();
        y = oy + num();
        curve(x1, y1, x2, y2, x, y);
        lastCtrl = [x2, y2];
        lastQuad = null;
        break;
      }
      case 'Q':
      case 'T': {
        const [qx, qy] = cmd.toUpperCase() === 'Q' ? [ox + num(), oy + num()] : lastQuad === null ? [x, y] : [2 * x - lastQuad[0], 2 * y - lastQuad[1]];
        const ex = ox + num();
        const ey = oy + num();
        curve(x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey);
        x = ex;
        y = ey;
        lastQuad = [qx, qy];
        lastCtrl = null;
        break;
      }
      default:
        throw new Error(`path command ${cmd} is not supported`);
    }
  }
  return out.join(' ');
}

/** A #rrggbb fill as the PDF's "r g b" (0–1, three decimals). */
export function rgbOf(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3)).join(' ');
}

/** The artwork as [{ rgb, ops }] and its size, read from the SVG text. */
export function logoOf(svg) {
  if (/\btransform=|<(?:circle|ellipse|rect|line|polyline|text|image|use)\b|stroke="(?!none)/.test(svg)) throw new Error('the logo uses an element or a transform this reader does not draw');
  const box = /viewBox="([\d.\s-]+)"/.exec(svg)?.[1].trim().split(/\s+/).map(Number);
  if (box === undefined || box.length !== 4 || box[0] !== 0 || box[1] !== 0) throw new Error('the logo has no viewBox starting at 0 0');
  const shapes = [];
  for (const m of svg.matchAll(/<(path|polygon)\b([^>]*)>/g)) {
    const attrs = m[2];
    const fill = /\bfill="(#[0-9A-Fa-f]{6})"/.exec(attrs)?.[1];
    if (fill === undefined) throw new Error('a shape without a colour fill');
    if (m[1] === 'path') {
      const d = /\bd="([^"]*)"/.exec(attrs)?.[1];
      if (d === undefined) throw new Error('a path without data');
      shapes.push({ rgb: rgbOf(fill), ops: pathOps(d.replace(/\s+/g, ' ')) });
    } else {
      const points = /\bpoints="([^"]*)"/.exec(attrs)?.[1].match(NUMBER)?.map(Number) ?? [];
      if (points.length < 6 || points.length % 2 === 1) throw new Error('a polygon without points');
      const ops = [];
      for (let k = 0; k < points.length; k += 2) ops.push(`${round(points[k])} ${round(points[k + 1])} ${k === 0 ? 'm' : 'l'}`);
      shapes.push({ rgb: rgbOf(fill), ops: `${ops.join(' ')} h` });
    }
  }
  if (shapes.length === 0) throw new Error('the logo has no shape');
  return { width: box[2], height: box[3], shapes };
}

export function logoSource(svgFile) {
  const logo = logoOf(fs.readFileSync(svgFile, 'utf8'));
  return `/* eslint-disable */
// AUTO-GENERATED by scripts/gen-pdf-logo.mjs (called by \`npm run brand:install\`) from the brand kit's reversed horizontal logo
// (${path.basename(svgFile)}): the Dynatrace logo of the problem-impact report's PDF, as PDF path operators in the artwork's
// own coordinates (y down; the writer places and flips it). Do not edit by hand.

/** The artwork's width and height, in its own units. */
export const PDF_LOGO_SIZE = { width: ${logo.width}, height: ${logo.height} };

/** Each shape: its fill (PDF "r g b") and its path. Empty in a copy without the brand (\`npm run brand:strip\`): no logo. */
export const PDF_LOGO_SHAPES: readonly { rgb: string; ops: string }[] = ${JSON.stringify(logo.shapes, null, 2)};
`;
}

/** The stub of a copy without the brand: no shape, so the PDF shows no logo. */
export function logoStub(note) {
  return `${note}
export const PDF_LOGO_SIZE = { width: 800, height: 142 };
export const PDF_LOGO_SHAPES: readonly { rgb: string; ops: string }[] = [];
`;
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const svg = process.argv[2];
  if (svg === undefined || !fs.existsSync(svg)) {
    console.error('usage: node scripts/gen-pdf-logo.mjs <Dt_Logo_Color-Rev-Horizontal.svg>');
    process.exit(1);
  }
  fs.writeFileSync(PDF_LOGO_OUT, logoSource(svg));
  console.log(`pdf logo → ${path.relative(ROOT, PDF_LOGO_OUT)}`);
}
