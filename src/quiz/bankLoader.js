// External Wordbank Lazy Loader & Custom Bank Parser

const FALLBACK_CET4 = [
  ['abandon', 'v. 放弃，遗弃'],
  ['abundant', 'adj. 丰富的，充裕的'],
  ['accelerate', 'v. 加速，促进'],
  ['accurate', 'adj. 准确的，精确的'],
  ['achieve', 'v. 达到，取得'],
  ['adapt', 'v. 适应，改编'],
  ['adequate', 'adj. 足够的，胜任的'],
  ['advocate', 'v. 提倡，拥护'],
  ['anticipate', 'v. 预期，期待'],
  ['appreciate', 'v. 欣赏，感激'],
  ['appropriate', 'adj. 恰当的，合适的'],
  ['authentic', 'adj. 真实的，正宗的'],
  ['breakthrough', 'n. 突破，重大进展'],
  ['capable', 'adj. 有能力的，能胜任的'],
  ['cautious', 'adj. 谨慎的，小心的'],
  ['comprehensive', 'adj. 全面的，综合的'],
  ['consistent', 'adj. 一致的，始终如一的'],
  ['crucial', 'adj. 至关重要的'],
  ['delicate', 'adj. 精致的，微妙的'],
  ['diligent', 'adj. 勤奋的，用功的']
];

export const DEFAULT_BANKS_META = [
  { id: 'cet4', name: '大学英语四级（CET-4）', shortName: 'CET-4 四级', path: './data/wordbanks/cet4.json', count: 5999 },
  { id: 'cet6', name: '大学英语六级（CET-6）', shortName: 'CET-6 六级', path: './data/wordbanks/cet6.json', count: 3405 },
  { id: 'ielts', name: '雅思词汇真经（IELTS）', shortName: '雅思真经', path: './data/wordbanks/ielts.json', count: 1769 },
  { id: 'kaoyan', name: '考研核心词汇', shortName: '考研核心', path: './data/wordbanks/kaoyan.json', count: 2600 }
];

const cache = new Map();
let manifestCache = null;

export async function loadBankManifest() {
  if (manifestCache) return manifestCache;
  try {
    const resp = await fetch('./data/wordbanks/manifest.json');
    if (resp.ok) {
      const json = await resp.json();
      if (Array.isArray(json.banks) && json.banks.length) {
        manifestCache = json.banks;
        return manifestCache;
      }
    }
  } catch (_) {}
  manifestCache = DEFAULT_BANKS_META;
  return manifestCache;
}

export async function loadWordBank(bankId, customBank = null) {
  if (bankId === 'custom') {
    const words = Array.isArray(customBank?.words) ? customBank.words : [];
    if (words.length >= 4) {
      return {
        id: 'custom',
        name: customBank.name || '自定义词库',
        shortName: customBank.name || '自定义',
        words
      };
    }
    // 自定义词库不足 4 词时回退到默认 CET-4
    bankId = 'cet4';
  }

  if (cache.has(bankId)) return cache.get(bankId);

  const banks = await loadBankManifest();
  const meta = banks.find(b => b.id === bankId) || banks[0] || DEFAULT_BANKS_META[0];

  try {
    const resp = await fetch(meta.path);
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data.words) && data.words.length >= 4) {
        const entry = {
          id: meta.id,
          name: data.name || meta.name,
          shortName: data.shortName || meta.shortName,
          words: data.words
        };
        cache.set(meta.id, entry);
        return entry;
      }
    }
  } catch (_) {}

  const fallback = {
    id: 'cet4',
    name: '大学英语四级（CET-4）',
    shortName: 'CET-4 四级',
    words: FALLBACK_CET4
  };
  return fallback;
}

/**
 * 解析用户自定义导入的词库（支持 JSON 数组或每行 "word|释义" / "word\t释义" / "word - 释义"）
 */
export function parseCustomWordText(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return [];

  // 1. 尝试 JSON 格式
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.words) ? parsed.words : []);
      const out = [];
      const seen = new Set();
      for (const item of list) {
        let w = '', g = '';
        if (Array.isArray(item) && item.length >= 2) {
          w = String(item[0] || '').trim();
          g = String(item[1] || '').trim();
        } else if (item && typeof item === 'object') {
          w = String(item.word || item.en || '').trim();
          g = String(item.gloss || item.cn || item.meaning || '').trim();
        }
        if (w && g && !seen.has(w.toLowerCase())) {
          seen.add(w.toLowerCase());
          out.push([w, g]);
        }
      }
      if (out.length) return out;
    } catch (_) {}
  }

  // 2. 逐行文本格式：word|释义 或 word\t释义 或 word - 释义
  const lines = text.split(/\r?\n/);
  const out = [];
  const seen = new Set();
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let parts = trimmed.split(/\s*[|\t]\s*/);
    if (parts.length < 2) parts = trimmed.split(/\s+[-–—:]\s+/);
    if (parts.length < 2) parts = trimmed.split(/\s*[,，]\s*/);
    if (parts.length >= 2) {
      const w = parts[0].trim();
      const g = parts.slice(1).join('，').trim();
      if (w && g && !seen.has(w.toLowerCase())) {
        seen.add(w.toLowerCase());
        out.push([w, g]);
      }
    }
  }
  return out;
}
