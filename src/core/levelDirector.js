// Level Director: 16 shapes, ergonomic board caps, wave difficulty & smart tray generation

import { makeHexRadius, hexDist, dedupe, dilateHex, mulberry32, dateKeyToSeed } from './hexMath.js';
import { getTopColor } from './mergeEngine.js';

export const BOARD_SHAPES = [
  {
    name: '经典蜂巢',
    build: () => makeHexRadius(2)
  },
  {
    name: '花瓣矩阵',
    build: () => dedupe(makeHexRadius(2).concat([
      { q: 0, r: -3 }, { q: 0, r: 3 }, { q: 3, r: -2 }, { q: -3, r: 2 }
    ]))
  },
  {
    name: '双子星桥',
    build: () => dedupe(makeHexRadius(2)
      .filter(c => !(Math.abs(c.q) === 2 && c.r === 0))
      .concat([{ q: 0, r: -3 }, { q: 0, r: 3 }]))
  },
  {
    name: '星环竞技场',
    build: () => makeHexRadius(3).filter(c => {
      const d = hexDist(c.q, c.r);
      if (d === 0) return false;
      if (d === 3) return (c.q === 0 || c.r === 0 || c.q + c.r === 0);
      return true;
    })
  },
  {
    name: '钻石秘境',
    build: () => {
      const res = [];
      for (let q = -2; q <= 2; q++) {
        for (let r = -2; r <= 2; r++) {
          if (Math.abs(q + r) <= 3 && !(Math.abs(q) === 2 && Math.abs(r) === 2)) {
            res.push({ q, r });
          }
        }
      }
      return res;
    }
  },
  {
    name: '蝴蝶之翼',
    build: () => makeHexRadius(3).filter(c => {
      if (c.q === 0 && Math.abs(c.r) >= 2) return false;
      return Math.abs(c.q) <= 2 || (Math.abs(c.q) === 3 && (c.r === -1 || c.r === -2 || c.r === 1 || c.r === 2));
    })
  },
  {
    name: '十字堡垒',
    build: () => makeHexRadius(3).filter(c => {
      return Math.abs(c.q) <= 1 || Math.abs(c.r) <= 1 || Math.abs(c.q + c.r) <= 1;
    }).filter(c => hexDist(c.q, c.r) <= 3)
  },
  {
    name: '沙漏峡谷',
    build: () => makeHexRadius(3).filter(c => {
      if (Math.abs(c.q) === 2 && c.r === -1) return false;
      if (Math.abs(c.q) === 2 && c.r === 1 && c.q === -2) return false;
      if (Math.abs(c.q) === 3) return false;
      if (c.q === 2 && c.r === 0) return false;
      if (c.q === -2 && c.r === 0) return false;
      return true;
    })
  },
  {
    name: '双环回廊',
    build: () => makeHexRadius(3).filter(c => {
      const d = hexDist(c.q, c.r);
      return d !== 1 || c.q === 0;
    })
  },
  {
    name: '雪花晶格',
    build: () => makeHexRadius(3).filter(c => {
      const d = hexDist(c.q, c.r);
      if (d <= 1) return true;
      if (d === 2) return (c.q === 0 || c.r === 0 || c.q + c.r === 0) || Math.abs(c.q - c.r) <= 2;
      return (c.q === 0 || c.r === 0 || c.q + c.r === 0);
    })
  },
  {
    name: '三叶幸运草',
    build: () => makeHexRadius(3).filter(c => {
      const d = hexDist(c.q, c.r);
      if (d <= 1) return true;
      const lobe1 = hexDist(c.q, c.r + 2) <= 1;
      const lobe2 = hexDist(c.q - 2, c.r) <= 1;
      const lobe3 = hexDist(c.q + 2, c.r - 2) <= 1;
      return lobe1 || lobe2 || lobe3;
    })
  },
  {
    name: '王冠阵列',
    build: () => makeHexRadius(3).filter(c => {
      if (c.r + c.q * 0.5 < -2.2) return Math.abs(c.q) !== 1;
      return hexDist(c.q, c.r) <= 2 || (Math.abs(c.q) <= 2 && c.r >= 1 && hexDist(c.q, c.r) <= 3);
    })
  },
  {
    name: '宽阔蜂巢',
    build: () => makeHexRadius(3).filter(c => {
      const d = hexDist(c.q, c.r);
      return d <= 2 || (Math.abs(c.q) <= 1 && Math.abs(c.r) <= 3);
    })
  },
  {
    name: '对称长廊',
    build: () => makeHexRadius(3).filter(c => Math.abs(c.q) <= 2)
  },
  {
    name: '翡翠圣殿',
    build: () => makeHexRadius(3).filter(c => {
      const d = hexDist(c.q, c.r);
      if (d === 3 && Math.abs(c.q) === 3) return false;
      if ((c.q === 1 && c.r === -1) || (c.q === -1 && c.r === 1)) return false;
      return true;
    })
  },
  {
    name: '终极巨巢',
    build: () => makeHexRadius(3)
  }
];

// 波浪式难度曲线：保障移动端触控半径（棋盘格数封顶约 43 格，不再无限扩张到 90 格）
export function getLevelConfig(level) {
  const rng = mulberry32(level * 7919 + 1337);
  const shapeIdx = level === 1 ? 0 : (level - 1) % BOARD_SHAPES.length;
  const shape = BOARD_SHAPES[shapeIdx];
  const baseCoords = shape.build();

  // 仅对紧凑小棋盘（<= 21 格且外半径 <= 2）在二周目以后温和外扩 1 圈，确保移动端 hexR >= 22-24px
  const cycle = Math.floor((level - 1) / BOARD_SHAPES.length);
  const maxR = baseCoords.reduce((m, c) => Math.max(m, hexDist(c.q, c.r)), 0);
  const canGrow = baseCoords.length <= 21 && maxR <= 2 && cycle >= 1;
  const coords = canGrow ? dilateHex(baseCoords, 1) : baseCoords;
  const cellCount = coords.length;

  // 10 关一循环波浪节奏：第 5 关小挑战、第 10 关 Boss 关，其他关松紧交替
  const wavePos = ((level - 1) % 10) + 1;
  const isBoss = level >= 10 && wavePos === 10;
  const isChallenge = level >= 5 && wavePos === 5;
  const waveMult = isBoss ? 1.15 : isChallenge ? 1.08 : (wavePos <= 2 && level > 10 ? 0.92 : 1.0);

  // 颜色节奏：前 3 关上手，33 关起引入第 8 色
  const colorCount = level === 1 ? 4
    : level <= 3 ? 5
    : level <= 8 ? 6
    : level <= 32 ? 7
    : 8;

  // 目标消除数：与棋盘容量及波浪节奏挂钩，封顶 210
  const baseGoal = 40 + Math.min(level * 9, 130) + Math.round(cellCount * 0.9);
  const goal = Math.max(45, Math.min(210, Math.round((baseGoal * waveMult) / 5) * 5));

  // 锁定格数量：确保至少保留 55% 以上解锁格，防止开局过挤
  const rawLocks = level < 3 ? 0 : Math.min(9, 2 + Math.floor(cellCount / 10) + (isBoss ? 2 : isChallenge ? 1 : 0));
  const lockCount = Math.min(rawLocks, Math.floor(cellCount * 0.32));

  // 开局筹码数：严格保证至少留出 5 个以上空格
  const openAfterLocks = cellCount - lockCount;
  const maxStarter = Math.max(2, openAfterLocks - Math.max(5, Math.floor(openAfterLocks * 0.45)));
  const starterRatio = Math.min(0.42, 0.28 + cycle * 0.03 + (isBoss ? 0.05 : 0));
  const starterCount = level === 1
    ? 3
    : Math.min(maxStarter, Math.max(3, Math.floor(openAfterLocks * starterRatio)));

  const tag = isBoss ? ' · 挑战关' : isChallenge ? ' · 进阶' : '';
  const shapeName = canGrow ? `${shape.name}+${tag}` : `${shape.name}${tag}`;

  return {
    level,
    mode: 'normal',
    shapeName,
    coords,
    colorCount,
    goal,
    starterCount,
    lockCount,
    isBoss,
    rng
  };
}

// 每日挑战：按当天日期种子生成全服统一棋盘
export function getDailyConfig(dateStr) {
  const seed = dateKeyToSeed('hexa-daily-' + dateStr);
  const rng = mulberry32(seed);
  const shapeIdx = Math.floor(rng() * BOARD_SHAPES.length);
  const shape = BOARD_SHAPES[shapeIdx];
  const coords = shape.build();
  const cellCount = coords.length;

  const colorCount = 7;
  const goal = Math.min(180, Math.max(95, Math.round((70 + cellCount * 2.1) / 5) * 5));
  const lockCount = Math.min(6, Math.max(2, Math.floor(cellCount / 9)));
  const openAfterLocks = cellCount - lockCount;
  const starterCount = Math.min(Math.max(4, Math.floor(openAfterLocks * 0.36)), openAfterLocks - 5);

  return {
    level: 0,
    mode: 'daily',
    dateStr,
    shapeName: `每日挑战 · ${shape.name}`,
    coords,
    colorCount,
    goal,
    starterCount,
    lockCount,
    isBoss: true,
    rng
  };
}

// 智能托盘生成：随关卡调节混色复杂度，并在空格紧缺时给予适度防死局匹配权重
export function generateTrayStack({ colorCount, level, preferColors, luckyMode, emptyCount, rng = Math.random }) {
  if (luckyMode && preferColors.length > 0 && rng() < 0.95) {
    const c = preferColors[Math.floor(rng() * preferColors.length)];
    const count = 3 + Math.floor(rng() * 3);
    return Array(count).fill(c);
  }

  // 随关卡动态演变的 1/2/3 层概率：前几关单色多，后期混色增多
  const lvlFactor = Math.min(1, Math.max(0, (level - 1) / 30));
  const pSingle = 0.48 - lvlFactor * 0.18; // 0.48 -> 0.30
  const pDouble = 0.42 + lvlFactor * 0.08; // 0.42 -> 0.50
  const roll = rng();
  const bands = roll < pSingle ? 1 : roll < pSingle + pDouble ? 2 : 3;

  // 残局防纯运气死局：剩余空格 <= 2 时大幅提高顶色匹配概率
  const matchProb = emptyCount <= 2 ? 0.85 : emptyCount <= 4 ? 0.68 : 0.35;

  const stack = [];
  const used = new Set();

  for (let b = 0; b < bands; b++) {
    let c;
    if (b === bands - 1 && preferColors.length > 0 && rng() < matchProb) {
      const pool = preferColors.filter(col => !used.has(col));
      c = pool.length ? pool[Math.floor(rng() * pool.length)] : Math.floor(rng() * colorCount);
    } else {
      let tries = 0;
      do {
        c = Math.floor(rng() * colorCount);
        tries++;
      } while (used.has(c) && tries < 10);
    }
    used.add(c);
    const count = bands === 1
      ? (2 + Math.floor(rng() * 3))
      : (1 + Math.floor(rng() * 3));
    for (let k = 0; k < count; k++) stack.push(c);
  }
  return stack;
}

export function collectBoardTrayContext(cells) {
  let emptyCount = 0;
  const boardTopColors = [];
  for (const cell of cells.values()) {
    if (cell.unlockGoal > 0) continue;
    if (cell.stack.length === 0) emptyCount++;
    else boardTopColors.push(getTopColor(cell.stack));
  }
  return { emptyCount, boardTopColors };
}
