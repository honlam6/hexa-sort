// Core constants, palette, FSM phases & debug detection

export const COLORS = [
  { id: 'red',     symbol: '●', top: '#ff4365', topHi: '#ff7a92', side: '#b81a38', sideDark: '#8c1028' },
  { id: 'blue',    symbol: '▲', top: '#3f72ff', topHi: '#789eff', side: '#1c42b5', sideDark: '#122c82' },
  { id: 'green',   symbol: '■', top: '#24d970', topHi: '#6bf0a0', side: '#119147', sideDark: '#0a6932' },
  { id: 'purple',  symbol: '◆', top: '#9b3dff', topHi: '#c88aff', side: '#6518b5', sideDark: '#440c80' },
  { id: 'yellow',  symbol: '★', top: '#ffd629', topHi: '#ffea7a', side: '#c99400', sideDark: '#966c00' },
  { id: 'orange',  symbol: '✚', top: '#ff8a24', topHi: '#ffb36b', side: '#c45200', sideDark: '#8f3900' },
  { id: 'cyan',    symbol: '⬢', top: '#1ad8eb', topHi: '#75edf8', side: '#0b8c9c', sideDark: '#06626e' },
  // 高亮玫瑰粉：与紫色、红色拉开明显色相和明度差
  { id: 'rose',    symbol: '❖', top: '#ff75d8', topHi: '#ffb8ec', side: '#c7369d', sideDark: '#8f1f6e' }
];

export const HEX_DIRS = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
  { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }
];

export const ASPECT_Y = 0.84;
export const CLEAR_THRESHOLD = 10;

// 严格有限状态机阶段
export const PHASES = Object.freeze({
  IDLE: 'IDLE',
  DRAGGING: 'DRAGGING',
  RESOLVING: 'RESOLVING',
  BOOSTER_TARGET: 'BOOSTER_TARGET',
  RESCUE_PROMPT: 'RESCUE_PROMPT',
  QUIZ_LOCKED: 'QUIZ_LOCKED',
  WON: 'WON',
  LOST: 'LOST'
});

export const SOUND_META = {
  mahjong: { icon: '🀄', label: '麻将清脆风' },
  marimba: { icon: '🎵', label: '木质马林巴' },
  bubble:  { icon: '💧', label: '清透水滴风' },
  mute:    { icon: '🔇', label: '纯静音' }
};

export function isDebugEnvironment() {
  try {
    const host = window.location.hostname;
    const params = new URLSearchParams(window.location.search);
    if (params.get('debug') === '1' || params.get('dev') === '1') return true;
    return host === 'localhost' || host === '127.0.0.1' || host === '' || window.location.protocol === 'file:';
  } catch (_) {
    return false;
  }
}
