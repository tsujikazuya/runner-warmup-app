/**
 * 簡易PINゲート（選手ごとのPINで本人に固定）
 * - アプリを開いたときPIN入力画面を表示し、正しいPINを入れるまで本体を使えない
 * - 選手PINを入れた場合、その選手のコードに固定され、他の選手を選べなくなる
 * - スタッフ用マスターPINを入れた場合、全選手を選べるスタッフモードになる
 * - 解除状態と固定先（選手コード／スタッフモード）は sessionStorage に保持する
 *   （同じブラウザセッション中は再入力不要、ブラウザ／タブを閉じると次回は再入力が必要）
 * - これは簡易ゲートであり、本格的な認証ではない
 */
(function (root) {
  'use strict';

  // ★★★ スタッフ用マスターPINを変更するときは、この APP_PIN の値だけを書き換える（4桁） ★★★
  const APP_PIN = '2027';

  // ★★★ 選手ごとのPINを変更するときは、この ATHLETE_PINS の対応表だけを書き換える ★★★
  // 選手コード → その選手専用のPIN（4桁）
  const ATHLETE_PINS = {
    H001: '3814', // ももこ
    H002: '5279', // えみ
    H003: '6941', // ひとみ
    H004: '2468', // ここみ
    H005: '8153', // まお
    H006: '4726', // あかり
    H007: '9582', // ほのか
    H008: '6137', // あやな
    H009: '3294', // ひなた
    H010: '7649' // ちさき
  };

  const SESSION_KEY = 'runner_warmup_pin_unlocked_v1';

  function normalizePinInput(input) {
    return typeof input === 'string' ? input.trim() : '';
  }

  /** PINから選手コードを引く（選手PINでない場合は null） */
  function athleteCodeForPin(input) {
    const pin = normalizePinInput(input);
    if (!pin) return null;
    const codes = Object.keys(ATHLETE_PINS);
    for (let i = 0; i < codes.length; i++) {
      if (ATHLETE_PINS[codes[i]] === pin) return codes[i];
    }
    return null;
  }

  /**
   * PINを解決する
   * - マスターPIN → { mode: 'staff' }
   * - 選手PIN → { mode: 'athlete', athleteCode }
   * - それ以外 → null
   */
  function resolvePin(input) {
    const pin = normalizePinInput(input);
    if (!pin) return null;
    if (pin === APP_PIN) return { mode: 'staff' };
    const code = athleteCodeForPin(pin);
    if (code) return { mode: 'athlete', athleteCode: code };
    return null;
  }

  function verifyPin(input) {
    return resolvePin(input) !== null;
  }

  function getSessionStorage() {
    try {
      return root.sessionStorage || null;
    } catch (e) {
      return null;
    }
  }

  function normalizeLock(lock) {
    if (
      lock &&
      lock.mode === 'athlete' &&
      Object.prototype.hasOwnProperty.call(ATHLETE_PINS, lock.athleteCode)
    ) {
      return { mode: 'athlete', athleteCode: lock.athleteCode };
    }
    return { mode: 'staff' };
  }

  function serializeLock(lock) {
    const normalized = normalizeLock(lock);
    return normalized.mode === 'athlete' ? 'athlete:' + normalized.athleteCode : 'staff';
  }

  function parseLockValue(raw) {
    // '1' は旧形式（マスターPINのみの時代）の値。スタッフモードとして扱う
    if (raw === '1' || raw === 'staff') return { mode: 'staff' };
    if (typeof raw === 'string' && raw.indexOf('athlete:') === 0) {
      const code = raw.slice('athlete:'.length);
      if (Object.prototype.hasOwnProperty.call(ATHLETE_PINS, code)) {
        return { mode: 'athlete', athleteCode: code };
      }
    }
    return null;
  }

  /** 現在の固定状態を返す（未解除なら null） */
  function getLock(storage) {
    const s = storage || getSessionStorage();
    try {
      if (!s) return null;
      return parseLockValue(s.getItem(SESSION_KEY));
    } catch (e) {
      return null;
    }
  }

  function isUnlocked(storage) {
    return getLock(storage) !== null;
  }

  /**
   * 解除状態を保存する
   * - unlock(storage) … スタッフモードで解除（従来互換）
   * - unlock({ mode: 'athlete', athleteCode }, storage) … 選手固定で解除
   */
  function unlock(lockOrStorage, maybeStorage) {
    let lock = { mode: 'staff' };
    let storage = null;
    if (
      lockOrStorage &&
      typeof lockOrStorage === 'object' &&
      typeof lockOrStorage.getItem !== 'function' &&
      typeof lockOrStorage.mode === 'string'
    ) {
      lock = lockOrStorage;
      storage = maybeStorage || null;
    } else {
      storage = lockOrStorage || maybeStorage || null;
    }
    const normalized = normalizeLock(lock);
    const s = storage || getSessionStorage();
    try {
      if (s) s.setItem(SESSION_KEY, serializeLock(normalized));
    } catch (e) {
      /* 保存できなくても今回の表示は解除する */
    }
    return normalized;
  }

  /** PINを検証して解除する。成功したら固定状態、失敗したら null を返す */
  function unlockWithPin(input, storage) {
    const lock = resolvePin(input);
    if (!lock) return null;
    return unlock(lock, storage);
  }

  function initGate() {
    const overlay = document.getElementById('pinGate');
    if (!overlay) return;
    if (isUnlocked()) {
      overlay.style.display = 'none';
      return;
    }
    overlay.style.display = 'flex';
    document.body.classList.add('pin-locked');
    const form = document.getElementById('pinGateForm');
    const input = document.getElementById('pinGateInput');
    const error = document.getElementById('pinGateError');
    if (input) input.focus();
    if (!form) return;
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      const lock = unlockWithPin(input ? input.value : '');
      if (lock) {
        overlay.style.display = 'none';
        document.body.classList.remove('pin-locked');
        // 本体側（app.js）に固定状態を通知する
        try {
          document.dispatchEvent(new CustomEvent('pin-unlock', { detail: lock }));
        } catch (e) {
          /* 通知できなくてもゲートは解除済み */
        }
      } else {
        if (error) error.style.display = 'block';
        if (input) {
          input.value = '';
          input.focus();
        }
      }
    });
  }

  const exported = {
    APP_PIN,
    ATHLETE_PINS,
    SESSION_KEY,
    verifyPin,
    resolvePin,
    athleteCodeForPin,
    unlock,
    unlockWithPin,
    getLock,
    isUnlocked
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.WarmupApp = root.WarmupApp || {};
    root.WarmupApp.Pin = exported;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initGate);
    } else {
      initGate();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
