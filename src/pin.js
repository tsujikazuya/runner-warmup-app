/**
 * 簡易PINゲート
 * - アプリを開いたときPIN入力画面を表示し、正しいPINを入れるまで本体を使えない
 * - 解除状態は sessionStorage に保持する（同じブラウザセッション中は再入力不要、
 *   ブラウザ／タブを閉じると次回は再入力が必要）
 * - これは簡易ゲートであり、本格的な認証ではない
 */
(function (root) {
  'use strict';

  // ★★★ PINを変更するときは、この APP_PIN の値だけを書き換える（4桁） ★★★
  const APP_PIN = '2027';
  const SESSION_KEY = 'runner_warmup_pin_unlocked_v1';

  function verifyPin(input) {
    return typeof input === 'string' && input.trim() === APP_PIN;
  }

  function getSessionStorage() {
    try {
      return root.sessionStorage || null;
    } catch (e) {
      return null;
    }
  }

  function isUnlocked(storage) {
    const s = storage || getSessionStorage();
    try {
      return !!s && s.getItem(SESSION_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function unlock(storage) {
    const s = storage || getSessionStorage();
    try {
      if (s) s.setItem(SESSION_KEY, '1');
    } catch (e) {
      /* 保存できなくても今回の表示は解除する */
    }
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
      if (verifyPin(input ? input.value : '')) {
        unlock();
        overlay.style.display = 'none';
        document.body.classList.remove('pin-locked');
      } else {
        if (error) error.style.display = 'block';
        if (input) {
          input.value = '';
          input.focus();
        }
      }
    });
  }

  const exported = { APP_PIN, SESSION_KEY, verifyPin, isUnlocked, unlock };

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
