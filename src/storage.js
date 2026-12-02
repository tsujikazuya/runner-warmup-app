/**
 * ブラウザ内（localStorage）への実施履歴・直近設定の保存管理
 */
(function (root) {
  'use strict';

  const HISTORY_KEY = 'runner_warmup_history_v1';
  const SOUND_KEY = 'runner_warmup_sound_v1';
  const MAX_HISTORY_ITEMS = 100;

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch (_) {
      return fallback;
    }
  }

  function getHistory() {
    try {
      const raw = root.localStorage.getItem(HISTORY_KEY);
      const list = safeParse(raw, []);
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  }

  function saveHistory(list) {
    try {
      root.localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY_ITEMS)));
      return true;
    } catch (_) {
      return false;
    }
  }

  function addHistoryEntry(entry) {
    const history = getHistory();
    const record = Object.assign(
      {
        id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        completedAt: new Date().toISOString()
      },
      entry
    );
    history.unshift(record);
    saveHistory(history);
    return record;
  }

  function updateHistoryEntry(id, patch) {
    if (!id || !patch) return null;
    const history = getHistory();
    let updated = null;
    const next = history.map((item) => {
      if (item && item.id === id) {
        updated = Object.assign({}, item, patch);
        return updated;
      }
      return item;
    });
    if (updated) {
      saveHistory(next);
    }
    return updated;
  }

  function deleteHistoryEntry(id) {
    const history = getHistory().filter((item) => item.id !== id);
    saveHistory(history);
    return history;
  }

  function clearHistory() {
    saveHistory([]);
    return [];
  }

  /**
   * 過去記録から安静時心拍数の参考平均値（直近3〜14件）を算出する
   */
  function getBaselineRestingHr() {
    const history = getHistory();
    const hrs = history
      .map((item) => item && item.input && item.input.restingHr)
      .filter((hr) => typeof hr === 'number' && hr >= 30 && hr <= 130)
      .slice(0, 14);
    if (hrs.length < 3) {
      return null;
    }
    const sum = hrs.reduce((acc, v) => acc + v, 0);
    return Math.round(sum / hrs.length);
  }

  function getSoundEnabled() {
    try {
      const val = root.localStorage.getItem(SOUND_KEY);
      return val === null ? true : val === 'true';
    } catch (_) {
      return true;
    }
  }

  function setSoundEnabled(enabled) {
    try {
      root.localStorage.setItem(SOUND_KEY, String(Boolean(enabled)));
    } catch (_) {
      // ignore
    }
  }

  const exported = {
    getHistory,
    addHistoryEntry,
    updateHistoryEntry,
    deleteHistoryEntry,
    clearHistory,
    getBaselineRestingHr,
    getSoundEnabled,
    setSoundEnabled
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.WarmupApp = root.WarmupApp || {};
    root.WarmupApp.Storage = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
