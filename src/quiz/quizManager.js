// Configurable Vocabulary Learning & Anti-Addiction Manager

import { loadWordBank } from './bankLoader.js';

const POS_PREFIX_RE = /^((?:[a-z]+\.)(?:\/[a-z]+\.)*)\s+/i;

export function parseGloss(text) {
  const raw = String(text || '').trim();
  const m = raw.match(POS_PREFIX_RE);
  if (m) {
    return { pos: m[1].toLowerCase(), meaning: raw.slice(m[0].length).trim() };
  }
  return { pos: '', meaning: raw };
}

export function extractPrimaryPos(text) {
  const { pos } = parseGloss(text);
  if (!pos) return '';
  return pos.split('/')[0];
}

export function normalizeGloss(text) {
  const { meaning } = parseGloss(text);
  return meaning
    .replace(/[a-z]+\./gi, '')
    .replace(/[，。、；;（）()·\s]/g, '');
}

// 过滤语义高度重叠的干扰项，防止出现“多选正确”
export function glossTooSimilar(a, b) {
  const A = new Set(normalizeGloss(a));
  const B = new Set(normalizeGloss(b));
  if (!A.size || !B.size) return false;
  let hit = 0;
  for (const ch of A) if (B.has(ch)) hit++;
  return hit / Math.min(A.size, B.size) >= 0.5;
}

export function buildQuestionFromBank(words, usedSet, wrongWords = []) {
  if (!Array.isArray(words) || words.length < 4) return null;

  let answer = null;
  // 28% 概率优先复习错题本中存在于当前词库的词
  const wrongCandidates = wrongWords
    .filter(w => !usedSet.has(w.word))
    .map(w => words.find(item => item[0] === w.word))
    .filter(Boolean);

  if (wrongCandidates.length > 0 && Math.random() < 0.28) {
    answer = wrongCandidates[Math.floor(Math.random() * wrongCandidates.length)];
  } else {
    let pool = words.filter(item => !usedSet.has(item[0]));
    if (!pool.length) {
      usedSet.clear();
      pool = words.slice();
    }
    answer = pool[Math.floor(Math.random() * pool.length)];
  }

  usedSet.add(answer[0]);

  const ansPos = extractPrimaryPos(answer[1]);
  const options = [{ text: answer[1], correct: true }];

  // 优先抽取同词性干扰项，避免仅凭词性就能直接猜出答案
  let guard = 0;
  while (options.length < 4 && guard++ < 600) {
    const cand = words[Math.floor(Math.random() * words.length)];
    if (cand[0] === answer[0]) continue;
    if (options.some(o => o.text === cand[1])) continue;
    if (ansPos && guard < 360 && extractPrimaryPos(cand[1]) !== ansPos) continue;
    if (glossTooSimilar(cand[1], answer[1])) continue;
    options.push({ text: cand[1], correct: false });
  }

  // 极端小词库兜底
  if (options.length < 4) {
    for (const cand of words) {
      if (options.length >= 4) break;
      if (cand[0] !== answer[0] && !options.some(o => o.text === cand[1])) {
        options.push({ text: cand[1], correct: false });
      }
    }
  }

  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }

  return { word: answer[0], gloss: answer[1], options };
}

export class QuizManager {
  constructor(store, hooks = {}) {
    this.store = store;
    this.hooks = hooks; // { onLock, onUnlock, onReward, onToast }
    this.active = false;
    this.currentBank = null;
    this.currentQuestion = null;
    this.roundCorrectCount = 0;
    this.roundTarget = 3;
    this.lastWallAt = 0;
    this.lastSaveAt = 0;
    this.isPreviewRound = false;
  }

  get config() {
    return this.store.data.settings.quiz;
  }

  get quizState() {
    return this.store.data.quizState;
  }

  getIntervalMs() {
    return Math.max(1, this.config.intervalMinutes) * 60 * 1000;
  }

  getRemainingMs() {
    if (!this.config.enabled) return Infinity;
    return Math.max(0, this.getIntervalMs() - this.quizState.elapsedMs);
  }

  getUsedSet(bankId) {
    const arr = this.quizState.usedByBank[bankId] || [];
    return new Set(arr);
  }

  saveUsedSet(bankId, set) {
    this.quizState.usedByBank[bankId] = Array.from(set).slice(-3000);
  }

  recordWrong(word, gloss, bankId) {
    const list = this.quizState.wrongWords;
    const existing = list.find(item => item.word === word);
    if (existing) {
      existing.misses = (existing.misses || 1) + 1;
      existing.gloss = gloss;
    } else {
      list.unshift({ word, gloss, bankId, misses: 1 });
      if (list.length > 150) list.pop();
    }
  }

  removeWrong(word) {
    const idx = this.quizState.wrongWords.findIndex(item => item.word === word);
    if (idx !== -1) this.quizState.wrongWords.splice(idx, 1);
  }

  async ensureBankLoaded() {
    const bankId = this.config.bankId || 'cet4';
    if (!this.currentBank || this.currentBank.id !== bankId) {
      this.currentBank = await loadWordBank(bankId, this.quizState.customBank);
    }
    return this.currentBank;
  }

  async startRound({ isPreview = false } = {}) {
    if (this.active) return;
    this.active = true;
    this.isPreviewRound = isPreview;
    this.roundTarget = Math.max(1, Math.min(10, this.config.questionCount || 3));
    if (!this.quizState.pending || isPreview) {
      this.quizState.completedInRound = 0;
    }
    this.roundCorrectCount = 0;

    if (!isPreview) {
      this.quizState.pending = true;
      this.quizState.elapsedMs = 0;
      this.store.save();
    }

    await this.ensureBankLoaded();
    if (this.hooks.onLock) this.hooks.onLock();
    return this.nextQuestion();
  }

  nextQuestion() {
    if (!this.currentBank) return null;
    const used = this.getUsedSet(this.currentBank.id);
    const q = buildQuestionFromBank(this.currentBank.words, used, this.quizState.wrongWords);
    this.saveUsedSet(this.currentBank.id, used);
    this.currentQuestion = q;
    return {
      question: q,
      bankName: this.currentBank.shortName || this.currentBank.name,
      currentIndex: this.quizState.completedInRound + 1,
      total: this.roundTarget,
      strictMode: this.config.strictMode
    };
  }

  submitAnswer(option) {
    if (!this.active || !this.currentQuestion) return null;
    const q = this.currentQuestion;
    this.store.data.stats.wordsReviewed++;

    let advance = false;
    if (option.correct) {
      this.store.data.stats.wordsCorrect++;
      this.roundCorrectCount++;
      this.removeWrong(q.word);
      advance = true;
    } else {
      this.recordWrong(q.word, q.gloss, this.currentBank?.id || 'cet4');
      // 友好模式：答错展示正确答案并记入错题本，仍算完成当前这题（不刁难人）
      // 严格模式：答错换题重答，直到答对满 N 题
      advance = !this.config.strictMode;
    }

    if (advance) {
      this.quizState.completedInRound++;
    }
    this.store.save();

    const finished = this.quizState.completedInRound >= this.roundTarget;
    return {
      correct: option.correct,
      correctText: q.gloss,
      finished,
      completed: this.quizState.completedInRound,
      total: this.roundTarget
    };
  }

  finishRound() {
    const wasPreview = this.isPreviewRound;
    this.active = false;
    this.isPreviewRound = false;
    this.quizState.pending = false;
    this.quizState.completedInRound = 0;
    this.quizState.elapsedMs = 0;
    this.currentQuestion = null;
    this.store.save();

    if (this.hooks.onUnlock) this.hooks.onUnlock();
    if (!wasPreview && this.config.rewardOnFinish && this.hooks.onReward) {
      this.hooks.onReward(this.roundCorrectCount, this.roundTarget);
    } else if (this.hooks.onToast) {
      this.hooks.onToast(`已完成 ${this.roundTarget} 个单词学习，继续畅玩！`);
    }
  }

  tick(now) {
    if (this.lastWallAt === 0) this.lastWallAt = now;
    const delta = now - this.lastWallAt;
    this.lastWallAt = now;

    if (!this.config.enabled || this.active || document.hidden) return false;
    if (delta <= 0 || delta > 3000) return false;

    this.quizState.elapsedMs += delta;
    const intervalMs = this.getIntervalMs();
    if (this.quizState.elapsedMs >= intervalMs) {
      this.quizState.elapsedMs = intervalMs;
      this.store.save();
      return true; // 通知外部触发答题弹窗
    }
    if (now - this.lastSaveAt > 5000) {
      this.lastSaveAt = now;
      this.store.save();
    }
    return false;
  }
}
