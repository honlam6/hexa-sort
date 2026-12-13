// Pure board merge, clear & end-condition evaluation engine (zero DOM dependencies)

import { HEX_DIRS, CLEAR_THRESHOLD } from './constants.js';
import { keyOf } from './hexMath.js';

export function getTopColor(stack) {
  return stack.length ? stack[stack.length - 1] : -1;
}

export function getTopRunCount(stack) {
  if (!stack.length) return 0;
  const top = stack[stack.length - 1];
  let count = 0;
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i] === top) count++;
    else break;
  }
  return count;
}

export function countDistinctColors(stack) {
  return new Set(stack).size;
}

export function getUnlockedNeighbors(cells, cell) {
  const list = [];
  for (const d of HEX_DIRS) {
    const nb = cells.get(keyOf(cell.q + d.q, cell.r + d.r));
    if (nb && nb.unlockGoal === 0) list.push(nb);
  }
  return list;
}

export function findBestMergePair(cells, priorityKeys = new Set()) {
  const candidates = [];
  const seen = new Set();

  for (const cell of cells.values()) {
    if (cell.unlockGoal > 0 || cell.stack.length === 0) continue;
    const topC = getTopColor(cell.stack);
    for (const nb of getUnlockedNeighbors(cells, cell)) {
      if (nb.stack.length === 0) continue;
      if (getTopColor(nb.stack) !== topC) continue;
      const pairId = cell.key < nb.key ? cell.key + '|' + nb.key : nb.key + '|' + cell.key;
      if (seen.has(pairId)) continue;
      seen.add(pairId);

      const aPriority = priorityKeys.has(cell.key) ? 1 : 0;
      const bPriority = priorityKeys.has(nb.key) ? 1 : 0;
      const aRun = getTopRunCount(cell.stack);
      const bRun = getTopRunCount(nb.stack);
      const aColors = countDistinctColors(cell.stack);
      const bColors = countDistinctColors(nb.stack);

      let receiver = cell;
      let donor = nb;

      // 优先让刚落下 / 刚参与合并的格子当接收方，确保三连同色连锁收拢
      if (bPriority > aPriority) {
        receiver = nb;
        donor = cell;
      } else if (aPriority === bPriority) {
        if (bColors < aColors) {
          receiver = nb;
          donor = cell;
        } else if (bColors === aColors && bRun > aRun) {
          receiver = nb;
          donor = cell;
        }
      }

      const score = (aPriority + bPriority) * 100 + (aRun + bRun);
      candidates.push({ donor, receiver, colorIdx: topC, score });
    }
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

export function findClearableCells(cells) {
  const res = [];
  for (const cell of cells.values()) {
    if (cell.unlockGoal === 0 && getTopRunCount(cell.stack) >= CLEAR_THRESHOLD) {
      res.push(cell);
    }
  }
  return res;
}

export function countUnlockedEmpty(cells) {
  let count = 0;
  for (const cell of cells.values()) {
    if (cell.unlockGoal === 0 && cell.stack.length === 0) count++;
  }
  return count;
}

/**
 * 统一局面评估函数（彻底根治满盘不提示 / 无法救场的根因）
 * 返回值:
 * - { status: 'WON' }
 * - { status: 'NEEDS_RESOLVE' } (盘面仍有未完成的合法合并或可消除)
 * - { status: 'NEEDS_TRAY_REFILL' } (有空格但托盘全空)
 * - { status: 'PLAYABLE' }
 * - { status: 'RESCUE_AVAILABLE', options: { hammer, swap, undo } }
 * - { status: 'LOST' }
 */
export function evaluateBoardOutcome({
  cells,
  tray,
  score,
  goal,
  boosters,
  infBoosters = false,
  canUndo = false,
  undoLeft = 0
}) {
  if (score >= goal) {
    return { status: 'WON' };
  }

  // 如果盘面还有未结算的合并或满 10 消除，先结算再判终局
  if (findBestMergePair(cells) || findClearableCells(cells).length > 0) {
    return { status: 'NEEDS_RESOLVE' };
  }

  const emptyCount = countUnlockedEmpty(cells);
  const hasTrayItem = Array.isArray(tray) && tray.some(s => s !== null && s.stack && s.stack.length > 0);

  if (emptyCount > 0) {
    if (!hasTrayItem) return { status: 'NEEDS_TRAY_REFILL' };
    return { status: 'PLAYABLE' };
  }

  // 所有已解锁格子均已占满（emptyCount === 0），检查是否还有救场手段
  const hasHammer = infBoosters || (boosters && boosters.hammer > 0);
  const hasSwap = infBoosters || (boosters && boosters.swap > 0);
  const hasUndo = Boolean(canUndo && (infBoosters || undoLeft > 0));

  if (hasHammer || hasSwap || hasUndo) {
    return {
      status: 'RESCUE_AVAILABLE',
      options: {
        hammer: hasHammer,
        swap: hasSwap,
        undo: hasUndo
      }
    };
  }

  return { status: 'LOST' };
}
