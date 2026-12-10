import { PDF_LOGO_SHAPES, PDF_LOGO_SIZE } from './impactPdfLogo';
import { HELVETICA_BOLD_WIDTHS, HELVETICA_WIDTHS } from './impactPdfMetrics';

/**
 * 3.9.8 — the PDF of the daily problem-impact report, written by the workflow itself (the owner's order of 2026-12-06: "o pdf
 * precisa ser gerado igual o anexo"). Neither the Workflows e-mail action nor the Email API attaches a file (the API's request
 * has recipients, a subject and a text or HTML body, read on 2026-12-06), so the workflow writes the PDF as a document of the
 * Document service (any content up to 50 MB, its Content-Type kept) and the e-mail links to it. Measured on the lab the same
 * day: a PDF written by the service user as a shared document was read back, byte for byte, by another user.
 *
 * The workflow's JavaScript runtime has no PDF library, so this is a small PDF writer of its own: A4 pages, the PDF standard
 * fonts (Helvetica, Helvetica-Bold, Courier, Courier-Bold) in WinAnsi with their published widths, filled and stroked shapes,
 * and text that wraps by those widths. A character WinAnsi lacks keeps its base letter, a known symbol its ASCII form, an emoji
 * nothing. Plain JavaScript (it runs in the workflow after `IMPACT_REPORT_SOURCE`, whose helpers it uses), tested.
 */

/**
 * The tables the writer reads, as declarations of its script: the fonts' widths and (3.9.8, the owner's request of
 * 2026-12-06: "no título superior … incluir a logo da Dynatrace") the Dynatrace logo as PDF paths — none in a copy without the
 * brand, and the band then keeps its plain layout. Pure.
 */
export function pdfWidthsSource(): string {
  return [
    `var PDF_WIDTHS = { R: ${JSON.stringify(HELVETICA_WIDTHS)}, B: ${JSON.stringify(HELVETICA_BOLD_WIDTHS)} };`,
    `var PDF_LOGO = { width: ${PDF_LOGO_SIZE.width}, height: ${PDF_LOGO_SIZE.height}, shapes: ${JSON.stringify(PDF_LOGO_SHAPES)} };`,
  ].join('\n');
}

export const IMPACT_PDF_SOURCE = String.raw`// ---- A small PDF writer (A4, the standard fonts in WinAnsi) ----
var PDF_W = 595.28, PDF_H = 841.89, PDF_M = 36, PDF_TOP = 36, PDF_BOTTOM = PDF_H - 46;
var PDF_C = { ink: "#1f2430", soft: "#5c6370", faint: "#8a919e", line: "#dfe2e8", band: "#17181f", bandSub: "#b9bccb", chip: "#5b5bd6",
  accent: "#4b47c9", accentBg: "#eef0ff", red: "#d1293d", green: "#1f8a4c", blue: "#5468e8", orange: "#ef8a1f", fix: "#d1293d",
  prevent: "#3d3ab2", other: "#6b7280", okBg: "#e2f5e9", okInk: "#1b7a43", outBg: "#eceef2", outInk: "#5c6370", incBg: "#fff1d9", incInk: "#9a5600",
  turquoise: "#00b3c3", purple: "#7f2eff", teal: "#00818c", gold: "#d7b43b", ideal: "#00bb7b" };
var PDF_CP = { "\u20ac": 128, "\u201a": 130, "\u0192": 131, "\u201e": 132, "\u2026": 133, "\u2020": 134, "\u2021": 135, "\u02c6": 136,
  "\u2030": 137, "\u0160": 138, "\u2039": 139, "\u0152": 140, "\u017d": 142, "\u2018": 145, "\u2019": 146, "\u201c": 147, "\u201d": 148,
  "\u2022": 149, "\u2013": 150, "\u2014": 151, "\u02dc": 152, "\u2122": 153, "\u0161": 154, "\u203a": 155, "\u0153": 156, "\u017e": 158, "\u0178": 159 };
var PDF_SWAP = { "\u2192": "->", "\u2190": "<-", "\u2194": "<->", "\u21d2": "=>", "\u2264": "<=", "\u2265": ">=", "\u2248": "~", "\u2260": "!=",
  "\u2212": "-", "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2043": "-", "\u2009": " ", "\u200a": " ", "\u202f": " ", "\u2007": " ",
  "\u25b2": "^", "\u25bc": "v", "\u2713": "v", "\u2714": "v", "\u2717": "x", "\u2718": "x", "\u2032": "'", "\u2033": "\"", "\u00a0": " " };
// The text as WinAnsi codes: a letter WinAnsi lacks keeps its base letter, a known symbol its ASCII form, an emoji nothing.
function pdfCodes(s) {
  var str = String(s == null ? "" : s);
  if (str.normalize) str = str.normalize("NFC");
  var out = [];
  for (var ch of str) {
    var c = ch.codePointAt(0);
    if (c === 9 || c === 10 || c === 13) { out.push(32); continue; }
    if ((c >= 32 && c < 127) || (c >= 160 && c <= 255)) { out.push(c); continue; }
    if (PDF_CP[ch] !== undefined) { out.push(PDF_CP[ch]); continue; }
    var sw = PDF_SWAP[ch];
    if (sw !== undefined) { for (var i = 0; i < sw.length; i++) out.push(sw.charCodeAt(i)); continue; }
    if (c < 32 || (c >= 127 && c < 160) || c > 0xffff || (c >= 0x2190 && c <= 0x2bff) || (c >= 0xfe00 && c <= 0xfe0f) || c === 0x200d || c === 0x200b) continue;
    var base = ch.normalize ? ch.normalize("NFD").charCodeAt(0) : 63;
    out.push((base >= 32 && base < 127) || (base >= 160 && base <= 255) ? base : 63);
  }
  return out;
}
function pdfWidth(codes, font, size) {
  var t = font === "B" ? PDF_WIDTHS.B : font === "R" ? PDF_WIDTHS.R : null;
  var w = 0;
  for (var i = 0; i < codes.length; i++) w += t ? (t[codes[i] - 32] || 556) : 600;
  return (w * size) / 1000;
}
function pdfStr(codes) {
  var s = "";
  for (var i = 0; i < codes.length; i++) {
    var c = codes[i];
    if (c === 40 || c === 41 || c === 92) s += "\\" + String.fromCharCode(c);
    else if (c < 32 || c > 126) s += "\\" + ("00" + c.toString(8)).slice(-3);
    else s += String.fromCharCode(c);
  }
  return "(" + s + ")";
}
function pdfNum(v) { return String(Math.round(v * 100) / 100); }
function pdfRgb(hex) {
  var n = parseInt(String(hex).replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) { return (v / 255).toFixed(3); }).join(" ");
}
var PDF_FONT = { R: "/F1", B: "/F2", M: "/F3", MB: "/F4" };
// A rectangle (top-left origin, in points from the page's top), with rounded corners when r is given.
function pdfPath(x, y, w, h, r) {
  var X = x, Y = PDF_H - y - h;
  if (!r) return pdfNum(X) + " " + pdfNum(Y) + " " + pdfNum(w) + " " + pdfNum(h) + " re";
  r = Math.min(r, w / 2, h / 2);
  var k = r * 0.5523;
  var p = function () { return Array.prototype.map.call(arguments, pdfNum).join(" "); };
  return [p(X + r, Y) + " m", p(X + w - r, Y) + " l", p(X + w - r + k, Y, X + w, Y + r - k, X + w, Y + r) + " c", p(X + w, Y + h - r) + " l",
    p(X + w, Y + h - r + k, X + w - r + k, Y + h, X + w - r, Y + h) + " c", p(X + r, Y + h) + " l", p(X + r - k, Y + h, X, Y + h - r + k, X, Y + h - r) + " c",
    p(X, Y + r) + " l", p(X, Y + r - k, X + r - k, Y, X + r, Y) + " c", "h"].join(" ");
}
function pdfDoc() {
  var doc = { pages: [], ops: null, y: 0 };
  doc.add = function () { doc.ops = []; doc.pages.push(doc.ops); doc.y = PDF_TOP; };
  doc.ensure = function (h) { if (doc.y + h > PDF_BOTTOM) doc.add(); };
  doc.rect = function (x, y, w, h, fill, stroke, r) {
    var path = pdfPath(x, y, w, h, r);
    if (fill && stroke) doc.ops.push(pdfRgb(fill) + " rg " + pdfRgb(stroke) + " RG 0.75 w " + path + " B");
    else if (fill) doc.ops.push(pdfRgb(fill) + " rg " + path + " f");
    else if (stroke) doc.ops.push(pdfRgb(stroke) + " RG 0.75 w " + path + " S");
  };
  doc.line = function (x1, y1, x2, y2, color, width) {
    doc.ops.push(pdfRgb(color) + " RG " + pdfNum(width || 0.5) + " w " + pdfNum(x1) + " " + pdfNum(PDF_H - y1) + " m " + pdfNum(x2) + " " + pdfNum(PDF_H - y2) + " l S");
  };
  // y is the text's baseline, from the page's top.
  doc.text = function (x, y, codes, font, size, color) {
    if (!codes.length) return;
    doc.ops.push("BT " + PDF_FONT[font] + " " + pdfNum(size) + " Tf " + pdfRgb(color) + " rg " + pdfNum(x) + " " + pdfNum(PDF_H - y) + " Td " + pdfStr(codes) + " Tj ET");
  };
  doc.textAt = function (x, y, codes, font, size, color, align) {
    var w = pdfWidth(codes, font, size);
    doc.text(align === "center" ? x - w / 2 : align === "right" ? x - w : x, y, codes, font, size, color);
  };
  // The Dynatrace logo, its top-left at (x, y) from the page's top, "h" points high; returns its width (0 with no logo).
  doc.logo = function (x, y, h) {
    if (!PDF_LOGO.shapes.length) return 0;
    var s = h / PDF_LOGO.height;
    doc.ops.push("q " + s.toFixed(5) + " 0 0 " + (-s).toFixed(5) + " " + pdfNum(x) + " " + pdfNum(PDF_H - y) + " cm");
    var shapes = PDF_LOGO.shapes;
    shapes.forEach(function (shape) { doc.ops.push(shape.rgb + " rg " + shape.ops + " f"); });
    doc.ops.push("Q");
    return PDF_LOGO.width * s;
  };
  // 3.9.13: a ring sector from angle a0 to a1 (radians, clockwise from 12 o'clock), radii rOut and rIn, centre (cx, cy) from the page's top; each arc in cubic curves of at most a quarter turn.
  doc.sector = function (cx, cy, rOut, rIn, a0, a1, color) {
    var Y = PDF_H - cy, p = function (a, r) { return [cx + r * Math.sin(a), Y + r * Math.cos(a)]; };
    var arc = function (r, from, to) {
      var out = [], steps = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 2))), d = (to - from) / steps, k = (4 / 3) * Math.tan(d / 4);
      for (var i = 0; i < steps; i++) {
        var s = from + i * d, e = s + d, P0 = p(s, r), P3 = p(e, r);
        var P1 = [P0[0] + k * r * Math.cos(s), P0[1] - k * r * Math.sin(s)], P2 = [P3[0] - k * r * Math.cos(e), P3[1] + k * r * Math.sin(e)];
        out.push([P1[0], P1[1], P2[0], P2[1], P3[0], P3[1]].map(pdfNum).join(" ") + " c");
      }
      return out.join(" ");
    };
    var o = p(a0, rOut), inner = p(a1, rIn);
    doc.ops.push(pdfRgb(color) + " rg " + pdfNum(o[0]) + " " + pdfNum(o[1]) + " m " + arc(rOut, a0, a1) + " " + pdfNum(inner[0]) + " " + pdfNum(inner[1]) + " l " + arc(rIn, a1, a0) + " h f");
  };
  doc.triangle = function (x, base, up, color) {
    var pts = up ? [[x, base], [x + 6, base], [x + 3, base - 5.4]] : [[x, base - 5.4], [x + 6, base - 5.4], [x + 3, base]];
    doc.ops.push(pdfRgb(color) + " rg " + pts.map(function (q, i) { return pdfNum(q[0]) + " " + pdfNum(PDF_H - q[1]) + (i ? " l" : " m"); }).join(" ") + " h f");
  };
  doc.add();
  return doc;
}
// Runs of text ({ t, f: "R" | "B" | "M" | "MB", c: colour }) broken into lines of at most "width" points. A line breaks only after a
// space; a word wider than the line is cut by its letters.
function pdfWrap(runs, size, width) {
  var tokens = [], tok = [];
  runs.forEach(function (r) {
    var codes = pdfCodes(r.t), cur = [];
    var flush = function () { if (cur.length) { tok.push({ c: cur, f: r.f || "R", col: r.c }); cur = []; } };
    for (var i = 0; i < codes.length; i++) { cur.push(codes[i]); if (codes[i] === 32) { flush(); tokens.push(tok); tok = []; } }
    flush();
  });
  if (tok.length) tokens.push(tok);
  var lines = [], line = [], lw = 0;
  var bare = function (t) {
    var w = 0;
    t.forEach(function (s, i) { var c = s.c; if (i === t.length - 1 && c[c.length - 1] === 32) c = c.slice(0, -1); w += pdfWidth(c, s.f, size); });
    return w;
  };
  tokens.forEach(function (t) {
    if (!line.length && t.length === 1 && t[0].c.length === 1 && t[0].c[0] === 32) return;
    if (line.length && lw + bare(t) > width) { lines.push(line); line = []; lw = 0; }
    if (!line.length && bare(t) > width) {
      t.forEach(function (s) {
        var cur = [];
        for (var i = 0; i < s.c.length; i++) {
          var add = pdfWidth([s.c[i]], s.f, size);
          if (lw + pdfWidth(cur, s.f, size) + add > width && (cur.length || line.length)) {
            if (cur.length) line.push({ c: cur, f: s.f, col: s.col });
            lines.push(line); line = []; lw = 0; cur = [];
          }
          cur.push(s.c[i]);
        }
        if (cur.length) { line.push({ c: cur, f: s.f, col: s.col }); lw += pdfWidth(cur, s.f, size); }
      });
      return;
    }
    t.forEach(function (s) { line.push(s); lw += pdfWidth(s.c, s.f, size); });
  });
  if (line.length) lines.push(line);
  // Neighbours in the same font and colour are drawn as one piece of text.
  return lines.map(function (l) {
    var out = [];
    l.forEach(function (seg) {
      var prev = out[out.length - 1];
      if (prev && prev.f === seg.f && prev.col === seg.col) out[out.length - 1] = { c: prev.c.concat(seg.c), f: seg.f, col: seg.col };
      else out.push(seg);
    });
    return out;
  });
}
// At most "max" lines; a cut text ends with an ellipsis.
function pdfMax(lines, max) {
  if (lines.length <= max) return lines;
  var out = lines.slice(0, max);
  var last = out[max - 1].slice();
  var seg = last[last.length - 1];
  var c = seg.c.slice();
  while (c.length && c[c.length - 1] === 32) c.pop();
  last[last.length - 1] = { c: c.slice(0, Math.max(0, c.length - 2)).concat([133]), f: seg.f, col: seg.col };
  out[max - 1] = last;
  return out;
}
// 3.9.13: a count with its word in the singular or the plural ("1 entity", "2 entities"; "once").
function pdfCount(n, one, many, cfg) { var v = Math.round(Number(n || 0)); return fill(v === 1 ? one : many, { n: fmt(v, cfg) }); }
function pdfDraw(doc, x, top, lines, size, lead, color) {
  lines.forEach(function (line, i) {
    var cx = x;
    line.forEach(function (s) { doc.text(cx, top + i * lead + size * 0.78, s.c, s.f, size, s.col || color); cx += pdfWidth(s.c, s.f, size); });
  });
  return lines.length * lead;
}
// A template's {placeholders} as runs: the named ones in their own font.
function pdfRuns(template, values, fonts, font, color) {
  var out = [];
  String(template).split(/(\{\w+\})/).forEach(function (part) {
    var m = /^\{(\w+)\}$/.exec(part);
    if (m && values[m[1]] !== undefined) out.push({ t: String(values[m[1]]), f: fonts[m[1]] || font, c: color });
    else if (part) out.push({ t: part, f: font, c: color });
  });
  return out;
}
function pdfBytes(doc, title) {
  var objs = ["<< /Type /Catalog /Pages 2 0 R >>", ""];
  var fontIds = ["Helvetica", "Helvetica-Bold", "Courier", "Courier-Bold"].map(function (f) {
    objs.push("<< /Type /Font /Subtype /Type1 /BaseFont /" + f + " /Encoding /WinAnsiEncoding >>");
    return objs.length;
  });
  var res = "<< /Font << " + fontIds.map(function (id, i) { return "/F" + (i + 1) + " " + id + " 0 R"; }).join(" ") + " >> >>";
  var kids = [];
  doc.pages.forEach(function (ops) {
    var stream = ops.join("\n");
    objs.push("<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream");
    var content = objs.length;
    objs.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pdfNum(PDF_W) + " " + pdfNum(PDF_H) + "] /Resources " + res + " /Contents " + content + " 0 R >>");
    kids.push(objs.length + " 0 R");
  });
  objs[1] = "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + kids.length + " >>";
  objs.push("<< /Title " + pdfStr(pdfCodes(title)) + " /Producer (PoC Automation) >>");
  var info = objs.length;
  var out = "%PDF-1.4\n%âãÏÓ\n";
  var offsets = [];
  objs.forEach(function (o, i) { offsets.push(out.length); out += (i + 1) + " 0 obj\n" + o + "\nendobj\n"; });
  var xref = out.length;
  out += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n";
  offsets.forEach(function (o) { out += ("000000000" + o).slice(-10) + " 00000 n \n"; });
  out += "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R /Info " + info + " 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  var bytes = new Uint8Array(out.length);
  for (var i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
  return bytes;
}

// 3.9.13: a track with its filled part (share 0-100), round ends, the fill never shorter than it is tall.
function pdfMeter(doc, x, y, w, h, share, colour) {
  doc.rect(x, y, w, h, "#e9ebf0", null, h / 2);
  if (share !== null && share > 0) doc.rect(x, y, Math.max(h, (w * Math.min(100, share)) / 100), h, colour, null, h / 2);
}
// 3.9.13: a donut of the parts of one whole (never a cut list): each part's share of the total, a hair of air between them, the total in the centre.
function pdfDonut(doc, cx, cy, r, thick, parts, total, centreText) {
  var sum = parts.reduce(function (s, q) { return s + q.n; }, 0);
  if (sum <= 0) { doc.sector(cx, cy, r, r - thick, 0, Math.PI * 2 - 0.0001, PDF_C.outBg); }
  else {
    var a = 0, gap = parts.length > 1 ? 0.035 : 0;
    parts.forEach(function (q) {
      if (q.n <= 0) return;
      var span = (q.n / sum) * Math.PI * 2;
      if (span > gap * 2) doc.sector(cx, cy, r, r - thick, a + gap / 2, a + span - gap / 2, q.colour);
      a += span;
    });
  }
  var codes = pdfCodes(String(centreText)), size = 11;
  while (size > 6 && pdfWidth(codes, "B", size) > (r - thick) * 2 - 4) size -= 1;
  doc.textAt(cx, cy + size * 0.36, codes, "B", size, PDF_C.ink, "center");
}
function pdfChip(doc, x, y, w, text, fillColour, inkColour) {
  doc.rect(x, y, w, 13, fillColour, null, 3);
  var codes = pdfCodes(text);
  while (codes.length > 1 && pdfWidth(codes, "B", 6.5) > w - 6) codes = codes.slice(0, -1);
  doc.textAt(x + w / 2, y + 9, codes, "B", 6.5, inkColour, "center");
}
// ---- The report, laid out as the owner's sample: the band, who acts, the figures, the hours, what to fix, and why ----
function pdfHourOf(sel, i) { var h = (new Date(sel.from).getUTCHours() + i) % 24; return (h < 10 ? "0" : "") + h; }
function pdfNice(max) {
  if (max <= 0) return 1;
  var mag = Math.pow(10, Math.floor(Math.log10(max)));
  var steps = [1, 2, 4, 6, 8, 10];
  for (var i = 0; i < steps.length; i++) if (steps[i] * mag >= max) return steps[i] * mag;
  return 10 * mag;
}
function pdfKpiDelta(doc, x, base, now, before, cfg, width) {
  var w = cfg.words;
  if (now === before) { pdfDraw(doc, x, base - 6, pdfMax(pdfWrap([{ t: w.same, f: "R" }], 7, width), 2), 7, 8.5, PDF_C.soft); return; }
  var up = now > before;
  var col = up ? PDF_C.red : PDF_C.green;
  var d = Math.abs(now - before);
  var txt = before >= 10 ? fill(w.pdfDeltaPct, { n: fmt(d, cfg), pct: Math.floor((d / before) * 100) }) : fill(w.pdfDelta, { n: fmt(d, cfg) });
  doc.triangle(x, base, up, col);
  pdfDraw(doc, x + 9, base - 6, pdfMax(pdfWrap([{ t: txt, f: "R" }], 7, width - 9), 2), 7, 8.5, col);
}
function pdfChart(doc, x, y, w, h, title, values, colour, sel, cfg) {
  var words = cfg.words;
  doc.rect(x, y, w, h, "#ffffff", PDF_C.line, 6);
  var total = values.reduce(function (a, b) { return a + b; }, 0);
  var max = Math.max.apply(null, values.concat([0]));
  var peak = values.indexOf(max);
  doc.text(x + 10, y + 16, pdfCodes(clip(title, 48)), "B", 9, PDF_C.ink);
  var sub = max > 0 ? fill(words.pdfChartLine, { total: fmt(total, cfg), peak: fmt(max, cfg), hour: pdfHourOf(sel, peak) + ":00" }) : fill(words.pdfChartNone, { total: fmt(total, cfg) });
  pdfDraw(doc, x + 10, y + 21, pdfMax(pdfWrap([{ t: sub, f: "R" }], 7, w - 20), 1), 7, 8.5, PDF_C.soft);
  var px = x + 30, py = y + 40, pw = w - 40, ph = h - 40 - 20;
  var top = pdfNice(max);
  [0, 0.5, 1].forEach(function (f) {
    if (f === 0.5 && top < 2) return;
    var gy = py + ph - f * ph;
    doc.line(px, gy, px + pw, gy, PDF_C.line, 0.5);
    doc.textAt(px - 4, gy + 2.3, pdfCodes(fmt(top * f, cfg)), "R", 6.5, PDF_C.faint, "right");
  });
  var n = values.length, slot = pw / n, bw = slot * 0.58;
  values.forEach(function (v, i) {
    if (v <= 0) return;
    var bh = Math.max(1.5, (v / top) * ph);
    doc.rect(px + i * slot + (slot - bw) / 2, py + ph - bh, bw, bh, i === peak ? PDF_C.red : colour, null, Math.min(1.8, bw / 2));
  });
  if (max > 0) doc.textAt(px + peak * slot + slot / 2, py + ph - (max / top) * ph - 3, pdfCodes(fmt(max, cfg)), "B", 6.5, PDF_C.red, "center");
  for (var i = 0; i < n; i += 3) doc.textAt(px + i * slot + slot / 2, py + ph + 10, pdfCodes(pdfHourOf(sel, i) + "h"), "R", 6.5, PDF_C.faint, "center");
}
// One group: what it is, who acts, what is wrong, and the fixes with how to check them.
function pdfGroup(doc, p, a, cfg, measure) {
  var w = cfg.words, X = PDF_M, W = PDF_W - 2 * PDF_M, pad = 12;
  var team = teamOf(p, a, cfg);
  var boxW = 150, inner = W - 2 * pad, titleX = X + pad + 26, titleW = W - pad - 26 - boxW - pad - 10;
  var title = pdfMax(pdfWrap(pdfRuns(w.on, { name: p.name, where: p.where }, { name: "B" }, "R"), 11, titleW), 3);
  var idRuns = [{ t: fill(w.pdfIdLine, { id: p.display_id, users: pdfCount(p.users, w.pdfUsers1, w.pdfUsersN, cfg), entities: pdfCount(p.entities, w.pdfEntities1, w.pdfEntitiesN, cfg), times: pdfCount(p.occurrences, w.pdfTimes1, w.pdfTimesN, cfg) }), f: "M", c: PDF_C.faint }];
  if (p.open > 0) idRuns.push({ t: " · " + w.pdfStillOpen, f: "MB", c: PDF_C.red });
  var idLines = pdfMax(pdfWrap(idRuns, 7, titleW), 2);
  var who = pdfMax(pdfWrap([{ t: team.name, f: "B" }], 9, boxW - 16), 3);
  var owns = a && a.team && a.team.component ? pdfMax(pdfWrap([{ t: fill(w.pdfOwns, { component: clip(a.team.component, 140) }), f: "R" }], 7, boxW - 16), 3) : [];
  var from = team.from ? pdfMax(pdfWrap([{ t: team.from, f: "R" }], 7, boxW - 16), 1) : [];
  var boxH = 10 + 9 + who.length * 11 + owns.length * 8.5 + from.length * 8.5 + 6;
  var headH = Math.max(title.length * 14 + 4 + idLines.length * 9, boxH);
  var wrongText = a ? clip(a.root_cause || a.summary || "", 420) : "";
  var wrong = a && wrongText ? pdfMax(pdfWrap([{ t: w.pdfWrong + " ", f: "B" }, { t: wrongText, f: "R" }], 8.5, inner), 5)
    : pdfMax(pdfWrap([{ t: fill(w.notFinished, { id: p.display_id }), f: "R", c: PDF_C.soft }], 8.5, inner), 3);
  var fixes = a && Array.isArray(a.fixes) ? a.fixes.slice(0, 4) : [];
  var steps = fixes.map(function (f) {
    var act = pdfMax(pdfWrap([{ t: clip(f.action, 300), f: "B" }], 8, inner - 68), 3);
    var chk = f.check ? pdfMax(pdfWrap([{ t: w.check + " ", f: "B", c: PDF_C.green }, { t: clip(f.check, 200), f: "R", c: PDF_C.soft }], 7, inner - 68), 2) : [];
    return { kind: String(f.kind || "").toLowerCase(), act: act, chk: chk, h: Math.max(15, act.length * 10.5 + chk.length * 9) + 6 };
  });
  var stepsH = steps.reduce(function (s, x) { return s + x.h; }, 0);
  // 3.9.13: the hypotheses the SRE Agent tested, in the same box: the verdict chip, the hypothesis and its evidence on one row each.
  var hs = a && Array.isArray(a.hypotheses) ? a.hypotheses.slice(0, 6) : [];
  var hypChipW = 62, hypW = 128, evX = X + pad + hypChipW + 6 + hypW + 8, evW = X + W - pad - evX;
  var hrows = hs.map(function (x) {
    var hyp = pdfMax(pdfWrap([{ t: clip(x.hypothesis, 110), f: "B" }], 7, hypW), 2);
    var ev = pdfMax(pdfWrap([{ t: clip(x.evidence, 220), f: "R" }], 7, evW), 2);
    return { key: verdictKey(x.verdict), verdict: verdictOf(x.verdict, cfg), hyp: hyp, ev: ev, h: Math.max(hyp.length, ev.length, 1) * 8.8 + 5 };
  });
  var confirmed = hs.filter(function (x) { return verdictKey(x.verdict) === "confirmed"; }).length;
  var whyLine = hs.length ? pdfMax(pdfWrap([{ t: w.pdfWhyHeading + " · ", f: "B" }, { t: fill(w.pdfConfidence, { c: a.confidence ? confidenceOf(a.confidence, cfg) : "—", k: confirmed, n: hs.length }), f: "R" }], 7.5, inner), 2) : [];
  // The hypotheses are a second box right under the group's (the same width, a hair of air between), so a group that does not fit
  // with its hypotheses can still end a page with its fixes and open the next with the hypotheses.
  var whyH = hs.length ? 8 + whyLine.length * 9.5 + 4 + hrows.reduce(function (s, r) { return s + r.h; }, 0) + 6 : 0;
  var h = pad + headH + 8 + wrong.length * 11.5 + (steps.length ? 8 + stepsH : 0) + pad - 2;
  if (measure) return h;
  doc.ensure(h + 10);
  var y = doc.y;
  doc.rect(X, y, W, h, "#ffffff", PDF_C.line, 7);
  doc.text(X + pad, y + pad + 17, pdfCodes(String(p.rank)), "B", 20, PDF_C.accent);
  pdfDraw(doc, titleX, y + pad + 2, title, 11, 14, PDF_C.ink);
  pdfDraw(doc, titleX, y + pad + 4 + title.length * 14, idLines, 7, 9, PDF_C.faint);
  var bx = X + W - pad - boxW, by = y + pad;
  doc.rect(bx, by, boxW, boxH, PDF_C.accentBg, null, 4);
  doc.rect(bx, by, 2.5, boxH, PDF_C.accent, null, 0);
  doc.text(bx + 9, by + 13, pdfCodes(w.pdfTeamBox), "R", 7, PDF_C.faint);
  var ty = by + 17;
  ty += pdfDraw(doc, bx + 9, ty, who, 9, 11, PDF_C.accent);
  ty += pdfDraw(doc, bx + 9, ty, owns, 7, 8.5, PDF_C.soft);
  pdfDraw(doc, bx + 9, ty, from, 7, 8.5, PDF_C.faint);
  var cy = y + pad + headH + 8;
  cy += pdfDraw(doc, X + pad, cy, wrong, 8.5, 11.5, PDF_C.ink);
  if (steps.length) cy += 8;
  steps.forEach(function (s) {
    var colour = s.kind === "immediate" ? PDF_C.fix : s.kind === "permanent" ? PDF_C.prevent : PDF_C.other;
    pdfChip(doc, X + pad, cy, 58, kindOf(s.kind, cfg), colour, "#ffffff");
    var sy = cy + 1;
    sy += pdfDraw(doc, X + pad + 68, sy, s.act, 8, 10.5, PDF_C.ink);
    pdfDraw(doc, X + pad + 68, sy, s.chk, 7, 9, PDF_C.soft);
    cy += s.h;
  });
  doc.y = y + h + (hs.length ? 3 : 10);
  if (hs.length) {
    doc.ensure(Math.min(whyH, PDF_BOTTOM - PDF_TOP - 20) + 4);
    var wy = doc.y;
    doc.rect(X, wy, W, whyH, "#fbfbfd", PDF_C.line, 7);
    cy = wy + 8;
    cy += pdfDraw(doc, X + pad, cy, whyLine, 7.5, 9.5, PDF_C.soft) + 4;
    hrows.forEach(function (r) {
      var bg = r.key === "confirmed" ? PDF_C.okBg : r.key === "ruledOut" ? PDF_C.outBg : PDF_C.incBg;
      var ink = r.key === "confirmed" ? PDF_C.okInk : r.key === "ruledOut" ? PDF_C.outInk : PDF_C.incInk;
      pdfChip(doc, X + pad, cy, hypChipW, r.verdict, bg, ink);
      pdfDraw(doc, X + pad + hypChipW + 6, cy + 1, r.hyp, 7, 8.8, PDF_C.ink);
      pdfDraw(doc, evX, cy + 1, r.ev, 7, 8.8, PDF_C.soft);
      cy += r.h;
    });
    doc.y = wy + whyH + 10;
  }
}
// A heading stays with the block that follows it.
function pdfHeading(doc, text, next) {
  doc.ensure(26 + Math.min(next || 14, PDF_BOTTOM - PDF_TOP - 26) + 10);
  doc.text(PDF_M, doc.y + 14, pdfCodes(text), "B", 13, PDF_C.ink);
  doc.y += 26;
}
// The whole report as PDF bytes. Pure: the same selection and answers give the same bytes.
function impactPdf(sel, analyses, cfg) {
  var w = cfg.words, t = sel.totals, pv = sel.previous || {}, X = PDF_M, W = PDF_W - 2 * PDF_M;
  var doc = pdfDoc();
  // The band: the title and the window on the left; on the right the Dynatrace logo (3.9.8) over the chip, or the chip alone.
  doc.rect(X, doc.y, W, 58, PDF_C.band, null, 8);
  var chipCodes = pdfCodes(w.pdfChip), chipW = pdfWidth(chipCodes, "B", 7.5) + 18;
  var logoH = 15, logoW = PDF_LOGO.shapes.length ? (PDF_LOGO.width * logoH) / PDF_LOGO.height : 0;
  if (logoW) doc.logo(X + W - 16 - logoW, doc.y + 11, logoH);
  var chipY = logoW ? doc.y + 11 + logoH + 7 : doc.y + 21;
  doc.rect(X + W - 16 - chipW, chipY, chipW, 16, PDF_C.chip, null, 8);
  doc.textAt(X + W - 16 - chipW / 2, chipY + 10.6, chipCodes, "B", 7.5, "#ffffff", "center");
  var right = Math.max(chipW, logoW);
  pdfDraw(doc, X + 16, doc.y + 11, pdfMax(pdfWrap([{ t: w.pdfTitle, f: "B" }], 19, W - 48 - right), 1), 19, 22, "#ffffff");
  var sub = fill(w.window, { from: when(sel.from), to: when(sel.to) }).replace(/\s*→\s*/g, " – ") + (cfg.customer ? " · " + cfg.customer : "");
  pdfDraw(doc, X + 16, doc.y + 37, pdfMax(pdfWrap([{ t: sub, f: "R" }], 8.5, W - 48 - right), 1), 8.5, 10, PDF_C.bandSub);
  doc.y += 58 + 14;
  // Who acts.
  var teams = [];
  sel.top.forEach(function (p, i) { var tm = teamOf(p, analyses[i], cfg); if (tm.from && teams.indexOf(tm.name) < 0) teams.push(tm.name); });
  var lead = pdfRuns(sel.top.length === 1 ? w.pdfLeadOne : w.pdfLeadMany, { n: fmt(sel.top.length, cfg) }, { n: "B" }, "R");
  if (teams.length) {
    lead.push({ t: " " + w.pdfLeadTeams + " ", f: "R" });
    teams.forEach(function (name, i) { lead.push({ t: clip(name, 80), f: "B" }); lead.push({ t: i < teams.length - 1 ? " · " : ".", f: "R" }); });
  }
  doc.y += pdfDraw(doc, X, doc.y, pdfMax(pdfWrap(lead, 10.5, W), 5), 10.5, 15, PDF_C.ink) + 10;
  // The figures, against the 24 hours before.
  var cards = [
    { label: w.kpiProblems, value: t.problems, before: pv.problems },
    { label: w.kpiImpacts, value: t.impacts, before: pv.impacts },
    { label: w.kpiEntities, value: t.entities, before: pv.entities },
    { label: w.kpiOpen, value: t.open, sub: fill(w.pdfOpenOf, { open: fmt(t.open, cfg), total: fmt(t.problems, cfg), n: fmt(t.groups, cfg) }), share: t.problems > 0 ? (t.open / t.problems) * 100 : null },
  ];
  var gap = 8, cw = (W - gap * 3) / 4, kh = 70;
  cards.forEach(function (c, i) {
    var x = X + i * (cw + gap);
    doc.rect(x, doc.y, cw, kh, "#ffffff", PDF_C.line, 6);
    pdfDraw(doc, x + 10, doc.y + 9, pdfMax(pdfWrap([{ t: c.label, f: "R" }], 8, cw - 20), 1), 8, 10, PDF_C.soft);
    doc.text(x + 10, doc.y + 40, pdfCodes(fmt(c.value, cfg)), "B", 20, PDF_C.ink);
    if (c.share !== undefined && c.share !== null) pdfMeter(doc, x + 10, doc.y + 45, cw - 20, 3, c.share, PDF_C.gold);
    if (c.sub !== undefined) pdfDraw(doc, x + 10, doc.y + (c.share !== undefined && c.share !== null ? 52 : 48), pdfMax(pdfWrap([{ t: c.sub, f: "R" }], 7, cw - 20), 2), 7, 8.5, PDF_C.soft);
    else if (typeof c.before === "number") pdfKpiDelta(doc, x + 10, doc.y + 54, c.value, c.before, cfg, cw - 20);
  });
  doc.y += kh + 12;
  // The hours.
  if (Array.isArray(sel.hourly) && sel.hourly.length) {
    var chw = (W - gap) / 2, chh = 134;
    doc.ensure(chh + 30);
    pdfChart(doc, X, doc.y, chw, chh, w.pdfChartProblems, sel.hourly.map(function (r) { return Number(r.problems || 0); }), PDF_C.blue, sel, cfg);
    pdfChart(doc, X + chw + gap, doc.y, chw, chh, w.chartImpactsPerHour, sel.hourly.map(function (r) { return Number(r.impacts || 0); }), PDF_C.orange, sel, cfg);
    doc.y += chh + 6;
    doc.y += pdfDraw(doc, X, doc.y, pdfMax(pdfWrap([{ t: w.pdfHours, f: "R" }], 7, W), 2), 7, 9, PDF_C.faint) + 12;
  }
  // 3.9.13: the groups at a glance - rank, problem, user impacts with a bar, times, state and the team - before the detail.
  if (sel.top.length) {
    var rowH = 19, tableH = 20 + sel.top.length * rowH;
    pdfHeading(doc, w.pdfIndexHeading, tableH + 10);
    var cRank = X + 8, cProb = X + 22, cImp = X + W * 0.46, cImpN = X + W * 0.62, cTimes = X + W * 0.68, cState = X + W * 0.705, cTeam = X + W * 0.80;
    doc.rect(X, doc.y, W, 20, PDF_C.band, null, 4);
    doc.text(cRank, doc.y + 13, pdfCodes("#"), "B", 7.5, "#ffffff");
    doc.text(cProb, doc.y + 13, pdfCodes(w.pdfColProblem), "B", 7.5, "#ffffff");
    doc.text(cImp, doc.y + 13, pdfCodes(w.pdfColImpacts), "B", 7.5, "#ffffff");
    doc.textAt(cTimes - 4, doc.y + 13, pdfCodes(w.pdfColTimes), "B", 7.5, "#ffffff", "right");
    doc.text(cState, doc.y + 13, pdfCodes(w.pdfColState), "B", 7.5, "#ffffff");
    doc.text(cTeam, doc.y + 13, pdfCodes(w.pdfColTeam), "B", 7.5, "#ffffff");
    doc.y += 20;
    var mostImp = Math.max.apply(null, sel.top.map(function (p) { return Number(p.users || 0); }).concat([1]));
    sel.top.forEach(function (p, i) {
      if (i % 2 === 1) doc.rect(X, doc.y, W, rowH, "#f6f7fa", null, 0);
      var tm = teamOf(p, analyses[i], cfg);
      doc.text(cRank, doc.y + 12.5, pdfCodes(String(p.rank)), "B", 8, PDF_C.accent);
      var nameCodes = pdfCodes(clip(p.name, 34));
      doc.text(cProb, doc.y + 12.5, nameCodes, "B", 7.5, PDF_C.ink);
      var nameW = pdfWidth(nameCodes, "B", 7.5), whereCodes = pdfCodes(" · " + clip(p.where, 60));
      while (whereCodes.length > 4 && nameW + pdfWidth(whereCodes, "R", 7) > cImp - cProb - 6) whereCodes = whereCodes.slice(0, -1);
      doc.text(cProb + nameW, doc.y + 12.5, whereCodes, "R", 7, PDF_C.soft);
      pdfMeter(doc, cImp, doc.y + 7.5, cImpN - cImp - 10, 4, (Number(p.users || 0) / mostImp) * 100, PDF_C.orange);
      doc.textAt(cImpN + 10, doc.y + 12.5, pdfCodes(fmt(p.users, cfg)), "R", 7.5, PDF_C.ink, "right");
      doc.textAt(cTimes - 4, doc.y + 12.5, pdfCodes(fmt(p.occurrences, cfg)), "R", 7.5, PDF_C.ink, "right");
      pdfChip(doc, cState, doc.y + 3, 46, p.open > 0 ? w.pdfStillOpen : w.pdfClosed, p.open > 0 ? PDF_C.incBg : PDF_C.outBg, p.open > 0 ? PDF_C.incInk : PDF_C.outInk);
      doc.text(cTeam, doc.y + 12.5, pdfCodes(clip(tm.name, 30)), "R", 7, PDF_C.soft);
      doc.y += rowH;
    });
    doc.y += 12;
  }
  // What to fix, and who.
  pdfHeading(doc, w.pdfFixHeading, sel.top.length ? pdfGroup(doc, sel.top[0], analyses[0], cfg, true) : 0);
  sel.top.forEach(function (p, i) { pdfGroup(doc, p, analyses[i], cfg); });
  // How it was read.
  var method = pdfMax(pdfWrap([{ t: w.method, f: "R" }], 7, W), 8);
  doc.ensure(method.length * 9 + 8);
  doc.y += 4 + pdfDraw(doc, X, doc.y + 4, method, 7, 9, PDF_C.faint);
  // Every page's foot.
  var total = doc.pages.length;
  var foot = pdfCodes(clip(w.pdfTitle + (cfg.customer ? " · " + cfg.customer : ""), 90));
  doc.pages.forEach(function (ops, i) {
    doc.ops = ops;
    doc.line(X, PDF_H - 30, X + W, PDF_H - 30, PDF_C.line, 0.5);
    doc.text(X, PDF_H - 19, foot, "R", 7, PDF_C.faint);
    doc.textAt(X + W, PDF_H - 19, pdfCodes(fill(w.pdfPage, { n: i + 1, total: total })), "R", 7, PDF_C.faint, "right");
  });
  return { bytes: pdfBytes(doc, w.pdfTitle + (cfg.customer ? " · " + cfg.customer : "")), pages: total };
}`;
