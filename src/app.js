/**
 * 女子長距離選手向け RAMP ウォームアップアプリ UI コントローラー
 */
(function () {
  'use strict';

  const { Exercises, Generator, Storage, Timer, Sync } = window.WarmupApp;
  const Pin = window.WarmupApp.Pin || null;

  const state = {
    activeTab: 'checkin',
    athleteCode: null,
    athleteFromUrl: false,
    pinLock: null,
    form: {
      fatigue: 3,
      painSites: ['none'],
      painLevel: 0,
      sleepHours: 7.5,
      sleepQuality: 'normal',
      restingHr: '',
      menstrualStatus: 'normal',
      anemiaSign: 'none',
      purpose: 'jog',
      availableMinutes: 15
    },
    currentProgram: null,
    checkedIds: new Set(),
    completionChecked: false,
    notifiedCurrentProgram: false,
    savedCurrentProgram: false,
    isSubmitting: false,
    lastSyncResult: null,
    soundEnabled: Storage.getSoundEnabled()
  };

  let toastTimerId = null;

  const timerManager = new Timer.ExerciseTimerManager({
    soundEnabled: state.soundEnabled,
    onUpdate: (id, timerState) => updateExerciseTimerUI(id, timerState),
    onFinish: (id) => {
      if (!state.checkedIds.has(id)) {
        state.checkedIds.add(id);
        updateExerciseCheckUI(id);
        updateProgressUI();
      }
      const ex = state.currentProgram?.items.find((item) => item.id === id);
      showToast(ex ? `「${ex.name}」完了！チェックを入れました` : 'タイマーが終了しました');
    }
  });

  // DOM 参照
  const dom = {};

  function init() {
    const urlAthleteCode = Sync.parseAthleteCodeFromSearch(window.location.search);
    state.athleteCode = urlAthleteCode;
    state.athleteFromUrl = Boolean(urlAthleteCode);

    // PINゲートの固定状態（セッション内に解除済みの場合）。選手PINで固定されている
    // 場合は、URLパラメータ ?a= よりPIN側を優先する
    state.pinLock = Pin && typeof Pin.getLock === 'function' ? Pin.getLock() : null;
    if (isAthleteLocked()) {
      state.athleteCode = state.pinLock.athleteCode;
    }
    // PIN入力で解除されたら、その場で固定状態を反映する
    document.addEventListener('pin-unlock', (event) => {
      applyPinLock(event.detail);
    });

    cacheDom();
    renderTodayDate();
    renderPainSiteChips();
    updateSoundButtonUI();
    updateBaselineHrHint();
    bindFormEvents();
    bindNavEvents();
    bindProgramEvents();
    bindHistoryEvents();
    syncAthleteUI();
    syncFormUI();
    updatePendingQueueUI();
    renderHistory();

    // 次回起動時の自動再送
    flushQueueAndNotify(false);
    window.addEventListener('online', () => {
      flushQueueAndNotify(false);
    });
  }

  function cacheDom() {
    dom.todayDateLabel = document.getElementById('todayDateLabel');
    dom.headerAthleteBadge = document.getElementById('headerAthleteBadge');
    dom.soundToggleBtn = document.getElementById('soundToggleBtn');
    dom.soundIcon = document.getElementById('soundIcon');
    dom.soundText = document.getElementById('soundText');

    // Views
    dom.views = {
      checkin: document.getElementById('view-checkin'),
      program: document.getElementById('view-program'),
      history: document.getElementById('view-history')
    };
    dom.navButtons = Array.from(document.querySelectorAll('.nav-btn'));
    dom.programReadyDot = document.getElementById('programReadyDot');

    // Athlete selector
    dom.athleteSelectorCard = document.getElementById('athleteSelectorCard');
    dom.athleteSelectHint = document.getElementById('athleteSelectHint');
    dom.athleteCodeGroup = document.getElementById('athleteCodeGroup');

    // Checkin form
    dom.checkinForm = document.getElementById('checkinForm');
    dom.fatigueRange = document.getElementById('fatigueRange');
    dom.fatigueValueBadge = document.getElementById('fatigueValueBadge');
    dom.fatigueLevelTag = document.getElementById('fatigueLevelTag');
    dom.fatigueRuleHint = document.getElementById('fatigueRuleHint');

    dom.painSiteGrid = document.getElementById('painSiteGrid');
    dom.painLevelPanel = document.getElementById('painLevelPanel');
    dom.painLevelRange = document.getElementById('painLevelRange');
    dom.painLevelBadge = document.getElementById('painLevelBadge');
    dom.painLevelTag = document.getElementById('painLevelTag');
    dom.painRuleHint = document.getElementById('painRuleHint');

    dom.sleepHoursInput = document.getElementById('sleepHoursInput');
    dom.sleepHoursBadge = document.getElementById('sleepHoursBadge');
    dom.sleepMinusBtn = document.getElementById('sleepMinusBtn');
    dom.sleepPlusBtn = document.getElementById('sleepPlusBtn');
    dom.sleepPresets = Array.from(document.querySelectorAll('[data-sleep-preset]'));
    dom.sleepQualityGroup = document.getElementById('sleepQualityGroup');
    dom.sleepQualityHint = document.getElementById('sleepQualityHint');

    dom.restingHrInput = document.getElementById('restingHrInput');
    dom.hrMinusBtn = document.getElementById('hrMinusBtn');
    dom.hrPlusBtn = document.getElementById('hrPlusBtn');
    dom.baselineHrLabel = document.getElementById('baselineHrLabel');

    dom.menstrualGroup = document.getElementById('menstrualGroup');
    dom.anemiaGroup = document.getElementById('anemiaGroup');
    dom.purposeGroup = document.getElementById('purposeGroup');
    dom.timeGroup = document.getElementById('timeGroup');
    dom.raceTimeNote = document.getElementById('raceTimeNote');

    // Program view
    dom.programEmptyState = document.getElementById('programEmptyState');
    dom.programContent = document.getElementById('programContent');
    dom.goToCheckinBtn = document.getElementById('goToCheckinBtn');
    dom.staffConsultBanner = document.getElementById('staffConsultBanner');
    dom.staffBannerMsg = document.getElementById('staffBannerMsg');
    dom.staffNoticeList = document.getElementById('staffNoticeList');
    dom.summaryPurposePill = document.getElementById('summaryPurposePill');
    dom.summaryIntensityPill = document.getElementById('summaryIntensityPill');
    dom.summaryTotalTime = document.getElementById('summaryTotalTime');
    dom.summaryFlags = document.getElementById('summaryFlags');
    dom.progressCountText = document.getElementById('progressCountText');
    dom.progressTrack = document.getElementById('progressTrack');
    dom.progressFill = document.getElementById('progressFill');
    dom.reasonsList = document.getElementById('reasonsList');
    dom.rampListContainer = document.getElementById('rampListContainer');
    dom.finishAthletePill = document.getElementById('finishAthletePill');
    dom.finishAthletePicker = document.getElementById('finishAthletePicker');
    dom.finishAthleteCodeGroup = document.getElementById('finishAthleteCodeGroup');
    dom.sessionMemoInput = document.getElementById('sessionMemoInput');
    dom.completionCheckBox = document.getElementById('completionCheckBox');
    dom.completionCheckbox = document.getElementById('completionCheckbox');
    dom.completionCheckSub = document.getElementById('completionCheckSub');
    dom.saveHistoryBtn = document.getElementById('saveHistoryBtn');
    dom.syncStatusNote = document.getElementById('syncStatusNote');
    dom.editConditionBtn = document.getElementById('editConditionBtn');

    // History view
    dom.historyCountLabel = document.getElementById('historyCountLabel');
    dom.clearHistoryBtn = document.getElementById('clearHistoryBtn');
    dom.pendingQueueBanner = document.getElementById('pendingQueueBanner');
    dom.pendingQueueText = document.getElementById('pendingQueueText');
    dom.retryPendingBtn = document.getElementById('retryPendingBtn');
    dom.historyEmptyState = document.getElementById('historyEmptyState');
    dom.historyList = document.getElementById('historyList');

    // Toast
    dom.toast = document.getElementById('toast');
  }

  function renderTodayDate() {
    const now = new Date();
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
    const label = `${now.getMonth() + 1}月${now.getDate()}日（${weekdays[now.getDay()]}）`;
    dom.todayDateLabel.textContent = label;
  }

  function updateBaselineHrHint() {
    const baseline = Storage.getBaselineRestingHr();
    if (baseline !== null) {
      dom.baselineHrLabel.textContent = `最近の平均: ${baseline} 拍/分`;
    } else {
      dom.baselineHrLabel.textContent = '任意（未計測も可）';
    }
  }

  function updateSoundButtonUI() {
    dom.soundToggleBtn.setAttribute('aria-pressed', String(state.soundEnabled));
    dom.soundIcon.textContent = state.soundEnabled ? '🔊' : '🔇';
    dom.soundText.textContent = state.soundEnabled ? '音オン' : '音オフ';
  }

  function renderPainSiteChips() {
    dom.painSiteGrid.innerHTML = '';
    Exercises.PAIN_SITES.forEach((site) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-chip';
      btn.dataset.site = site.id;
      btn.textContent = site.label;
      btn.addEventListener('click', () => handlePainSiteToggle(site.id));
      dom.painSiteGrid.appendChild(btn);
    });
  }

  function handlePainSiteToggle(siteId) {
    if (siteId === 'none') {
      state.form.painSites = ['none'];
      state.form.painLevel = 0;
    } else {
      const current = state.form.painSites.filter((id) => id !== 'none');
      const exists = current.includes(siteId);
      const next = exists ? current.filter((id) => id !== siteId) : current.concat(siteId);
      if (next.length === 0) {
        state.form.painSites = ['none'];
        state.form.painLevel = 0;
      } else {
        state.form.painSites = next;
        if (state.form.painLevel === 0 && !exists) {
          state.form.painLevel = 3;
        }
      }
    }
    syncFormUI();
  }

  function bindFormEvents() {
    dom.soundToggleBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      Storage.setSoundEnabled(state.soundEnabled);
      timerManager.setSoundEnabled(state.soundEnabled);
      updateSoundButtonUI();
      showToast(state.soundEnabled ? 'タイマー音をオンにしました' : 'タイマー音をオフにしました');
    });

    // スライダーの +/- ボタン
    document.querySelectorAll('[data-step-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.stepTarget;
        const delta = Number(btn.dataset.stepDelta);
        const input = document.getElementById(targetId);
        if (!input) return;
        const min = Number(input.min);
        const max = Number(input.max);
        const nextVal = Math.min(max, Math.max(min, Number(input.value) + delta));
        input.value = String(nextVal);
        if (targetId === 'fatigueRange') {
          state.form.fatigue = nextVal;
        } else if (targetId === 'painLevelRange') {
          state.form.painLevel = nextVal;
        }
        syncFormUI();
      });
    });

    dom.fatigueRange.addEventListener('input', (e) => {
      state.form.fatigue = Number(e.target.value);
      syncFormUI();
    });

    dom.painLevelRange.addEventListener('input', (e) => {
      state.form.painLevel = Number(e.target.value);
      syncFormUI();
    });

    // 睡眠時間
    dom.sleepMinusBtn.addEventListener('click', () => {
      state.form.sleepHours = Math.max(2, Math.round((state.form.sleepHours - 0.5) * 10) / 10);
      syncFormUI();
    });
    dom.sleepPlusBtn.addEventListener('click', () => {
      state.form.sleepHours = Math.min(14, Math.round((state.form.sleepHours + 0.5) * 10) / 10);
      syncFormUI();
    });
    dom.sleepHoursInput.addEventListener('change', (e) => {
      const val = parseFloat(e.target.value);
      if (!Number.isNaN(val)) {
        state.form.sleepHours = Math.min(14, Math.max(2, Math.round(val * 2) / 2));
      }
      syncFormUI();
    });
    dom.sleepPresets.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.form.sleepHours = Number(btn.dataset.sleepPreset);
        syncFormUI();
      });
    });

    // 安静時心拍数
    dom.hrMinusBtn.addEventListener('click', () => {
      const current = state.form.restingHr === '' ? 50 : Number(state.form.restingHr);
      state.form.restingHr = String(Math.max(30, current - 1));
      syncFormUI();
    });
    dom.hrPlusBtn.addEventListener('click', () => {
      const current = state.form.restingHr === '' ? 50 : Number(state.form.restingHr);
      state.form.restingHr = String(Math.min(130, current + 1));
      syncFormUI();
    });
    dom.restingHrInput.addEventListener('input', (e) => {
      state.form.restingHr = e.target.value.trim();
    });

    // ラジオグループ共通バインド
    bindRadioGroup(dom.athleteCodeGroup, (val) => {
      if (isAthleteLocked() && Sync.normalizeAthleteCode(val) !== state.pinLock.athleteCode) return;
      state.athleteCode = Sync.normalizeAthleteCode(val);
      syncAthleteUI();
      updateSaveButtonUI();
      notifyGeneratedProgramIfReady();
    });
    bindRadioGroup(dom.finishAthleteCodeGroup, (val) => {
      if (isAthleteLocked() && Sync.normalizeAthleteCode(val) !== state.pinLock.athleteCode) return;
      state.athleteCode = Sync.normalizeAthleteCode(val);
      syncAthleteUI();
      updateSaveButtonUI();
      notifyGeneratedProgramIfReady();
    });
    bindRadioGroup(dom.sleepQualityGroup, (val) => {
      state.form.sleepQuality = val;
      syncFormUI();
    });
    bindRadioGroup(dom.menstrualGroup, (val) => {
      state.form.menstrualStatus = val;
      syncFormUI();
    });
    bindRadioGroup(dom.anemiaGroup, (val) => {
      state.form.anemiaSign = val;
      syncFormUI();
    });
    bindRadioGroup(dom.purposeGroup, (val) => {
      state.form.purpose = val;
      syncFormUI();
    });
    bindRadioGroup(dom.timeGroup, (val) => {
      state.form.availableMinutes = Number(val);
      syncFormUI();
    });

    // プログラム生成送信
    dom.checkinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      handleGenerateProgram();
    });
  }

  function bindRadioGroup(container, onSelect) {
    container.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-value]');
      if (!btn) return;
      onSelect(btn.dataset.value);
    });
  }

  function updateRadioGroupUI(container, selectedVal) {
    container.querySelectorAll('button[data-value]').forEach((btn) => {
      const isSelected = btn.dataset.value === String(selectedVal);
      btn.classList.toggle('is-selected', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
    });
  }

  /** 選手PINで本人に固定されているかどうか */
  function isAthleteLocked() {
    return Boolean(state.pinLock && state.pinLock.mode === 'athlete' && state.pinLock.athleteCode);
  }

  /** PINゲート解除時に固定状態を反映する（選手PINなら本人のコードに固定） */
  function applyPinLock(lock) {
    state.pinLock = lock || null;
    if (isAthleteLocked()) {
      state.athleteCode = state.pinLock.athleteCode;
    }
    syncAthleteUI();
    updateSaveButtonUI();
    renderHistory();
  }

  /** 選手固定中は、自分のチップ以外を選べないようにする */
  function applyAthleteChipLock(container) {
    if (!container) return;
    const lockedCode = isAthleteLocked() ? state.pinLock.athleteCode : null;
    container.querySelectorAll('button[data-value]').forEach((btn) => {
      const isOwn = Boolean(lockedCode) && btn.dataset.value === lockedCode;
      btn.disabled = Boolean(lockedCode) && !isOwn;
      btn.classList.toggle('is-locked-own', isOwn);
      if (lockedCode && !isOwn) {
        btn.setAttribute('aria-disabled', 'true');
      } else {
        btn.removeAttribute('aria-disabled');
      }
    });
  }

  function syncAthleteUI() {
    const code = state.athleteCode;

    // ヘッダー表示
    if (code) {
      dom.headerAthleteBadge.textContent = `選手：${code}`;
      dom.headerAthleteBadge.classList.remove('is-unset');
    } else {
      dom.headerAthleteBadge.textContent = '選手：未選択';
      dom.headerAthleteBadge.classList.add('is-unset');
    }

    // URLパラメータ ?a=H001〜H010 がある場合は選択UIを非表示、ない場合は表示
    dom.athleteSelectorCard.hidden = state.athleteFromUrl;
    if (!state.athleteFromUrl) {
      updateRadioGroupUI(dom.athleteCodeGroup, code || '');
      dom.athleteSelectHint.textContent = isAthleteLocked()
        ? `選択中：${code}（PINで固定されています）`
        : code
          ? `選択中：${code}`
          : '自分のコードを選択';
    }
    applyAthleteChipLock(dom.athleteCodeGroup);

    // 実施記録カード側の表示とフォールバック選択UI
    if (code) {
      dom.finishAthletePill.textContent = `選手：${code}`;
      dom.finishAthletePill.classList.remove('is-unset');
    } else {
      dom.finishAthletePill.textContent = '選手：未選択';
      dom.finishAthletePill.classList.add('is-unset');
    }
    dom.finishAthletePicker.hidden = state.athleteFromUrl || Boolean(code);
    updateRadioGroupUI(dom.finishAthleteCodeGroup, code || '');
    applyAthleteChipLock(dom.finishAthleteCodeGroup);
  }

  function syncFormUI() {
    // 疲労感
    const f = state.form.fatigue;
    dom.fatigueRange.value = String(f);
    dom.fatigueValueBadge.textContent = `${f} / 10`;
    dom.fatigueValueBadge.classList.toggle('value-badge--warn', f >= 7);
    dom.fatigueLevelTag.textContent = getFatigueLabel(f);
    dom.fatigueRuleHint.hidden = f < 7;
    dom.fatigueRuleHint.classList.toggle('field-hint--warn', f >= 7);

    // 痛み部位
    const hasPain = state.form.painSites.some((s) => s !== 'none');
    dom.painSiteGrid.querySelectorAll('button[data-site]').forEach((btn) => {
      const site = btn.dataset.site;
      const selected = state.form.painSites.includes(site);
      btn.classList.toggle('is-selected', selected && site === 'none');
      btn.classList.toggle('is-pain-selected', selected && site !== 'none');
      btn.setAttribute('aria-pressed', String(selected));
    });

    dom.painLevelPanel.hidden = !hasPain;
    if (hasPain) {
      const p = state.form.painLevel;
      dom.painLevelRange.value = String(p);
      dom.painLevelBadge.textContent = `${p} / 10`;
      dom.painLevelTag.textContent = getPainLabel(p);
      if (p >= 5) {
        dom.painRuleHint.textContent =
          '※ 痛み5以上のため、該当部位のモビリティを先頭に置き、跳躍系を除外して全体を軽めに調整します。無理をせずスタッフに相談してください。';
        dom.painRuleHint.classList.add('field-hint--warn');
      } else {
        dom.painRuleHint.textContent =
          '選んだ部位のモビリティ種目を、プログラムの先頭に配置します。';
        dom.painRuleHint.classList.remove('field-hint--warn');
      }
    }

    // 睡眠
    dom.sleepHoursInput.value = String(state.form.sleepHours);
    dom.sleepHoursBadge.textContent = `${state.form.sleepHours} 時間`;
    dom.sleepPresets.forEach((btn) => {
      btn.classList.toggle('is-selected', Number(btn.dataset.sleepPreset) === state.form.sleepHours);
    });
    updateRadioGroupUI(dom.sleepQualityGroup, state.form.sleepQuality);
    dom.sleepQualityHint.hidden = state.form.sleepQuality !== 'bad';
    dom.sleepQualityHint.classList.toggle('field-hint--warn', state.form.sleepQuality === 'bad');

    // 安静時心拍数
    dom.restingHrInput.value = state.form.restingHr;

    // 月経・貧血・目的・時間
    updateRadioGroupUI(dom.menstrualGroup, state.form.menstrualStatus);
    updateRadioGroupUI(dom.anemiaGroup, state.form.anemiaSign);
    updateRadioGroupUI(dom.purposeGroup, state.form.purpose);
    updateRadioGroupUI(dom.timeGroup, state.form.availableMinutes);
    dom.raceTimeNote.hidden = state.form.purpose !== 'race';
  }

  function getFatigueLabel(val) {
    if (val <= 2) return '軽快';
    if (val <= 4) return 'ほどよい';
    if (val <= 6) return 'やや疲れ';
    if (val <= 8) return 'かなり疲れ';
    return '強い疲労';
  }

  function getPainLabel(val) {
    if (val === 0) return '違和感程度';
    if (val <= 2) return 'ごく軽め';
    if (val <= 4) return '軽め〜中程度';
    if (val <= 6) return '気になる痛み';
    return '強めの痛み';
  }

  function bindNavEvents() {
    dom.navButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.dataset.nav);
      });
    });
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    Object.keys(dom.views).forEach((key) => {
      dom.views[key].classList.toggle('is-active', key === tabName);
    });
    dom.navButtons.forEach((btn) => {
      const active = btn.dataset.nav === tabName;
      btn.classList.toggle('is-active', active);
      if (active) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
    if (tabName === 'history') {
      renderHistory();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function bindProgramEvents() {
    dom.goToCheckinBtn.addEventListener('click', () => switchTab('checkin'));
    dom.editConditionBtn.addEventListener('click', () => switchTab('checkin'));
    dom.completionCheckbox.addEventListener('change', (e) => {
      state.completionChecked = Boolean(e.target.checked);
      updateCompletionUI();
      updateSaveButtonUI();
    });
    dom.saveHistoryBtn.addEventListener('click', handleSaveHistory);
  }

  function handleGenerateProgram() {
    const baselineHr = Storage.getBaselineRestingHr();
    const program = Generator.generateProgram({
      fatigue: state.form.fatigue,
      painSites: state.form.painSites,
      painLevel: state.form.painLevel,
      sleepHours: state.form.sleepHours,
      sleepQuality: state.form.sleepQuality,
      restingHr: state.form.restingHr,
      baselineHr,
      menstrualStatus: state.form.menstrualStatus,
      anemiaSign: state.form.anemiaSign,
      purpose: state.form.purpose,
      availableMinutes: state.form.availableMinutes
    });

    state.currentProgram = program;
    state.checkedIds = new Set();
    state.completionChecked = false;
    state.notifiedCurrentProgram = false;
    state.savedCurrentProgram = false;
    state.isSubmitting = false;
    state.lastSyncResult = null;
    dom.sessionMemoInput.value = '';

    timerManager.initItems(program.items);
    renderProgram(program);

    dom.programReadyDot.hidden = false;
    switchTab('program');
    showToast('今日のウォームアップを作成しました');

    notifyGeneratedProgramIfReady();
  }

  function notifyGeneratedProgramIfReady() {
    if (!state.currentProgram || state.notifiedCurrentProgram) return;
    // 送信開始日（2027-03-01）までは外部送信しない
    if (!Sync.isSendEnabled()) return;
    if (!Sync.isValidAthleteCode(state.athleteCode)) return;

    state.notifiedCurrentProgram = true;
    const payload = Sync.buildGeneratedMenuPayload({
      athleteCode: state.athleteCode,
      program: state.currentProgram
    });

    Sync.sendGeneratedMenu(payload).then(() => {
      updatePendingQueueUI();
    });
  }

  function renderProgram(program) {
    dom.programEmptyState.hidden = true;
    dom.programContent.hidden = false;

    // スタッフ相談バナー
    if (program.needsStaffConsult) {
      dom.staffConsultBanner.hidden = false;
      dom.staffBannerMsg.textContent = program.staffMessage;
      dom.staffNoticeList.innerHTML = '';
      program.staffNotices.forEach((notice) => {
        const li = document.createElement('li');
        li.textContent = notice;
        dom.staffNoticeList.appendChild(li);
      });
    } else {
      dom.staffConsultBanner.hidden = true;
    }

    // サマリー
    dom.summaryPurposePill.textContent = program.meta.purposeLabel;
    dom.summaryIntensityPill.textContent = `強度：${program.meta.intensitySummary}`;
    dom.summaryTotalTime.textContent = `約${program.meta.totalMinutesRounded}分`;

    dom.summaryFlags.innerHTML = '';
    const flags = [];
    if (program.meta.isRaceShortVersion) {
      flags.push({ text: 'レース短時間版', accent: true });
    }
    if (program.meta.plyoExcluded) {
      flags.push({ text: '跳躍系除外', accent: true });
    }
    if (program.input.painSites.length > 0) {
      const sites = program.input.painSites.map((s) => Exercises.SITE_LABELS[s]).join('・');
      flags.push({ text: `先頭ケア：${sites}`, accent: false });
    }
    flags.push({ text: `全${program.items.length}種目`, accent: false });

    flags.forEach((f) => {
      const span = document.createElement('span');
      span.className = `flag-tag${f.accent ? ' flag-tag--accent' : ''}`;
      span.textContent = f.text;
      dom.summaryFlags.appendChild(span);
    });

    // 調整理由（必ず表示）
    dom.reasonsList.innerHTML = '';
    program.reasons.forEach((reason) => {
      const li = document.createElement('li');
      li.textContent = reason;
      dom.reasonsList.appendChild(li);
    });

    // RAMP 順にフェーズごと描画
    dom.rampListContainer.innerHTML = '';
    const phaseOrder = ['priority_mobilise', 'raise', 'activate', 'mobilise', 'potentiate'];

    phaseOrder.forEach((phaseKey) => {
      const phaseItems = program.items.filter((item) => item.phase === phaseKey);
      if (phaseItems.length === 0) return;

      const meta = Generator.PHASE_META[phaseKey];
      const block = document.createElement('div');
      block.className = 'phase-block';

      const header = document.createElement('div');
      header.className = 'phase-header';

      const badge = document.createElement('span');
      badge.className = `phase-badge phase-badge--${phaseKey}`;
      badge.textContent = meta.code;

      const titleWrap = document.createElement('div');
      const titleEl = document.createElement('h3');
      titleEl.className = 'phase-title';
      titleEl.textContent = meta.title;
      const subEl = document.createElement('p');
      subEl.className = 'phase-subtitle';
      subEl.textContent = meta.subtitle;

      titleWrap.appendChild(titleEl);
      titleWrap.appendChild(subEl);
      header.appendChild(badge);
      header.appendChild(titleWrap);
      block.appendChild(header);

      phaseItems.forEach((item) => {
        block.appendChild(createExerciseCard(item));
      });

      dom.rampListContainer.appendChild(block);
    });

    syncAthleteUI();
    updateProgressUI();
    updateCompletionUI();
    updateSaveButtonUI();
  }

  function createExerciseCard(item) {
    const card = document.createElement('article');
    card.className = 'exercise-card';
    card.dataset.exerciseId = item.id;

    // 上段：チェック＋種目名＋時間/回数
    const top = document.createElement('div');
    top.className = 'exercise-top';

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'check-toggle-btn';
    checkBtn.setAttribute('aria-label', `${item.name}の実施チェック`);
    checkBtn.setAttribute('aria-pressed', 'false');
    checkBtn.textContent = '✓';
    checkBtn.addEventListener('click', () => {
      if (state.checkedIds.has(item.id)) {
        state.checkedIds.delete(item.id);
      } else {
        state.checkedIds.add(item.id);
      }
      updateExerciseCheckUI(item.id);
      updateProgressUI();
    });

    const info = document.createElement('div');
    info.className = 'exercise-info';

    if (item.priorityBadge) {
      const pTag = document.createElement('span');
      pTag.className = 'exercise-priority-tag';
      pTag.textContent = item.priorityBadge;
      info.appendChild(pTag);
    }

    const nameEl = document.createElement('h4');
    nameEl.className = 'exercise-name';
    nameEl.textContent = item.name;

    const prescEl = document.createElement('span');
    prescEl.className = 'exercise-prescription';
    prescEl.textContent = item.prescription;

    info.appendChild(nameEl);
    info.appendChild(prescEl);

    top.appendChild(checkBtn);
    top.appendChild(info);
    card.appendChild(top);

    // 実施ポイント
    const pointsList = document.createElement('ul');
    pointsList.className = 'exercise-points';
    item.points.forEach((pt) => {
      const li = document.createElement('li');
      li.textContent = pt;
      pointsList.appendChild(li);
    });
    card.appendChild(pointsList);

    // カウントダウンタイマー
    const timerBox = document.createElement('div');
    timerBox.className = 'timer-box';

    const timerTop = document.createElement('div');
    timerTop.className = 'timer-top-row';

    const digits = document.createElement('span');
    digits.className = 'timer-digits';
    digits.textContent = Timer.formatMMSS(item.durationSec);

    const statusText = document.createElement('span');
    statusText.className = 'timer-status-text';
    statusText.textContent = `目安 ${Timer.formatMMSS(item.durationSec)}`;

    timerTop.appendChild(digits);
    timerTop.appendChild(statusText);

    const bar = document.createElement('div');
    bar.className = 'timer-bar';
    const barFill = document.createElement('div');
    barFill.className = 'timer-bar-fill';
    bar.appendChild(barFill);

    const btnRow = document.createElement('div');
    btnRow.className = 'timer-btn-row';

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'timer-start-btn';
    startBtn.textContent = 'タイマースタート';
    startBtn.addEventListener('click', () => timerManager.toggle(item.id));

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'timer-reset-btn';
    resetBtn.textContent = 'リセット';
    resetBtn.addEventListener('click', () => timerManager.reset(item.id));

    btnRow.appendChild(startBtn);
    btnRow.appendChild(resetBtn);

    timerBox.appendChild(timerTop);
    timerBox.appendChild(bar);
    timerBox.appendChild(btnRow);
    card.appendChild(timerBox);

    return card;
  }

  function updateExerciseCheckUI(id) {
    const card = dom.rampListContainer.querySelector(`[data-exercise-id="${id}"]`);
    if (!card) return;
    const checked = state.checkedIds.has(id);
    card.classList.toggle('is-checked', checked);
    const btn = card.querySelector('.check-toggle-btn');
    if (btn) {
      btn.classList.toggle('is-checked', checked);
      btn.setAttribute('aria-pressed', String(checked));
    }
  }

  function updateExerciseTimerUI(id, timerState) {
    const card = dom.rampListContainer.querySelector(`[data-exercise-id="${id}"]`);
    if (!card) return;

    const digits = card.querySelector('.timer-digits');
    const statusText = card.querySelector('.timer-status-text');
    const barFill = card.querySelector('.timer-bar-fill');
    const startBtn = card.querySelector('.timer-start-btn');

    card.classList.toggle('is-running', timerState.running);
    digits.textContent = Timer.formatMMSS(timerState.remainingSec);

    const ratio = timerState.totalSec > 0 ? (timerState.remainingSec / timerState.totalSec) * 100 : 0;
    barFill.style.width = `${Math.max(0, Math.min(100, ratio))}%`;

    if (timerState.running) {
      startBtn.textContent = '一時停止';
      startBtn.classList.add('is-running');
      statusText.textContent = '計測中…';
    } else if (timerState.finished) {
      startBtn.textContent = 'もう一度スタート';
      startBtn.classList.remove('is-running');
      statusText.textContent = '終了！';
    } else if (timerState.remainingSec < timerState.totalSec) {
      startBtn.textContent = '再開する';
      startBtn.classList.remove('is-running');
      statusText.textContent = '一時停止中';
    } else {
      startBtn.textContent = 'タイマースタート';
      startBtn.classList.remove('is-running');
      statusText.textContent = `目安 ${Timer.formatMMSS(timerState.totalSec)}`;
    }
  }

  function updateProgressUI() {
    if (!state.currentProgram) return;
    const total = state.currentProgram.items.length;
    const done = state.checkedIds.size;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    dom.progressCountText.textContent = `${done} / ${total} 種目`;
    dom.progressFill.style.width = `${pct}%`;
    dom.progressTrack.setAttribute('aria-valuenow', String(pct));

    if (total > 0 && done === total && !state.completionChecked && !state.savedCurrentProgram) {
      state.completionChecked = true;
      updateCompletionUI();
      updateSaveButtonUI();
    }
  }

  function updateCompletionUI() {
    dom.completionCheckbox.checked = state.completionChecked;
    dom.completionCheckbox.disabled = state.savedCurrentProgram || state.isSubmitting;
    dom.completionCheckBox.classList.toggle('is-checked', state.completionChecked);
    if (state.savedCurrentProgram) {
      dom.completionCheckSub.textContent = 'このメニューの実施は記録済みです';
    } else if (state.completionChecked) {
      dom.completionCheckSub.textContent = '完了チェック済み！「実施を記録する」を押してください';
    } else {
      dom.completionCheckSub.textContent = '実施完了にチェックを入れると「実施を記録する」を押せます';
    }
  }

  function updateSaveButtonUI() {
    if (state.isSubmitting) {
      dom.saveHistoryBtn.textContent = '記録・送信中…';
      dom.saveHistoryBtn.disabled = true;
      dom.saveHistoryBtn.classList.remove('is-saved');
    } else if (state.savedCurrentProgram) {
      dom.saveHistoryBtn.textContent = '記録済み（履歴を見る）';
      dom.saveHistoryBtn.disabled = false;
      dom.saveHistoryBtn.classList.add('is-saved');
    } else {
      dom.saveHistoryBtn.textContent = '実施を記録する';
      dom.saveHistoryBtn.disabled = !state.completionChecked;
      dom.saveHistoryBtn.classList.remove('is-saved');
    }

    if (state.lastSyncResult === 'sent') {
      dom.syncStatusNote.hidden = false;
      dom.syncStatusNote.classList.remove('is-queued');
      dom.syncStatusNote.textContent = `選手 ${state.athleteCode} の実施データを送信しました。`;
    } else if (state.lastSyncResult === 'gated') {
      dom.syncStatusNote.hidden = false;
      dom.syncStatusNote.classList.add('is-queued');
      dom.syncStatusNote.textContent =
        '記録はこの端末に保存しました。3月から送信できます（3月以降、起動時に自動で送信されます）。';
    } else if (state.lastSyncResult === 'queued') {
      dom.syncStatusNote.hidden = false;
      dom.syncStatusNote.classList.add('is-queued');
      dom.syncStatusNote.textContent =
        '通信エラーのため端末の送信待ちキューに保存しました。次回起動時に自動で再送されます。';
    } else if (!Sync.isSendEnabled()) {
      dom.syncStatusNote.hidden = false;
      dom.syncStatusNote.classList.add('is-queued');
      dom.syncStatusNote.textContent = '3月から送信できます。それまでは記録はこの端末に保存されます。';
    } else {
      dom.syncStatusNote.hidden = true;
      dom.syncStatusNote.textContent = '';
    }
  }

  async function handleSaveHistory() {
    if (!state.currentProgram) return;

    if (state.savedCurrentProgram) {
      switchTab('history');
      return;
    }

    if (state.isSubmitting) return;

    if (!state.completionChecked) {
      showToast('実施完了チェックを入れてから記録してください');
      return;
    }

    if (!Sync.isValidAthleteCode(state.athleteCode)) {
      dom.finishAthletePicker.hidden = false;
      dom.finishAthletePicker.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast('選手コード（H001〜H010）を選択してください');
      return;
    }

    state.isSubmitting = true;
    updateCompletionUI();
    updateSaveButtonUI();

    const program = state.currentProgram;
    const checkedList = program.items.map((item) => ({
      name: item.name,
      prescription: item.prescription,
      phase: item.phase,
      checked: state.checkedIds.has(item.id)
    }));

    const record = Storage.addHistoryEntry({
      athleteCode: state.athleteCode,
      syncStatus: 'sending',
      input: program.input,
      meta: program.meta,
      reasons: program.reasons,
      needsStaffConsult: program.needsStaffConsult,
      staffNotices: program.staffNotices,
      completedCount: state.checkedIds.size,
      totalCount: program.items.length,
      exercises: checkedList,
      memo: dom.sessionMemoInput.value.trim()
    });

    const payload = Sync.buildRecordPayload({
      athleteCode: state.athleteCode,
      program,
      completed: state.completionChecked
    });

    let result;
    if (!Sync.isSendEnabled()) {
      // 送信開始日（2027-03-01）までは送信せず、端末内の送信待ちキューに保存する。
      // 3月以降は起動時の自動再送（flushQueueAndNotify）で送信され、送信済みに更新される。
      Sync.enqueueRecord(payload, { historyId: record.id });
      result = { ok: false, queued: true, gated: true };
    } else {
      result = await Sync.submitRecord(payload, { historyId: record.id });
    }

    if (result.ok) {
      Storage.updateHistoryEntry(record.id, { syncStatus: 'sent' });
      state.lastSyncResult = 'sent';
      showToast('実施を記録・送信しました');
    } else if (result.gated) {
      Storage.updateHistoryEntry(record.id, { syncStatus: 'queued' });
      state.lastSyncResult = 'gated';
      showToast('端末に保存しました（3月から送信できます）');
    } else {
      Storage.updateHistoryEntry(record.id, { syncStatus: 'queued' });
      state.lastSyncResult = 'queued';
      showToast('端末に保存しました（次回起動時に自動再送します）');
    }

    state.savedCurrentProgram = true;
    state.isSubmitting = false;
    updateCompletionUI();
    updateSaveButtonUI();
    updateBaselineHrHint();
    updatePendingQueueUI();
    renderHistory();

    if (result.ok && Sync.getPendingQueue().length > 0) {
      flushQueueAndNotify(false);
    }
  }

  function updatePendingQueueUI() {
    const pending = Sync.getPendingQueue();
    if (pending.length > 0) {
      dom.pendingQueueBanner.hidden = false;
      dom.pendingQueueText.textContent = Sync.isSendEnabled()
        ? `未送信の記録が ${pending.length} 件あります（次回起動時に自動再送されます）`
        : `未送信の記録が ${pending.length} 件あります（3月から送信できます）`;
    } else {
      dom.pendingQueueBanner.hidden = true;
    }
  }

  async function flushQueueAndNotify(isManual) {
    // 送信開始日（2027-03-01）までは再送しない（記録は端末内に残る）
    if (!Sync.isSendEnabled()) {
      updatePendingQueueUI();
      if (isManual) {
        showToast('3月から送信できます');
      }
      return;
    }
    const result = await Sync.flushPendingQueue();
    if (result.sentHistoryIds && result.sentHistoryIds.length > 0) {
      result.sentHistoryIds.forEach((historyId) => {
        Storage.updateHistoryEntry(historyId, { syncStatus: 'sent' });
      });
    }
    updatePendingQueueUI();
    if (result.sent > 0) {
      renderHistory();
      showToast(
        isManual
          ? `未送信の記録（${result.sent}件）を再送しました`
          : `未送信の記録（${result.sent}件）を自動再送しました`
      );
    } else if (isManual && result.attempted > 0) {
      showToast('再送できませんでした。通信環境を確認して再度お試しください');
    }
  }

  // ==================== 実施履歴画面 ====================
  function bindHistoryEvents() {
    dom.clearHistoryBtn.addEventListener('click', () => {
      if (window.confirm('保存されている実施履歴をすべて削除しますか？')) {
        Storage.clearHistory();
        updateBaselineHrHint();
        renderHistory();
        showToast('実施履歴をすべて削除しました');
      }
    });

    dom.retryPendingBtn.addEventListener('click', () => {
      flushQueueAndNotify(true);
    });
  }

  function renderHistory() {
    const allHistory = Storage.getHistory();
    // 選手PINで固定されている場合は、本人のコードの記録だけを表示する
    const history = isAthleteLocked()
      ? allHistory.filter((entry) => entry.athleteCode === state.pinLock.athleteCode)
      : allHistory;
    dom.historyCountLabel.textContent = `${history.length}件の記録（このブラウザ内に保存）`;
    dom.clearHistoryBtn.hidden = history.length === 0;
    dom.historyEmptyState.hidden = history.length > 0;
    dom.historyList.innerHTML = '';

    history.forEach((entry) => {
      dom.historyList.appendChild(createHistoryCard(entry));
    });
  }

  function createHistoryCard(entry) {
    const card = document.createElement('article');
    card.className = 'history-card';

    const head = document.createElement('div');
    head.className = 'history-card-head';

    const dateSpan = document.createElement('span');
    dateSpan.className = 'history-date';
    dateSpan.textContent = formatDateTime(entry.completedAt);

    const compSpan = document.createElement('span');
    compSpan.className = 'history-completion-pill';
    compSpan.textContent = `${entry.completedCount} / ${entry.totalCount} 種目完了`;

    head.appendChild(dateSpan);
    head.appendChild(compSpan);
    card.appendChild(head);

    // 体調スナップショット
    const pills = document.createElement('div');
    pills.className = 'history-meta-pills';

    const inp = entry.input || {};
    const meta = entry.meta || {};
    if (entry.athleteCode) {
      pills.appendChild(makeMetaChip(`選手 ${entry.athleteCode}`, 'meta-chip--athlete'));
    }
    if (entry.syncStatus === 'sent') {
      pills.appendChild(makeMetaChip('送信済み', 'meta-chip--sent'));
    } else if (entry.syncStatus === 'queued') {
      pills.appendChild(makeMetaChip('送信待ち', 'meta-chip--warn'));
    }
    const purposeLabel = meta.purposeLabel || Generator.PURPOSE_LABELS[inp.purpose] || '練習';
    pills.appendChild(makeMetaChip(purposeLabel, 'meta-chip--purpose'));
    pills.appendChild(makeMetaChip(`約${meta.totalMinutesRounded || 10}分`));
    pills.appendChild(makeMetaChip(`疲労 ${inp.fatigue ?? '-'}/10`, inp.fatigue >= 7 ? 'meta-chip--warn' : ''));

    const painSites = Array.isArray(inp.painSites) ? inp.painSites : [];
    const painText =
      painSites.length > 0
        ? `痛み ${painSites.map((s) => Exercises.SITE_LABELS[s] || s).join('・')}(${inp.painLevel}/10)`
        : '痛み なし';
    pills.appendChild(makeMetaChip(painText, painSites.length > 0 && inp.painLevel >= 5 ? 'meta-chip--warn' : ''));

    const sleepQual = Generator.SLEEP_QUALITY_LABELS[inp.sleepQuality] || '';
    pills.appendChild(makeMetaChip(`睡眠 ${inp.sleepHours ?? '-'}時間・${sleepQual}`, inp.sleepQuality === 'bad' ? 'meta-chip--warn' : ''));

    if (inp.restingHr !== null && inp.restingHr !== undefined && inp.restingHr !== '') {
      pills.appendChild(makeMetaChip(`安静時心拍 ${inp.restingHr}`));
    }

    if (entry.needsStaffConsult) {
      pills.appendChild(makeMetaChip('スタッフ相談推奨サインあり', 'meta-chip--warn'));
    }

    card.appendChild(pills);

    if (entry.memo) {
      const memoEl = document.createElement('p');
      memoEl.className = 'history-memo';
      memoEl.textContent = `メモ：${entry.memo}`;
      card.appendChild(memoEl);
    }

    // 折りたたみ詳細
    const details = document.createElement('details');
    details.className = 'history-details';
    const summary = document.createElement('summary');
    summary.textContent = 'メニュー内容・調整理由を見る';
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'history-detail-body';

    if (Array.isArray(entry.reasons) && entry.reasons.length > 0) {
      const rLabel = document.createElement('p');
      rLabel.className = 'history-detail-label';
      rLabel.textContent = '調整理由';
      const rList = document.createElement('ul');
      rList.className = 'history-detail-list';
      entry.reasons.forEach((r) => {
        const li = document.createElement('li');
        li.textContent = r;
        rList.appendChild(li);
      });
      body.appendChild(rLabel);
      body.appendChild(rList);
    }

    if (Array.isArray(entry.exercises) && entry.exercises.length > 0) {
      const eLabel = document.createElement('p');
      eLabel.className = 'history-detail-label';
      eLabel.textContent = '実施種目';
      const eList = document.createElement('ul');
      eList.className = 'history-detail-list';
      entry.exercises.forEach((ex) => {
        const li = document.createElement('li');
        li.textContent = `${ex.checked ? '☑' : '☐'} ${ex.name}（${ex.prescription}）`;
        eList.appendChild(li);
      });
      body.appendChild(eLabel);
      body.appendChild(eList);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'history-delete-btn';
    delBtn.textContent = 'この履歴を削除';
    delBtn.addEventListener('click', () => {
      Storage.deleteHistoryEntry(entry.id);
      updateBaselineHrHint();
      renderHistory();
      showToast('履歴を削除しました');
    });
    body.appendChild(delBtn);

    details.appendChild(body);
    card.appendChild(details);

    return card;
  }

  function makeMetaChip(text, extraClass) {
    const span = document.createElement('span');
    span.className = `meta-chip${extraClass ? ` ${extraClass}` : ''}`;
    span.textContent = text;
    return span;
  }

  function formatDateTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${d.getFullYear()}/${mm}/${dd} ${hh}:${mi}`;
  }

  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.hidden = false;
    if (toastTimerId) {
      clearTimeout(toastTimerId);
    }
    toastTimerId = setTimeout(() => {
      dom.toast.hidden = true;
    }, 2600);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
