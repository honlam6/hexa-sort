// Main Game Controller: Strict FSM, Full-Board Rescue, Undo, Daily Challenge & Configurable Vocabulary Learning

import {
  COLORS,
  HEX_DIRS,
  CLEAR_THRESHOLD,
  PHASES,
  SOUND_META,
  isDebugEnvironment
} from './core/constants.js';
import { keyOf, getTodayKey } from './core/hexMath.js';
import {
  getLevelConfig,
  getDailyConfig,
  generateTrayStack,
  collectBoardTrayContext
} from './core/levelDirector.js';
import {
  getTopColor,
  getTopRunCount,
  findBestMergePair,
  findClearableCells,
  evaluateBoardOutcome
} from './core/mergeEngine.js';
import { UndoManager } from './core/undoManager.js';
import { SoundEngine } from './audio/soundEngine.js';
import { HexRenderer } from './render/renderer.js';
import { GameStore } from './storage/store.js';
import { QuizManager, parseGloss } from './quiz/quizManager.js';
import { bindSettingsModal } from './ui/settingsModal.js';

const DEBUG_ALLOWED = isDebugEnvironment();

const store = new GameStore();
const sound = new SoundEngine();
const undoManager = new UndoManager(5);
const canvas = document.getElementById('game-canvas');
const renderer = new HexRenderer(canvas);

const state = {
  phase: PHASES.IDLE,
  phaseBeforeQuiz: PHASES.IDLE,
  mode: 'normal', // 'normal' | 'daily'
  dailyDate: '',
  level: 1,
  score: 0,
  goal: 45,
  colorCount: 4,
  shapeName: '经典蜂巢',
  undoLeft: 3,
  levelMaxCombo: 0,
  levelStartTime: Date.now(),

  cells: new Map(),
  tray: [null, null, null],

  activeBooster: null, // 'hammer' | 'swap' | null
  swapFirstKey: null,

  drag: null,
  returning: null,

  flyingTiles: [],
  particles: [],
  popups: [],
  unlockBursts: []
};

let needsRender = true;
let lastTime = performance.now();
let lastSnapshotSig = '';
let lastSnapshotAt = 0;

// ---- DOM References ----
const elGoalFill = document.getElementById('goal-fill');
const elGoalText = document.getElementById('goal-text');
const elLevelLabel = document.getElementById('level-label');
const elShapeLabel = document.getElementById('shape-label');
const elCountUndo = document.getElementById('count-undo');
const elCountHammer = document.getElementById('count-hammer');
const elCountSwap = document.getElementById('count-swap');
const elCountRefresh = document.getElementById('count-refresh');
const btnUndo = document.getElementById('booster-undo');
const btnHammer = document.getElementById('booster-hammer');
const btnSwap = document.getElementById('booster-swap');
const btnRefresh = document.getElementById('booster-refresh');
const elModeBanner = document.getElementById('mode-banner');
const elModeText = document.getElementById('mode-text');
const elToast = document.getElementById('toast');
const elSoundBadge = document.getElementById('sound-badge-icon');
const elSoundMenu = document.getElementById('sound-menu');
const btnCheat = document.getElementById('btn-cheat');
const toggleInfBoosters = document.getElementById('toggle-inf-boosters');
const toggleLuckyTray = document.getElementById('toggle-lucky-tray');

const modalRescue = document.getElementById('modal-rescue');
const btnRescueHammer = document.getElementById('btn-rescue-hammer');
const btnRescueSwap = document.getElementById('btn-rescue-swap');
const btnRescueUndo = document.getElementById('btn-rescue-undo');
const btnRescueRestart = document.getElementById('btn-rescue-restart');

const modalResult = document.getElementById('modal-result');
const btnResPrimary = document.getElementById('btn-res-primary');
const btnResSecondary = document.getElementById('btn-res-secondary');
const btnResLevels = document.getElementById('btn-res-levels');

const modalLevels = document.getElementById('modal-levels');
const levelGrid = document.getElementById('level-grid');
const elLevelsSub = document.getElementById('levels-sub');
const btnMoreLevels = document.getElementById('btn-more-levels');
const btnDailyChallenge = document.getElementById('btn-daily-challenge');
const elDailySub = document.getElementById('daily-sub');
const elDailyBadge = document.getElementById('daily-badge');

const modalHelp = document.getElementById('modal-help');
const modalCheat = document.getElementById('modal-cheat');

const modalQuiz = document.getElementById('modal-quiz');
const elQuizBankPill = document.getElementById('quiz-bank-pill');
const elQuizProgressPill = document.getElementById('quiz-progress-pill');
const elQuizWord = document.getElementById('quiz-word');
const elQuizOptions = document.getElementById('quiz-options');
const elQuizTip = document.getElementById('quiz-tip');

// ---- Helpers ----
let toastTimer = null;
function showToast(msg) {
  elToast.textContent = msg;
  elToast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elToast.classList.remove('show'), 2100);
}

function closeSoundMenu() {
  elSoundMenu.classList.remove('open');
}

function isCheatActive() {
  return store.data.cheat.unlocked;
}

function isInfBoosters() {
  return isCheatActive() && store.data.cheat.infiniteBoosters;
}

function isLuckyTray() {
  return isCheatActive() && store.data.cheat.luckyTray;
}

function setPhase(nextPhase) {
  state.phase = nextPhase;
  needsRender = true;
}

function waitMs(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function spawnParticles(x, y, colorHex, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 70 + Math.random() * 190;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      color: colorHex,
      size: 4 + Math.random() * 5,
      life: 0,
      maxLife: 0.48 + Math.random() * 0.28,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 10
    });
  }
}

function addPopup(x, y, text, color = '#ffffff', scale = 1) {
  state.popups.push({ x, y, text, color, scale, life: 0, maxLife: 0.95 });
}

// ---- HUD & Mode Banner ----
function updateHUD() {
  const pct = Math.min(100, (state.score / Math.max(1, state.goal)) * 100);
  elGoalFill.style.width = pct.toFixed(1) + '%';
  elGoalText.textContent = `${state.score} / ${state.goal}`;
  elLevelLabel.textContent = state.mode === 'daily' ? '每日挑战' : `关卡 ${state.level}`;
  elShapeLabel.textContent = state.shapeName;

  const inf = isInfBoosters();
  const b = store.data.progress.boosters;

  elCountUndo.textContent = inf ? '∞' : String(state.undoLeft);
  elCountHammer.textContent = inf ? '∞' : String(b.hammer);
  elCountSwap.textContent = inf ? '∞' : String(b.swap);
  elCountRefresh.textContent = inf ? '∞' : String(b.refresh);

  [elCountUndo, elCountHammer, elCountSwap, elCountRefresh].forEach(el => el.classList.toggle('inf', inf));

  const undoDisabled = (!inf && state.undoLeft <= 0) || !undoManager.canUndo();
  btnUndo.classList.toggle('empty', undoDisabled);
  btnHammer.classList.toggle('empty', !inf && b.hammer <= 0);
  btnSwap.classList.toggle('empty', !inf && b.swap <= 0);
  btnRefresh.classList.toggle('empty', !inf && b.refresh <= 0);

  btnHammer.classList.toggle('active', state.phase === PHASES.BOOSTER_TARGET && state.activeBooster === 'hammer');
  btnSwap.classList.toggle('active', state.phase === PHASES.BOOSTER_TARGET && state.activeBooster === 'swap');

  const meta = SOUND_META[sound.mode] || SOUND_META.mahjong;
  elSoundBadge.textContent = meta.icon;
  document.querySelectorAll('.sound-opt').forEach(opt => {
    const isCur = opt.getAttribute('data-mode') === sound.mode;
    opt.classList.toggle('active', isCur);
    opt.querySelector('.check').style.visibility = isCur ? 'visible' : 'hidden';
  });

  btnCheat.classList.toggle('visible', isCheatActive());
  toggleInfBoosters.classList.toggle('on', store.data.cheat.infiniteBoosters);
  toggleLuckyTray.classList.toggle('on', store.data.cheat.luckyTray);

  needsRender = true;
}

function updateModeBanner() {
  if (state.phase === PHASES.BOOSTER_TARGET && state.activeBooster === 'hammer') {
    elModeText.textContent = '🔨 点击棋盘上任意筹码堆将其砸碎';
    elModeBanner.classList.add('visible');
  } else if (state.phase === PHASES.BOOSTER_TARGET && state.activeBooster === 'swap') {
    elModeText.textContent = state.swapFirstKey
      ? '🖐️ 再点击第二堆完成位置交换'
      : '🖐️ 请先点击要交换的第一堆筹码';
    elModeBanner.classList.add('visible');
  } else {
    elModeBanner.classList.remove('visible');
  }
  updateHUD();
}

// ---- Resume Snapshot Persistence ----
function boardSignature() {
  let sig = `${state.mode}:${state.level}:${state.score}:${state.undoLeft}|`;
  for (const cell of state.cells.values()) {
    sig += `${cell.key}=${cell.stack.join(',')}:${cell.unlockGoal};`;
  }
  sig += '|' + state.tray.map(slot => (slot ? slot.stack.join(',') : '-')).join('|');
  return sig;
}

function isBoardStable() {
  return (
    (state.phase === PHASES.IDLE || state.phase === PHASES.RESCUE_PROMPT) &&
    !state.drag &&
    !state.returning &&
    state.flyingTiles.length === 0
  );
}

function writeResumeSnapshot() {
  if (state.mode !== 'normal') return;
  const cells = [];
  for (const cell of state.cells.values()) {
    if (cell.stack.length || cell.unlockGoal > 0) {
      cells.push([cell.key, cell.stack.slice(0, 40), cell.unlockGoal]);
    }
  }
  const tray = state.tray.map(slot => (slot ? slot.stack.slice(0, 40) : null));
  store.data.resume = {
    mode: 'normal',
    level: state.level,
    score: state.score,
    goal: state.goal,
    undoLeft: state.undoLeft,
    cells,
    tray,
    ts: Date.now()
  };
  store.save();
}

function clearResumeSnapshot() {
  store.data.resume = null;
  lastSnapshotSig = '';
  store.save();
}

function persistIfStable(now) {
  if (!isBoardStable()) return;
  if (now - lastSnapshotAt < 300) return;
  lastSnapshotAt = now;
  const sig = boardSignature();
  if (sig === lastSnapshotSig) return;
  lastSnapshotSig = sig;
  writeResumeSnapshot();
}

function sanitizeStack(stack, colorLimit) {
  if (!Array.isArray(stack)) return [];
  return stack.filter(c => Number.isInteger(c) && c >= 0 && c < colorLimit).slice(0, 40);
}

// ---- Tray & Level Initialization ----
function refillTray(animate = true) {
  const { emptyCount, boardTopColors } = collectBoardTrayContext(state.cells);
  const lucky = isLuckyTray();
  for (let i = 0; i < 3; i++) {
    state.tray[i] = {
      stack: generateTrayStack({
        colorCount: state.colorCount,
        level: state.mode === 'daily' ? 18 : state.level,
        preferColors: boardTopColors,
        luckyMode: lucky,
        emptyCount
      }),
      popScale: animate ? 0.05 : 1
    };
  }
  needsRender = true;
}

function initGameWithConfig(cfg) {
  state.mode = cfg.mode || 'normal';
  state.dailyDate = cfg.dateStr || '';
  if (state.mode === 'normal') {
    state.level = cfg.level;
    store.data.progress.level = cfg.level;
    if (cfg.level > store.data.progress.maxUnlockedLevel) {
      store.data.progress.maxUnlockedLevel = cfg.level;
    }
  }

  state.score = 0;
  state.goal = cfg.goal;
  state.colorCount = cfg.colorCount;
  state.shapeName = cfg.shapeName;
  state.undoLeft = 3;
  state.levelMaxCombo = 0;
  state.levelStartTime = Date.now();

  state.activeBooster = null;
  state.swapFirstKey = null;
  state.drag = null;
  state.returning = null;
  state.flyingTiles = [];
  state.particles = [];
  state.popups = [];
  state.unlockBursts = [];
  state.cells.clear();
  undoManager.clear();

  for (const { q, r } of cfg.coords) {
    state.cells.set(keyOf(q, r), {
      q, r,
      key: keyOf(q, r),
      x: 0, y: 0,
      stack: [],
      unlockGoal: 0,
      bounce: 0
    });
  }

  const allCells = Array.from(state.cells.values());
  if (cfg.lockCount > 0) {
    const sortedByCenter = [...allCells].sort((a, b) => {
      const da = Math.abs(a.q) + Math.abs(a.r) + Math.abs(a.q + a.r);
      const db = Math.abs(b.q) + Math.abs(b.r) + Math.abs(b.q + b.r);
      return da - db;
    });
    const stride = Math.max(1, Math.floor(sortedByCenter.length / (cfg.lockCount * 2)));
    for (let i = 0; i < cfg.lockCount && i * stride < sortedByCenter.length; i++) {
      const cell = sortedByCenter[i * stride];
      const ratio = Math.min(0.75, 0.12 + i * 0.12);
      const threshold = Math.round((cfg.goal * ratio) / 5) * 5;
      cell.unlockGoal = Math.max(10, threshold);
    }
  }

  const openCells = allCells.filter(c => c.unlockGoal === 0);
  for (let i = openCells.length - 1; i > 0; i--) {
    const j = Math.floor(cfg.rng() * (i + 1));
    [openCells[i], openCells[j]] = [openCells[j], openCells[i]];
  }

  let placed = 0;
  for (const cell of openCells) {
    if (placed >= cfg.starterCount) break;
    const neighborTops = new Set();
    for (const d of HEX_DIRS) {
      const nb = state.cells.get(keyOf(cell.q + d.q, cell.r + d.r));
      if (nb && nb.stack.length) neighborTops.add(getTopColor(nb.stack));
    }
    const validTopColors = [];
    for (let c = 0; c < cfg.colorCount; c++) {
      if (!neighborTops.has(c)) validTopColors.push(c);
    }
    if (!validTopColors.length) continue;

    const topColor = validTopColors[Math.floor(cfg.rng() * validTopColors.length)];
    const bottomColor = (topColor + 1 + Math.floor(cfg.rng() * (cfg.colorCount - 1))) % cfg.colorCount;
    const stack = [];
    const botCount = 1 + Math.floor(cfg.rng() * 2);
    const topCount = 2 + Math.floor(cfg.rng() * 2);
    for (let k = 0; k < botCount; k++) stack.push(bottomColor);
    for (let k = 0; k < topCount; k++) stack.push(topColor);
    cell.stack = stack;
    placed++;
  }

  setPhase(PHASES.IDLE);
  renderer.recomputeLayout(state.cells);
  refillTray(true);
  closeAllGameModals();
  updateModeBanner();
  if (state.mode === 'normal') clearResumeSnapshot();
  evaluateAndTransition();
}

function initLevel(levelNum) {
  initGameWithConfig(getLevelConfig(levelNum));
}

function initDailyChallenge() {
  const today = getTodayKey();
  initGameWithConfig(getDailyConfig(today));
  showToast(`📅 已开启 ${today} 每日挑战`);
}

function restoreResumeSnapshot(snap) {
  if (!snap || snap.mode === 'daily' || snap.level !== state.level) return false;
  const snapScore = Number(snap.score);
  if (!Number.isFinite(snapScore) || snapScore < 0) return false;

  // 先清空开局随机放置的筹码与锁格，再按快照精确恢复
  for (const cell of state.cells.values()) {
    cell.stack = [];
    cell.unlockGoal = 0;
  }

  let restoredCount = 0;
  for (const entry of (snap.cells || [])) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const [key, stack, unlockGoal] = entry;
    const cell = state.cells.get(key);
    if (!cell) continue;
    cell.stack = sanitizeStack(stack, state.colorCount);
    cell.unlockGoal = (typeof unlockGoal === 'number' && unlockGoal > 0)
      ? Math.min(unlockGoal, state.goal)
      : 0;
    restoredCount++;
  }
  if (!restoredCount) return false;

  for (let i = 0; i < 3; i++) {
    const stack = Array.isArray(snap.tray) ? sanitizeStack(snap.tray[i], state.colorCount) : [];
    state.tray[i] = stack.length ? { stack, popScale: 1 } : null;
  }

  state.score = Math.max(0, Math.min(snapScore, state.goal));
  if (typeof snap.undoLeft === 'number') state.undoLeft = Math.max(0, Math.min(5, snap.undoLeft));
  setPhase(PHASES.IDLE);
  updateHUD();
  // 关键修复：恢复后立刻执行统一局面评估（自动补空托盘 + 满盘检测）
  evaluateAndTransition();
  return true;
}

// ---- Core Animations, Merging & Strict FSM Evaluation ----
function animateTransfer(donor, receiver, colorIdx, combo) {
  return new Promise(resolve => {
    const count = getTopRunCount(donor.stack);
    if (count <= 0) {
      resolve();
      return;
    }

    let arrived = 0;
    let settled = false;
    const stagger = 44;
    const duration = 240;

    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    // 看门狗超时兜底：防止页面切后台时动画回调丢失导致永远卡死
    const watchdog = setTimeout(() => {
      if (settled) return;
      for (let i = arrived; i < count; i++) {
        receiver.stack.push(colorIdx);
      }
      state.flyingTiles = state.flyingTiles.filter(ft => ft._batchDone !== done);
      done();
    }, count * stagger + duration + 900);

    for (let i = 0; i < count; i++) {
      const tileIdxInDonor = donor.stack.length - 1;
      const startY = donor.y - tileIdxInDonor * renderer.layout.tileThick;
      donor.stack.pop();

      const plannedReceiverIdx = receiver.stack.length + i;
      const endY = receiver.y - plannedReceiverIdx * renderer.layout.tileThick;

      state.flyingTiles.push({
        colorIdx,
        sx: donor.x,
        sy: startY,
        ex: receiver.x,
        ey: endY,
        t: 0,
        duration,
        delay: i * stagger,
        _batchDone: done,
        onArrive: () => {
          if (settled) return;
          receiver.stack.push(colorIdx);
          receiver.bounce = 1;
          sound.mergeTick(Math.min(8, i + (combo - 1)));
          arrived++;
          if (arrived >= count) {
            clearTimeout(watchdog);
            done();
          }
        }
      });
    }
  });
}

function checkScoreUnlocks() {
  for (const cell of state.cells.values()) {
    if (cell.unlockGoal > 0 && state.score >= cell.unlockGoal) {
      cell.unlockGoal = 0;
      cell.bounce = 1.2;
      state.unlockBursts.push({ x: cell.x, y: cell.y, t: 0 });
      spawnParticles(cell.x, cell.y, '#ffd426', 18);
      addPopup(cell.x, cell.y - 16, '🔓 新格已解锁!', '#8bffba', 1.05);
      sound.unlock();
    }
  }
}

async function animateClearCell(cell, combo) {
  const topC = getTopColor(cell.stack);
  const count = getTopRunCount(cell.stack);
  if (count < CLEAR_THRESHOLD) return 0;

  const colObj = COLORS[topC] || COLORS[0];
  for (let i = 0; i < count; i++) {
    const tileY = cell.y - (cell.stack.length - 1) * renderer.layout.tileThick;
    cell.stack.pop();
    cell.bounce = 0.7;
    spawnParticles(cell.x, tileY, i % 2 === 0 ? colObj.top : colObj.topHi, 4);
    sound.clearPop(i);
    state.score++;
    store.data.stats.totalTilesCleared++;
    updateHUD();
    checkScoreUnlocks();
    await waitMs(30);
  }

  if (combo > state.levelMaxCombo) state.levelMaxCombo = combo;
  if (combo > store.data.stats.bestCombo) store.data.stats.bestCombo = combo;

  const label = combo >= 2 ? `连消 x${combo}  +${count}` : `+${count}`;
  addPopup(cell.x, cell.y - 26, label, combo >= 2 ? '#ffd426' : '#ffffff', combo >= 2 ? 1.18 : 1);
  return count;
}

async function resolveBoard(initialKeys = []) {
  if (state.phase === PHASES.RESOLVING) return;
  setPhase(PHASES.RESOLVING);
  let priority = new Set(initialKeys);
  let combo = 0;

  try {
    let safetyLoops = 0;
    while (safetyLoops++ < 120) {
      let didAction = false;

      const pair = findBestMergePair(state.cells, priority);
      if (pair) {
        didAction = true;
        combo = Math.max(1, combo);
        await animateTransfer(pair.donor, pair.receiver, pair.colorIdx, combo);
        priority.add(pair.receiver.key);
        priority.add(pair.donor.key);
        await waitMs(50);
        continue;
      }

      const clearables = findClearableCells(state.cells);
      if (clearables.length > 0) {
        didAction = true;
        for (const cell of clearables) {
          if (getTopRunCount(cell.stack) >= CLEAR_THRESHOLD) {
            combo++;
            await animateClearCell(cell, combo);
            priority.add(cell.key);
            await waitMs(65);
          }
        }
      }

      if (!didAction) break;
    }

    if (state.tray.every(slot => slot === null) && state.score < state.goal) {
      refillTray(true);
    }
  } catch (err) {
    console.error('[hexa] resolveBoard recovered from error:', err);
  } finally {
    // 无论是否发生异常，必须退出 RESOLVING 并做统一局面评估
    if (state.phase === PHASES.RESOLVING) {
      setPhase(PHASES.IDLE);
    }
    updateHUD();
    evaluateAndTransition();
  }
}

function evaluateAndTransition() {
  if (state.phase === PHASES.QUIZ_LOCKED || state.phase === PHASES.WON || state.phase === PHASES.LOST) {
    return;
  }

  const outcome = evaluateBoardOutcome({
    cells: state.cells,
    tray: state.tray,
    score: state.score,
    goal: state.goal,
    boosters: store.data.progress.boosters,
    infBoosters: isInfBoosters(),
    canUndo: undoManager.canUndo(),
    undoLeft: state.undoLeft
  });

  if (outcome.status === 'WON') {
    triggerVictory();
    return;
  }

  if (outcome.status === 'NEEDS_RESOLVE') {
    resolveBoard([]);
    return;
  }

  if (outcome.status === 'NEEDS_TRAY_REFILL') {
    refillTray(true);
    setPhase(PHASES.IDLE);
    updateHUD();
    return;
  }

  if (outcome.status === 'RESCUE_AVAILABLE') {
    openRescuePrompt(outcome.options);
    return;
  }

  if (outcome.status === 'LOST') {
    triggerDefeat();
    return;
  }

  // PLAYABLE
  if (state.phase === PHASES.RESCUE_PROMPT) {
    modalRescue.classList.remove('open');
  }
  setPhase(PHASES.IDLE);
  updateModeBanner();
}

function openRescuePrompt(options) {
  setPhase(PHASES.RESCUE_PROMPT);
  const inf = isInfBoosters();
  const b = store.data.progress.boosters;

  btnRescueHammer.style.display = options.hammer ? 'block' : 'none';
  btnRescueHammer.textContent = `🔨 用锤子敲掉一格（剩余 ${inf ? '∞' : b.hammer}）`;

  btnRescueSwap.style.display = options.swap ? 'block' : 'none';
  btnRescueSwap.textContent = `🖐️ 用交换凑出连消（剩余 ${inf ? '∞' : b.swap}）`;

  btnRescueUndo.style.display = options.undo ? 'block' : 'none';
  btnRescueUndo.textContent = `↩️ 撤销上一步（剩余 ${inf ? '∞' : state.undoLeft}）`;

  sound.fail();
  modalRescue.classList.add('open');
}

function triggerVictory() {
  if (state.phase === PHASES.WON) return;
  setPhase(PHASES.WON);
  modalRescue.classList.remove('open');

  const types = ['hammer', 'swap', 'refresh'];
  const names = { hammer: '锤子', swap: '交换', refresh: '刷新' };
  const gift = types[Math.floor(Math.random() * types.length)];
  store.data.progress.boosters[gift]++;
  store.data.stats.levelsCleared++;

  if (state.mode === 'daily') {
    const today = state.dailyDate || getTodayKey();
    if (!store.data.progress.dailyCompleted.includes(today)) {
      store.data.progress.dailyCompleted.push(today);
    }
  } else {
    if (state.level + 1 > store.data.progress.maxUnlockedLevel) {
      store.data.progress.maxUnlockedLevel = state.level + 1;
    }
    clearResumeSnapshot();
  }

  store.save();
  updateHUD();
  sound.win();

  for (let i = 0; i < 4; i++) {
    const c = COLORS[i % COLORS.length];
    spawnParticles(renderer.layout.width * (0.2 + i * 0.2), renderer.layout.height * 0.35, c.top, 16);
  }

  const elapsedSec = Math.max(1, Math.round((Date.now() - state.levelStartTime) / 1000));
  const title = state.mode === 'daily' ? '每日挑战通关！' : `第 ${state.level} 关完成！`;
  const sub = `消除 ${state.score} 片 · 最高连消 ${state.levelMaxCombo}x · 用时 ${elapsedSec} 秒`;
  showResultModal(true, title, sub, `🎁 过关奖励：${names[gift]} +1`);
}

function triggerDefeat() {
  if (state.phase === PHASES.LOST) return;
  setPhase(PHASES.LOST);
  modalRescue.classList.remove('open');
  if (state.mode === 'normal') clearResumeSnapshot();
  sound.fail();

  const pct = Math.round((state.score / Math.max(1, state.goal)) * 100);
  showResultModal(
    false,
    '棋盘已满 · 本局结束',
    `已完成进度 ${state.score} / ${state.goal}（${pct}%），最高连消 ${state.levelMaxCombo}x，没有剩余空格与救场道具了。`,
    null
  );
}

// ---- Undo Execution ----
function performUndo() {
  const inf = isInfBoosters();
  if (!undoManager.canUndo()) {
    showToast('当前没有可撤销的步骤');
    return false;
  }
  if (!inf && state.undoLeft <= 0) {
    showToast('本关撤销次数已用完');
    return false;
  }
  const snap = undoManager.pop();
  if (!snap) return false;

  for (const [key, stack, unlockGoal] of snap.cells) {
    const cell = state.cells.get(key);
    if (cell) {
      cell.stack = stack;
      cell.unlockGoal = unlockGoal;
      cell.bounce = 0.5;
    }
  }
  for (let i = 0; i < 3; i++) {
    state.tray[i] = snap.tray[i] ? { stack: snap.tray[i], popScale: 1 } : null;
  }
  state.score = snap.score;
  if (!inf) state.undoLeft--;

  modalRescue.classList.remove('open');
  state.activeBooster = null;
  state.swapFirstKey = null;
  setPhase(PHASES.IDLE);
  sound.pickup();
  updateModeBanner();
  showToast('↩️ 已撤销上一步');
  return true;
}

// ---- Booster Mode Activation (works from both IDLE and RESCUE_PROMPT!) ----
function enterBoosterMode(type) {
  if (state.phase !== PHASES.IDLE && state.phase !== PHASES.RESCUE_PROMPT && state.phase !== PHASES.BOOSTER_TARGET) {
    return;
  }
  const inf = isInfBoosters();
  if (state.phase === PHASES.BOOSTER_TARGET && state.activeBooster === type) {
    cancelBoosterMode();
    return;
  }
  if (!inf && store.data.progress.boosters[type] <= 0) {
    showToast(`${type === 'hammer' ? '锤子' : '交换'}已用完，过关或记单词可获得奖励`);
    return;
  }
  modalRescue.classList.remove('open');
  state.activeBooster = type;
  state.swapFirstKey = null;
  setPhase(PHASES.BOOSTER_TARGET);
  updateModeBanner();
}

function cancelBoosterMode() {
  state.activeBooster = null;
  state.swapFirstKey = null;
  setPhase(PHASES.IDLE);
  updateModeBanner();
  // 如果取消道具时棋盘仍然是满的，重新弹出救场提示而不是卡死
  evaluateAndTransition();
}

// ---- Pointer & Touch Input ----
function getCanvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function findNearestEmptyCell(px, py) {
  let best = null;
  let bestDist = renderer.layout.hexR * 1.18;
  for (const cell of state.cells.values()) {
    if (cell.unlockGoal > 0 || cell.stack.length > 0) continue;
    const d = Math.hypot(cell.x - px, cell.y - py);
    if (d < bestDist) {
      bestDist = d;
      best = cell;
    }
  }
  return best;
}

function findCellAt(px, py) {
  let bestStack = null;
  let bestEmpty = null;
  let bestEmptyDist = Infinity;
  const reachX = renderer.layout.hexR * 0.95;
  const padY = renderer.layout.hexR * 0.55;

  for (const cell of state.cells.values()) {
    if (Math.abs(px - cell.x) > reachX) continue;
    const count = cell.stack.length;
    const topY = cell.y - Math.max(0, count - 1) * renderer.layout.tileThick - padY;
    const bottomY = cell.y + padY;
    if (py < topY || py > bottomY) continue;

    if (count > 0) {
      if (!bestStack || cell.y > bestStack.y) bestStack = cell;
    } else {
      const d = Math.hypot(px - cell.x, py - cell.y);
      if (d < bestEmptyDist) {
        bestEmptyDist = d;
        bestEmpty = cell;
      }
    }
  }
  return bestStack || bestEmpty;
}

function handleBoosterTapOnBoard(px, py) {
  const cell = findCellAt(px, py);
  if (!cell) return;

  if (state.activeBooster === 'hammer') {
    if (cell.unlockGoal > 0 || cell.stack.length === 0) {
      showToast('请点击棋盘上有筹码的格子');
      return;
    }
    undoManager.push(state);
    const col = COLORS[getTopColor(cell.stack)] || COLORS[0];
    spawnParticles(cell.x, cell.y - 12, col.top, 24);
    cell.stack = [];
    cell.bounce = 1;
    if (!isInfBoosters()) store.data.progress.boosters.hammer--;
    state.activeBooster = null;
    setPhase(PHASES.IDLE);
    sound.smash();
    store.save();
    updateModeBanner();
    showToast('🔨 已砸碎该筹码堆，空间已腾出！');
    evaluateAndTransition();
    return;
  }

  if (state.activeBooster === 'swap') {
    if (cell.unlockGoal > 0 || cell.stack.length === 0) {
      showToast('请选择有筹码的格子');
      return;
    }
    if (!state.swapFirstKey) {
      state.swapFirstKey = cell.key;
      cell.bounce = 0.8;
      sound.pickup();
      updateModeBanner();
      return;
    }
    if (state.swapFirstKey === cell.key) {
      state.swapFirstKey = null;
      updateModeBanner();
      return;
    }
    undoManager.push(state);
    const first = state.cells.get(state.swapFirstKey);
    const temp = first.stack;
    first.stack = cell.stack;
    cell.stack = temp;
    first.bounce = 1;
    cell.bounce = 1;
    if (!isInfBoosters()) store.data.progress.boosters.swap--;
    state.activeBooster = null;
    state.swapFirstKey = null;
    setPhase(PHASES.IDLE);
    sound.place();
    store.save();
    updateModeBanner();
    resolveBoard([first.key, cell.key]);
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (state.phase === PHASES.QUIZ_LOCKED) return;
  closeSoundMenu();
  sound.ensure();

  const pt = getCanvasPoint(e);

  if (state.phase === PHASES.BOOSTER_TARGET) {
    handleBoosterTapOnBoard(pt.x, pt.y);
    return;
  }

  if (state.phase !== PHASES.IDLE) return;

  for (let i = 0; i < 3; i++) {
    const slot = state.tray[i];
    if (!slot) continue;
    const tx = renderer.layout.trayCenters[i];
    const ty = renderer.layout.trayY;
    if (Math.hypot(pt.x - tx, pt.y - ty) <= renderer.layout.hexR * 1.45) {
      const isTouch = e.pointerType === 'touch';
      const liftY = isTouch ? 68 : 16;
      setPhase(PHASES.DRAGGING);
      state.drag = {
        trayIndex: i,
        stack: slot.stack,
        x: tx,
        y: ty,
        targetX: pt.x,
        targetY: pt.y - liftY,
        hoverKey: null,
        scale: 1,
        isTouch,
        liftY
      };
      state.tray[i] = null;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      sound.pickup();
      return;
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (state.phase !== PHASES.DRAGGING || !state.drag) return;
  const pt = getCanvasPoint(e);
  state.drag.targetX = pt.x;
  state.drag.targetY = pt.y - state.drag.liftY;
  const nearest = findNearestEmptyCell(state.drag.targetX, state.drag.targetY);
  state.drag.hoverKey = nearest ? nearest.key : null;
});

function finishDrag() {
  if (!state.drag) return;
  const d = state.drag;
  state.drag = null;

  if (d.hoverKey) {
    const targetCell = state.cells.get(d.hoverKey);
    if (targetCell && targetCell.unlockGoal === 0 && targetCell.stack.length === 0) {
      // 落子前把当前托盘放回临时状态以记录完整的撤销快照
      state.tray[d.trayIndex] = { stack: d.stack, popScale: 1 };
      undoManager.push(state);
      state.tray[d.trayIndex] = null;

      targetCell.stack = d.stack;
      targetCell.bounce = 1;
      sound.place();
      resolveBoard([targetCell.key]);
      return;
    }
  }

  setPhase(PHASES.IDLE);
  state.returning = {
    trayIndex: d.trayIndex,
    stack: d.stack,
    startX: d.x,
    startY: d.y,
    endX: renderer.layout.trayCenters[d.trayIndex],
    endY: renderer.layout.trayY,
    t: 0
  };
}

canvas.addEventListener('pointerup', finishDrag);
canvas.addEventListener('pointercancel', finishDrag);

// ---- Vocabulary Learning Quiz Wiring ----
const quizManager = new QuizManager(store, {
  onLock: () => {
    if (state.drag) {
      state.tray[state.drag.trayIndex] = { stack: state.drag.stack, popScale: 1 };
      state.drag = null;
    }
    if (state.phase !== PHASES.QUIZ_LOCKED) {
      state.phaseBeforeQuiz = state.phase;
    }
    setPhase(PHASES.QUIZ_LOCKED);
  },
  onUnlock: () => {
    modalQuiz.classList.remove('open');
    const restorePhase = state.phaseBeforeQuiz === PHASES.RESOLVING ? PHASES.IDLE : state.phaseBeforeQuiz;
    setPhase(restorePhase);
    evaluateAndTransition();
  },
  onReward: (correctCount, total) => {
    state.undoLeft = Math.min(5, state.undoLeft + 1);
    if (correctCount === total) {
      const types = ['hammer', 'swap', 'refresh'];
      const names = { hammer: '锤子', swap: '交换', refresh: '刷新' };
      const g = types[Math.floor(Math.random() * types.length)];
      store.data.progress.boosters[g]++;
      store.save();
      updateHUD();
      showToast(`🎉 全对通关！奖励 撤销 +1、${names[g]} +1`);
    } else {
      updateHUD();
      showToast(`📖 完成 ${total} 词学习！奖励 撤销 +1`);
    }
  },
  onToast: showToast
});

function renderQuizPayload(payload) {
  if (!payload || !payload.question) {
    quizManager.finishRound();
    return;
  }
  elQuizBankPill.textContent = payload.bankName;
  elQuizProgressPill.textContent = `${payload.currentIndex} / ${payload.total}`;
  elQuizWord.textContent = payload.question.word;
  elQuizTip.textContent = payload.strictMode
    ? '选出正确中文意思（答对推进进度）'
    : '选出正确中文意思，答错也会展示释义帮你记忆';
  elQuizOptions.innerHTML = '';

  payload.question.options.forEach(opt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quiz-opt';
    btn.dataset.fullText = opt.text;
    const { pos, meaning } = parseGloss(opt.text);
    if (pos) {
      const tag = document.createElement('span');
      tag.className = 'pos-tag';
      tag.textContent = pos;
      const txt = document.createElement('span');
      txt.className = 'opt-meaning';
      txt.textContent = meaning;
      btn.appendChild(tag);
      btn.appendChild(txt);
    } else {
      btn.textContent = opt.text;
    }
    btn.addEventListener('click', () => handleQuizAnswer(opt, btn));
    elQuizOptions.appendChild(btn);
  });
}

async function openQuizRound(isPreview = false) {
  const payload = await quizManager.startRound({ isPreview });
  if (!payload) return;
  renderQuizPayload(payload);
  modalQuiz.classList.add('open');
}

function handleQuizAnswer(opt, btn) {
  const buttons = Array.from(elQuizOptions.children);
  if (buttons.some(b => b.disabled)) return;
  buttons.forEach(b => { b.disabled = true; });

  const res = quizManager.submitAnswer(opt);
  if (!res) return;

  if (res.correct) {
    btn.classList.add('correct');
    sound.mergeTick(3);
    elQuizTip.textContent = res.finished ? '✅ 太棒了，本轮单词已完成！' : '✅ 答对了，下一词…';
  } else {
    btn.classList.add('wrong');
    sound.fail();
    buttons.forEach(b => {
      if (b.dataset.fullText === res.correctText) b.classList.add('correct');
    });
    elQuizTip.textContent = `💡 正确释义：${res.correctText}（已记入错题本）`;
  }

  const delay = res.correct ? 620 : 1450;
  setTimeout(() => {
    if (!quizManager.active) return;
    if (res.finished) {
      quizManager.finishRound();
    } else {
      renderQuizPayload(quizManager.nextQuestion());
    }
  }, delay);
}

// ---- Settings Modal ----
const settingsModal = bindSettingsModal({
  store,
  sound,
  quizManager,
  onSettingsChanged: () => {
    needsRender = true;
    updateHUD();
  },
  onPreviewQuiz: () => openQuizRound(true),
  onImportComplete: () => {
    sound.mode = store.data.settings.soundMode;
    sound.haptics = store.data.settings.haptics;
    initLevel(store.data.progress.level);
  },
  showToast
});

document.getElementById('btn-settings').addEventListener('click', () => {
  closeSoundMenu();
  settingsModal.open();
});

// ---- Rescue & Result Modal Bindings ----
btnRescueHammer.addEventListener('click', () => enterBoosterMode('hammer'));
btnRescueSwap.addEventListener('click', () => enterBoosterMode('swap'));
btnRescueUndo.addEventListener('click', () => performUndo());
btnRescueRestart.addEventListener('click', () => {
  modalRescue.classList.remove('open');
  if (state.mode === 'daily') initDailyChallenge();
  else initLevel(state.level);
});

let lastResultWon = false;
function showResultModal(won, title, sub, rewardText) {
  lastResultWon = won;
  const resArt = document.getElementById('res-art');
  if (resArt) {
    resArt.src = won ? './assets/art/victory-trophy.svg' : './assets/art/gameover-hex.svg';
    resArt.alt = won ? '关卡完成' : '棋盘已满';
  }
  document.getElementById('res-title').textContent = title;
  document.getElementById('res-sub').textContent = sub;
  const rChip = document.getElementById('res-reward');
  if (rewardText) {
    rChip.textContent = rewardText;
    rChip.style.display = 'inline-flex';
  } else {
    rChip.style.display = 'none';
  }

  if (won) {
    btnResPrimary.textContent = state.mode === 'daily' ? '返回主线关卡' : `进入第 ${state.level + 1} 关`;
    btnResSecondary.style.display = 'block';
    btnResSecondary.textContent = '重玩本关';
    btnResLevels.style.display = 'none';
  } else {
    btnResPrimary.textContent = '重新挑战本关';
    btnResSecondary.style.display = 'none';
    btnResLevels.style.display = 'block';
  }
  modalResult.classList.add('open');
}

btnResPrimary.addEventListener('click', () => {
  modalResult.classList.remove('open');
  if (lastResultWon) {
    if (state.mode === 'daily') initLevel(store.data.progress.level);
    else initLevel(state.level + 1);
  } else {
    if (state.mode === 'daily') initDailyChallenge();
    else initLevel(state.level);
  }
});

btnResSecondary.addEventListener('click', () => {
  modalResult.classList.remove('open');
  if (state.mode === 'daily') initDailyChallenge();
  else initLevel(state.level);
});

btnResLevels.addEventListener('click', () => {
  modalResult.classList.remove('open');
  openLevelPicker();
});

// ---- Booster Buttons ----
btnUndo.addEventListener('click', () => {
  closeSoundMenu();
  sound.ensure();
  if (state.phase === PHASES.IDLE || state.phase === PHASES.RESCUE_PROMPT) {
    performUndo();
  }
});

btnHammer.addEventListener('click', () => {
  closeSoundMenu();
  sound.ensure();
  enterBoosterMode('hammer');
});

btnSwap.addEventListener('click', () => {
  closeSoundMenu();
  sound.ensure();
  enterBoosterMode('swap');
});

btnRefresh.addEventListener('click', () => {
  closeSoundMenu();
  sound.ensure();
  if (state.phase !== PHASES.IDLE && state.phase !== PHASES.BOOSTER_TARGET) return;
  if (!isInfBoosters() && store.data.progress.boosters.refresh <= 0) {
    showToast('刷新已用完，过关或记单词可获得奖励');
    return;
  }
  undoManager.push(state);
  state.activeBooster = null;
  state.swapFirstKey = null;
  setPhase(PHASES.IDLE);
  if (!isInfBoosters()) store.data.progress.boosters.refresh--;
  refillTray(true);
  sound.pickup();
  store.save();
  updateModeBanner();
  showToast('🔄 已刷新底部筹码！');
});

document.getElementById('btn-cancel-mode').addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  cancelBoosterMode();
});

// ---- Sound Switcher ----
document.getElementById('btn-sound').addEventListener('click', (e) => {
  e.stopPropagation();
  elSoundMenu.classList.toggle('open');
});

document.querySelectorAll('.sound-opt').forEach(opt => {
  opt.addEventListener('click', (e) => {
    e.stopPropagation();
    const newMode = opt.getAttribute('data-mode');
    sound.mode = newMode;
    store.data.settings.soundMode = newMode;
    store.save();
    updateHUD();
    closeSoundMenu();
    if (newMode !== 'mute') {
      sound.ensure();
      sound.previewMode();
    }
    showToast(`音效已切换：${SOUND_META[newMode].icon} ${SOUND_META[newMode].label}`);
  });
});

document.addEventListener('click', (e) => {
  if (!elSoundMenu.contains(e.target) && !e.target.closest('#btn-sound')) {
    closeSoundMenu();
  }
});

// ---- Top Right Controls & Modals ----
document.getElementById('btn-restart').addEventListener('click', () => {
  closeSoundMenu();
  sound.ensure();
  if (state.mode === 'daily') initDailyChallenge();
  else {
    initLevel(state.level);
    showToast(`已重置第 ${state.level} 关`);
  }
});

document.getElementById('btn-help').addEventListener('click', () => {
  closeSoundMenu();
  modalHelp.classList.add('open');
});
document.getElementById('btn-close-help').addEventListener('click', () => modalHelp.classList.remove('open'));

// ---- Level Picker & Daily Challenge ----
const LEVELS_PAGE = 100;
let levelShowCap = LEVELS_PAGE;

function openLevelPicker() {
  closeSoundMenu();
  const today = getTodayKey();
  const doneToday = store.data.progress.dailyCompleted.includes(today);
  elDailySub.textContent = doneToday ? `今日（${today}）已通关，可再次挑战` : `今日（${today}）全服统一棋盘`;
  elDailyBadge.textContent = doneToday ? '✅' : '▶️';

  const keepScroll = levelGrid.scrollTop;
  levelGrid.innerHTML = '';

  const maxUnl = store.data.progress.maxUnlockedLevel;
  const showCount = Math.max(levelShowCap, Math.ceil((maxUnl + 10) / 10) * 10);
  elLevelsSub.textContent = isCheatActive()
    ? `👑 调试模式 · 共 ${showCount} 关可跳转`
    : `16 种造型 · 波浪难度 · 已解锁 ${maxUnl} 关`;

  const frag = document.createDocumentFragment();
  for (let i = 1; i <= showCount; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lvl-cell';
    btn.textContent = String(i);
    const isUnlocked = isCheatActive() || i <= maxUnl;
    if (state.mode === 'normal' && i === state.level) btn.classList.add('current');
    else if (i < maxUnl) btn.classList.add('cleared');
    else if (!isUnlocked) btn.classList.add('locked');

    btn.addEventListener('click', () => {
      if (!isUnlocked) {
        showToast('通关前一关即可解锁');
        return;
      }
      modalLevels.classList.remove('open');
      initLevel(i);
    });
    frag.appendChild(btn);
  }
  levelGrid.appendChild(frag);

  const currentBtn = levelGrid.querySelector('.lvl-cell.current');
  if (currentBtn && keepScroll === 0) {
    levelGrid.scrollTop = Math.max(0, currentBtn.offsetTop - levelGrid.clientHeight / 2);
  } else {
    levelGrid.scrollTop = keepScroll;
  }
  modalLevels.classList.add('open');
}

btnDailyChallenge.addEventListener('click', () => {
  modalLevels.classList.remove('open');
  initDailyChallenge();
});

btnMoreLevels.addEventListener('click', () => {
  levelShowCap += LEVELS_PAGE;
  openLevelPicker();
});

document.getElementById('btn-levels').addEventListener('click', openLevelPicker);
document.getElementById('btn-close-levels').addEventListener('click', () => modalLevels.classList.remove('open'));

function closeAllGameModals() {
  modalRescue.classList.remove('open');
  modalResult.classList.remove('open');
  modalLevels.classList.remove('open');
  modalHelp.classList.remove('open');
  modalCheat.classList.remove('open');
}

[modalHelp, modalLevels, modalCheat].forEach(m => {
  m.addEventListener('click', (e) => {
    if (e.target === m) m.classList.remove('open');
  });
});

// ---- Debug-Only Cheat Mode ----
let secretTapCount = 0;
let secretTapTimer = null;

document.getElementById('goal-pill').addEventListener('click', () => {
  secretTapCount++;
  clearTimeout(secretTapTimer);
  secretTapTimer = setTimeout(() => { secretTapCount = 0; }, 1600);
  if (secretTapCount >= 5) {
    secretTapCount = 0;
    store.data.cheat.unlocked = true;
    store.save();
    updateHUD();
    sound.unlock();
    showToast('👑 隐藏开挂模式已开启');
    modalCheat.classList.add('open');
  }
});

btnCheat.addEventListener('click', () => {
  if (!isCheatActive()) return;
  closeSoundMenu();
  updateHUD();
  modalCheat.classList.add('open');
});

toggleInfBoosters.addEventListener('click', () => {
  store.data.cheat.infiniteBoosters = !store.data.cheat.infiniteBoosters;
  store.save();
  updateHUD();
});

toggleLuckyTray.addEventListener('click', () => {
  store.data.cheat.luckyTray = !store.data.cheat.luckyTray;
  store.save();
  updateHUD();
});

document.getElementById('cheat-unlock-all').addEventListener('click', () => {
  let count = 0;
  for (const cell of state.cells.values()) {
    if (cell.unlockGoal > 0) {
      cell.unlockGoal = 0;
      cell.bounce = 1.2;
      state.unlockBursts.push({ x: cell.x, y: cell.y, t: 0 });
      count++;
    }
  }
  modalCheat.classList.remove('open');
  if (count > 0) {
    sound.unlock();
    showToast(`🔓 已解锁 ${count} 个锁定格`);
    evaluateAndTransition();
  }
});

document.getElementById('cheat-add-score').addEventListener('click', () => {
  state.score += 50;
  updateHUD();
  checkScoreUnlocks();
  modalCheat.classList.remove('open');
  evaluateAndTransition();
});

document.getElementById('cheat-clear-board').addEventListener('click', () => {
  for (const cell of state.cells.values()) cell.stack = [];
  modalCheat.classList.remove('open');
  modalRescue.classList.remove('open');
  setPhase(PHASES.IDLE);
  sound.smash();
  evaluateAndTransition();
});

document.getElementById('cheat-instant-win').addEventListener('click', () => {
  state.score = Math.max(state.score, state.goal);
  modalCheat.classList.remove('open');
  evaluateAndTransition();
});

document.getElementById('btn-close-cheat').addEventListener('click', () => modalCheat.classList.remove('open'));
document.getElementById('btn-disable-cheat').addEventListener('click', () => {
  store.data.cheat.unlocked = false;
  store.data.cheat.infiniteBoosters = false;
  store.data.cheat.luckyTray = false;
  store.save();
  updateHUD();
  modalCheat.classList.remove('open');
});

// ---- Main Animation Loop ----
function hasActiveAnimation() {
  if (state.drag || state.returning) return true;
  if (state.flyingTiles.length || state.particles.length || state.popups.length || state.unlockBursts.length) return true;
  for (const cell of state.cells.values()) if (cell.bounce > 0) return true;
  for (const slot of state.tray) if (slot && slot.popScale < 1) return true;
  return false;
}

function updateAnimations(dt) {
  for (const cell of state.cells.values()) {
    if (cell.bounce > 0) cell.bounce = Math.max(0, cell.bounce - dt * 4.5);
  }
  for (const slot of state.tray) {
    if (slot && slot.popScale < 1) slot.popScale = Math.min(1, slot.popScale + dt * 5.2);
  }
  if (state.drag) {
    const follow = 1 - Math.exp(-26 * dt);
    state.drag.x += (state.drag.targetX - state.drag.x) * follow;
    state.drag.y += (state.drag.targetY - state.drag.y) * follow;
    state.drag.scale += (1.09 - state.drag.scale) * follow;
  }
  if (state.returning) {
    state.returning.t += dt * 4.8;
    if (state.returning.t >= 1) {
      state.tray[state.returning.trayIndex] = { stack: state.returning.stack, popScale: 1 };
      state.returning = null;
      needsRender = true;
    }
  }
  for (let i = state.flyingTiles.length - 1; i >= 0; i--) {
    const ft = state.flyingTiles[i];
    if (ft.delay > 0) {
      ft.delay -= dt * 1000;
      continue;
    }
    ft.t += (dt * 1000) / ft.duration;
    if (ft.t >= 1) {
      state.flyingTiles.splice(i, 1);
      if (ft.onArrive) ft.onArrive();
    }
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      state.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 420 * dt;
    p.rot += p.vrot * dt;
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    state.popups[i].life += dt;
    if (state.popups[i].life >= state.popups[i].maxLife) state.popups.splice(i, 1);
  }
  for (let i = state.unlockBursts.length - 1; i >= 0; i--) {
    state.unlockBursts[i].t += dt * 2.2;
    if (state.unlockBursts[i].t >= 1) state.unlockBursts.splice(i, 1);
  }
}

function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  updateAnimations(dt);
  if (quizManager.tick(now)) {
    openQuizRound(false);
  }

  if (needsRender || hasActiveAnimation()) {
    renderer.render(state, store.data.settings.colorblindMode);
    needsRender = false;
  }
  persistIfStable(now);
  requestAnimationFrame(tick);
}

// ---- Global Error Recovery & Lifecycle ----
window.addEventListener('error', (e) => {
  console.error('[hexa] global error:', e.message);
  if (state.phase === PHASES.RESOLVING) {
    setPhase(PHASES.IDLE);
    evaluateAndTransition();
  }
});

window.addEventListener('resize', () => {
  renderer.recomputeLayout(state.cells);
  needsRender = true;
});

window.addEventListener('pagehide', () => {
  if (isBoardStable()) writeResumeSnapshot();
  store.save();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (isBoardStable()) writeResumeSnapshot();
    store.save();
  }
});

// ---- Service Worker Registration with Hot-Update Banner ----
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      const showUpdate = (worker) => {
        const banner = document.getElementById('update-banner');
        const btn = document.getElementById('btn-apply-update');
        banner.classList.add('visible');
        btn.onclick = () => {
          worker.postMessage({ type: 'SKIP_WAITING' });
        };
      };
      if (reg.waiting) showUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdate(nw);
          }
        });
      });
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        window.location.reload();
      });
    } catch (_) {}
  });
}

// ---- Boot ----
function boot() {
  store.load();
  sound.mode = store.data.settings.soundMode;
  sound.haptics = store.data.settings.haptics;

  const savedResume = store.data.resume;
  initLevel(store.data.progress.level);
  if (savedResume && restoreResumeSnapshot(savedResume)) {
    lastSnapshotSig = '';
    showToast(`已恢复第 ${state.level} 关进度（${state.score} / ${state.goal}）`);
  }

  // 预加载当前选中的词库（默认 CET-4），不阻塞首屏
  if (store.data.settings.quiz.enabled) {
    quizManager.ensureBankLoaded().catch(() => {});
  }

  // 如果上次弹窗答题未完成就刷新了页面，恢复答题
  if (store.data.settings.quiz.enabled && store.data.quizState.pending) {
    openQuizRound(false);
  }

  lastTime = performance.now();
  requestAnimationFrame(tick);
}

boot();
