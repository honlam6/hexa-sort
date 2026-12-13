// Settings Modal Controller: Audio, Accessibility, Configurable Vocabulary Learning, Wrong-Word Notebook & Save Backup

import { loadBankManifest, parseCustomWordText } from '../quiz/bankLoader.js';

export function bindSettingsModal({
  store,
  sound,
  quizManager,
  onSettingsChanged,
  onPreviewQuiz,
  onImportComplete,
  showToast
}) {
  const modal = document.getElementById('modal-settings');
  const toggleHaptics = document.getElementById('set-haptics');
  const toggleColorblind = document.getElementById('set-colorblind');

  const toggleQuizEnabled = document.getElementById('set-quiz-enabled');
  const selectBank = document.getElementById('set-quiz-bank');
  const selectInterval = document.getElementById('set-quiz-interval');
  const inputCustomInterval = document.getElementById('set-quiz-interval-custom');
  const inputCount = document.getElementById('set-quiz-count');
  const toggleStrict = document.getElementById('set-quiz-strict');
  const toggleReward = document.getElementById('set-quiz-reward');
  const elQuizCountdown = document.getElementById('set-quiz-countdown');
  const elQuizDetailBox = document.getElementById('set-quiz-details');

  const customBankArea = document.getElementById('set-custom-bank-area');
  const inputCustomWords = document.getElementById('set-custom-words');
  const btnSaveCustomBank = document.getElementById('btn-save-custom-bank');
  const btnPreviewQuiz = document.getElementById('btn-preview-quiz');

  const elWrongList = document.getElementById('set-wrong-list');
  const elWrongCount = document.getElementById('set-wrong-count');
  const btnClearWrong = document.getElementById('btn-clear-wrong');

  const elStatsCleared = document.getElementById('stat-levels-cleared');
  const elStatsTiles = document.getElementById('stat-tiles-cleared');
  const elStatsCombo = document.getElementById('stat-best-combo');
  const elStatsWords = document.getElementById('stat-words-reviewed');

  const btnExportSave = document.getElementById('btn-export-save');
  const btnImportSave = document.getElementById('btn-import-save');
  const inputBackup = document.getElementById('set-backup-text');
  const btnClose = document.getElementById('btn-close-settings');

  let banksMeta = [];

  async function populateBanks() {
    banksMeta = await loadBankManifest();
    selectBank.innerHTML = '';
    for (const b of banksMeta) {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = `${b.shortName}（${b.count}词）`;
      selectBank.appendChild(opt);
    }
    const customCount = store.data.quizState.customBank.words.length;
    const customOpt = document.createElement('option');
    customOpt.value = 'custom';
    customOpt.textContent = customCount > 0
      ? `自定义词库（${customCount}词）`
      : '自定义词库（待导入）';
    selectBank.appendChild(customOpt);
    selectBank.value = store.data.settings.quiz.bankId || 'cet4';
  }

  function renderWrongWords() {
    const list = store.data.quizState.wrongWords || [];
    elWrongCount.textContent = `${list.length} 词`;
    elWrongList.innerHTML = '';
    if (!list.length) {
      elWrongList.innerHTML = '<div style="font-size:12px;color:rgba(255,255,255,0.55);padding:6px 2px;">暂无错题，继续保持！</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    for (const item of list.slice(0, 40)) {
      const row = document.createElement('div');
      row.className = 'wrong-item';
      const w = document.createElement('span');
      w.className = 'wrong-word';
      w.textContent = item.word;
      const g = document.createElement('span');
      g.className = 'wrong-gloss';
      g.textContent = item.gloss;
      row.appendChild(w);
      row.appendChild(g);
      frag.appendChild(row);
    }
    elWrongList.appendChild(frag);
  }

  const supportsVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  function syncUI() {
    const s = store.data.settings;
    const q = s.quiz;
    const st = store.data.stats;

    toggleHaptics.classList.toggle('on', supportsVibrate && s.haptics);
    toggleHaptics.style.opacity = supportsVibrate ? '1' : '0.45';
    const hapticsDesc = toggleHaptics.parentElement?.querySelector('.setting-row-desc');
    if (hapticsDesc) {
      hapticsDesc.textContent = supportsVibrate
        ? '落子、消除与解锁时轻微震动'
        : '当前浏览器不支持网页震动（iPhone Safari 系统限制，安卓端可用）';
    }
    toggleColorblind.classList.toggle('on', s.colorblindMode);

    toggleQuizEnabled.classList.toggle('on', q.enabled);
    elQuizDetailBox.style.opacity = q.enabled ? '1' : '0.45';
    elQuizDetailBox.style.pointerEvents = q.enabled ? 'auto' : 'none';

    const presets = ['10', '15', '30', '45', '60'];
    const curMin = String(q.intervalMinutes);
    if (presets.includes(curMin)) {
      selectInterval.value = curMin;
      inputCustomInterval.style.display = 'none';
    } else {
      selectInterval.value = 'custom';
      inputCustomInterval.style.display = 'inline-block';
      inputCustomInterval.value = curMin;
    }

    inputCount.value = String(q.questionCount);
    toggleStrict.classList.toggle('on', q.strictMode);
    toggleReward.classList.toggle('on', q.rewardOnFinish);

    if (q.enabled) {
      const remMin = Math.ceil(quizManager.getRemainingMs() / 60000);
      elQuizCountdown.textContent = `距离下次单词小测约 ${remMin} 分钟`;
    } else {
      elQuizCountdown.textContent = '已关闭定时抽查，随时可重新开启';
    }

    customBankArea.style.display = q.bankId === 'custom' ? 'block' : 'none';

    elStatsCleared.textContent = String(st.levelsCleared);
    elStatsTiles.textContent = String(st.totalTilesCleared);
    elStatsCombo.textContent = `${st.bestCombo}x`;
    elStatsWords.textContent = `${st.wordsCorrect}/${st.wordsReviewed}`;

    renderWrongWords();
  }

  async function open() {
    await populateBanks();
    syncUI();
    modal.classList.add('open');
  }

  function close() {
    modal.classList.remove('open');
  }

  toggleHaptics.addEventListener('click', () => {
    if (!supportsVibrate) {
      showToast('iPhone 浏览器受 Safari 系统限制不支持网页震动');
      return;
    }
    store.data.settings.haptics = !store.data.settings.haptics;
    sound.haptics = store.data.settings.haptics;
    store.save();
    syncUI();
  });

  toggleColorblind.addEventListener('click', () => {
    store.data.settings.colorblindMode = !store.data.settings.colorblindMode;
    store.save();
    syncUI();
    onSettingsChanged();
    showToast(store.data.settings.colorblindMode ? '已开启色弱图案辅助' : '已关闭色弱图案辅助');
  });

  toggleQuizEnabled.addEventListener('click', () => {
    store.data.settings.quiz.enabled = !store.data.settings.quiz.enabled;
    store.save();
    syncUI();
    showToast(store.data.settings.quiz.enabled ? '已开启定时记单词' : '已关闭定时记单词');
  });

  selectBank.addEventListener('change', async () => {
    const val = selectBank.value;
    store.data.settings.quiz.bankId = val;
    quizManager.currentBank = null;
    store.save();
    syncUI();
    if (val !== 'custom') {
      const b = await quizManager.ensureBankLoaded();
      showToast(`已切换词库：${b.shortName}`);
    } else {
      showToast('请在下方粘贴或导入自定义词库');
    }
  });

  selectInterval.addEventListener('change', () => {
    if (selectInterval.value === 'custom') {
      inputCustomInterval.style.display = 'inline-block';
      inputCustomInterval.value = String(store.data.settings.quiz.intervalMinutes);
      inputCustomInterval.focus();
      return;
    }
    inputCustomInterval.style.display = 'none';
    store.data.settings.quiz.intervalMinutes = Number(selectInterval.value) || 15;
    store.save();
    syncUI();
    showToast(`已设为每 ${store.data.settings.quiz.intervalMinutes} 分钟提醒一次`);
  });

  inputCustomInterval.addEventListener('change', () => {
    const mins = Math.max(1, Math.min(180, Math.round(Number(inputCustomInterval.value) || 30)));
    store.data.settings.quiz.intervalMinutes = mins;
    inputCustomInterval.value = String(mins);
    store.save();
    syncUI();
    showToast(`已设为每 ${mins} 分钟提醒一次`);
  });

  inputCount.addEventListener('change', () => {
    const cnt = Math.max(1, Math.min(10, Math.round(Number(inputCount.value) || 3)));
    store.data.settings.quiz.questionCount = cnt;
    inputCount.value = String(cnt);
    store.save();
    syncUI();
    showToast(`每次将抽查 ${cnt} 个单词`);
  });

  toggleStrict.addEventListener('click', () => {
    store.data.settings.quiz.strictMode = !store.data.settings.quiz.strictMode;
    store.save();
    syncUI();
    showToast(store.data.settings.quiz.strictMode ? '已切换：必须答对解锁' : '已切换：友好学习模式');
  });

  toggleReward.addEventListener('click', () => {
    store.data.settings.quiz.rewardOnFinish = !store.data.settings.quiz.rewardOnFinish;
    store.save();
    syncUI();
  });

  btnSaveCustomBank.addEventListener('click', async () => {
    const parsed = parseCustomWordText(inputCustomWords.value);
    if (parsed.length < 4) {
      showToast('至少需要 4 个有效词条（格式：word|释义）');
      return;
    }
    store.data.quizState.customBank.words = parsed;
    store.data.settings.quiz.bankId = 'custom';
    quizManager.currentBank = null;
    store.save();
    await populateBanks();
    syncUI();
    showToast(`已导入 ${parsed.length} 个自定义单词！`);
  });

  btnPreviewQuiz.addEventListener('click', () => {
    close();
    onPreviewQuiz();
  });

  btnClearWrong.addEventListener('click', () => {
    store.data.quizState.wrongWords = [];
    store.save();
    renderWrongWords();
    showToast('错题本已清空');
  });

  btnExportSave.addEventListener('click', async () => {
    const str = store.exportBackupString();
    inputBackup.value = str;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(str);
        showToast('存档备份码已复制到剪贴板');
        return;
      }
    } catch (_) {}
    inputBackup.select();
    showToast('已生成备份码，请手动复制保存');
  });

  btnImportSave.addEventListener('click', () => {
    const raw = inputBackup.value.trim();
    if (!raw) {
      showToast('请先粘贴存档备份码');
      return;
    }
    try {
      store.importBackupString(raw);
      syncUI();
      close();
      onImportComplete();
      showToast('存档恢复成功！');
    } catch (err) {
      showToast('导入失败：' + (err.message || '格式无效'));
    }
  });

  btnClose.addEventListener('click', close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });

  return { open, close, syncUI };
}
