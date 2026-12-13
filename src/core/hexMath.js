// Hexagonal grid math & deterministic seeded PRNG

import { HEX_DIRS, ASPECT_Y } from './constants.js';

export function keyOf(q, r) {
  return q + ',' + r;
}

export function hexDist(q, r) {
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
}

export function axialToPixel(q, r, radius, cx, cy) {
  const x = cx + radius * 1.5 * q;
  const y = cy + radius * Math.sqrt(3) * (r + q * 0.5) * ASPECT_Y;
  return { x, y };
}

export function makeHexRadius(radius) {
  const coords = [];
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) coords.push({ q, r });
  }
  return coords;
}

export function dedupe(list) {
  const seen = new Set();
  return list.filter(c => {
    const k = keyOf(c.q, c.r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function dilateHex(coords, rings) {
  const set = new Set(coords.map(c => keyOf(c.q, c.r)));
  for (let k = 0; k < rings; k++) {
    const frontier = [];
    for (const key of set) {
      const [q, r] = key.split(',').map(Number);
      for (const d of HEX_DIRS) {
        const nk = keyOf(q + d.q, r + d.r);
        if (!set.has(nk)) frontier.push(nk);
      }
    }
    for (const nk of frontier) set.add(nk);
  }
  return Array.from(set, key => {
    const [q, r] = key.split(',').map(Number);
    return { q, r };
  });
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function dateKeyToSeed(dateStr) {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
