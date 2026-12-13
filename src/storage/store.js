// Unified Versioned Storage (v3) with lossless migration from v2/resume/quiz + JSON backup

import { SOUND_META } from '../core/constants.js';

export const SAVE_KEY = 'hexa_sort_save_v3';
export const SCHEMA_VERSION = 3;

const LEGACY_PROGRESS_KEY = 'hexa_sort_pure_save_v2';
const LEGACY_RESUME_KEY = 'hexa_sort_resume_v1';
const LEGACY_QUIZ_KEY = 'hexa_sort_quiz_v1';

export function createDefaultSave() {
  return {
    schemaVersion: SCHEMA_VERSION,
    progress: {
      level: 1,
      maxUnlockedLevel: 1,
      boosters: { hammer: 3, swap: 3, refresh: 3 },
      dailyCompleted: []
    },
    settings: {
      soundMode: 'mahjong',
      haptics: true,
      colorblindMode: false,
      quiz: {
        enabled: true,         // 默认开启，轻松记单词
        bankId: 'cet4',        // 默认大学英语四级词库
        intervalMinutes: 15,   // 默认每 15 分钟弹出
        questionCount: 3,      // 默认每次 3 个词
        strictMode: false,     // false = 完成3词即可继续（友好模式）；true = 需答对3词
        rewardOnFinish: true   // 完成一轮赠送 1 次撤销/道具激励
      }
    },
    quizState: {
      elapsedMs: 0,
      pending: false,
      completedInRound: 0,
      usedByBank: {},
      wrongWords: [],          // [{ word, gloss, bankId, misses }]
      customBank: {
        name: '自定义词库',
        words: []              // [[word, gloss], ...]
      }
    },
    stats: {
      levelsCleared: 0,
      totalTilesCleared: 0,
      bestCombo: 0,
      wordsReviewed: 0,
      wordsCorrect: 0
    },
    cheat: {
      unlocked: false,
      infiniteBoosters: false,
      luckyTray: false
    },
    resume: null
  };
}

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeSave(raw) {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;

  const p = raw.progress || {};
  def.progress.level = Math.max(1, Math.floor(clampNum(p.level, 1, 999999, 1)));
  def.progress.maxUnlockedLevel = Math.max(
    def.progress.level,
    Math.floor(clampNum(p.maxUnlockedLevel, 1, 999999, def.progress.level))
  );
  if (p.boosters) {
    def.progress.boosters.hammer = Math.floor(clampNum(p.boosters.hammer, 0, 999, 3));
    def.progress.boosters.swap = Math.floor(clampNum(p.boosters.swap, 0, 999, 3));
    def.progress.boosters.refresh = Math.floor(clampNum(p.boosters.refresh, 0, 999, 3));
  }
  if (Array.isArray(p.dailyCompleted)) {
    def.progress.dailyCompleted = p.dailyCompleted
      .filter(s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s))
      .slice(-60);
  }

  const s = raw.settings || {};
  if (s.soundMode && SOUND_META[s.soundMode]) def.settings.soundMode = s.soundMode;
  if (typeof s.haptics === 'boolean') def.settings.haptics = s.haptics;
  if (typeof s.colorblindMode === 'boolean') def.settings.colorblindMode = s.colorblindMode;

  const q = s.quiz || {};
  if (typeof q.enabled === 'boolean') def.settings.quiz.enabled = q.enabled;
  if (typeof q.bankId === 'string' && q.bankId.trim()) def.settings.quiz.bankId = q.bankId.trim();
  def.settings.quiz.intervalMinutes = Math.round(clampNum(q.intervalMinutes, 1, 180, 15));
  def.settings.quiz.questionCount = Math.round(clampNum(q.questionCount, 1, 10, 3));
  if (typeof q.strictMode === 'boolean') def.settings.quiz.strictMode = q.strictMode;
  if (typeof q.rewardOnFinish === 'boolean') def.settings.quiz.rewardOnFinish = q.rewardOnFinish;

  const qs = raw.quizState || {};
  const maxMs = def.settings.quiz.intervalMinutes * 60 * 1000;
  def.quizState.elapsedMs = Math.round(clampNum(qs.elapsedMs, 0, maxMs, 0));
  def.quizState.pending = Boolean(qs.pending);
  def.quizState.completedInRound = Math.round(clampNum(qs.completedInRound, 0, 10, 0));
  if (qs.usedByBank && typeof qs.usedByBank === 'object') {
    for (const [k, arr] of Object.entries(qs.usedByBank)) {
      if (Array.isArray(arr)) {
        def.quizState.usedByBank[k] = arr.filter(w => typeof w === 'string').slice(-1000);
      }
    }
  }
  if (Array.isArray(qs.wrongWords)) {
    def.quizState.wrongWords = qs.wrongWords
      .filter(item => item && typeof item.word === 'string' && typeof item.gloss === 'string')
      .slice(-150);
  }
  if (qs.customBank && typeof qs.customBank === 'object') {
    if (typeof qs.customBank.name === 'string' && qs.customBank.name.trim()) {
      def.quizState.customBank.name = qs.customBank.name.trim().slice(0, 24);
    }
    if (Array.isArray(qs.customBank.words)) {
      def.quizState.customBank.words = qs.customBank.words
        .filter(e => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string')
        .slice(0, 2000);
    }
  }

  const st = raw.stats || {};
  def.stats.levelsCleared = Math.floor(clampNum(st.levelsCleared, 0, 1e9, 0));
  def.stats.totalTilesCleared = Math.floor(clampNum(st.totalTilesCleared, 0, 1e9, 0));
  def.stats.bestCombo = Math.floor(clampNum(st.bestCombo, 0, 999, 0));
  def.stats.wordsReviewed = Math.floor(clampNum(st.wordsReviewed, 0, 1e9, 0));
  def.stats.wordsCorrect = Math.floor(clampNum(st.wordsCorrect, 0, 1e9, 0));

  const ch = raw.cheat || {};
  def.cheat.unlocked = Boolean(ch.unlocked);
  def.cheat.infiniteBoosters = Boolean(ch.infiniteBoosters);
  def.cheat.luckyTray = Boolean(ch.luckyTray);

  if (raw.resume && typeof raw.resume === 'object' && typeof raw.resume.level === 'number') {
    def.resume = raw.resume;
  }

  return def;
}

function migrateLegacyData() {
  const save = createDefaultSave();
  let migrated = false;

  try {
    const rawP = localStorage.getItem(LEGACY_PROGRESS_KEY);
    if (rawP) {
      const p = JSON.parse(rawP);
      if (typeof p.level === 'number' && p.level >= 1) save.progress.level = p.level;
      if (typeof p.maxUnlockedLevel === 'number' && p.maxUnlockedLevel >= 1) {
        save.progress.maxUnlockedLevel = Math.max(save.progress.level, p.maxUnlockedLevel);
      }
      if (p.boosters) {
        save.progress.boosters.hammer = Math.max(0, Number(p.boosters.hammer) || 0);
        save.progress.boosters.swap = Math.max(0, Number(p.boosters.swap) || 0);
        save.progress.boosters.refresh = Math.max(0, Number(p.boosters.refresh) || 0);
      }
      if (p.soundMode && SOUND_META[p.soundMode]) save.settings.soundMode = p.soundMode;
      if (p.cheat) {
        save.cheat.unlocked = Boolean(p.cheat.unlocked);
        save.cheat.infiniteBoosters = Boolean(p.cheat.infiniteBoosters);
        save.cheat.luckyTray = Boolean(p.cheat.luckyTray);
      }
      migrated = true;
    }
  } catch (_) {}

  try {
    const rawR = localStorage.getItem(LEGACY_RESUME_KEY);
    if (rawR) {
      const r = JSON.parse(rawR);
      if (r && typeof r.level === 'number' && r.level >= 1) {
        save.resume = {
          mode: 'normal',
          level: r.level,
          score: Number(r.score) || 0,
          goal: Number(r.goal) || 45,
          cells: Array.isArray(r.cells) ? r.cells : [],
          tray: Array.isArray(r.tray) ? r.tray : [null, null, null],
          ts: r.ts || Date.now()
        };
        migrated = true;
      }
    }
  } catch (_) {}

  try {
    const rawQ = localStorage.getItem(LEGACY_QUIZ_KEY);
    if (rawQ) {
      const q = JSON.parse(rawQ);
      if (Array.isArray(q.used)) {
        save.quizState.usedByBank.kaoyan = q.used.filter(w => typeof w === 'string');
      }
      if (Number.isFinite(q.elapsedMs)) {
        save.quizState.elapsedMs = Math.max(0, q.elapsedMs);
      }
      save.quizState.pending = Boolean(q.pending);
      migrated = true;
    }
  } catch (_) {}

  return { save: sanitizeSave(save), migrated };
}

export class GameStore {
  constructor() {
    this.data = createDefaultSave();
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        this.data = sanitizeSave(JSON.parse(raw));
        return this.data;
      }
    } catch (_) {}

    const { save, migrated } = migrateLegacyData();
    this.data = save;
    if (migrated) this.save();
    return this.data;
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch (err) {
      console.warn('[hexa] store save failed', err);
    }
  }

  exportBackupString() {
    const payload = {
      app: 'hexa-sort',
      exportedAt: new Date().toISOString(),
      data: this.data
    };
    return JSON.stringify(payload);
  }

  importBackupString(jsonStr) {
    const parsed = JSON.parse(String(jsonStr || '').trim());
    const raw = (parsed && parsed.app === 'hexa-sort' && parsed.data) ? parsed.data : parsed;
    if (!raw || typeof raw !== 'object' || (!raw.progress && !raw.settings)) {
      throw new Error('存档格式不正确');
    }
    this.data = sanitizeSave(raw);
    this.save();
    return this.data;
  }
}
