/**
 * 種目ごとのカウントダウンタイマー管理 + Web Audio 効果音
 */
(function (root) {
  'use strict';

  function formatMMSS(totalSeconds) {
    const clamped = Math.max(0, Math.ceil(totalSeconds));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  class SoundPlayer {
    constructor(initialEnabled) {
      this.enabled = initialEnabled !== false;
      this.ctx = null;
    }

    ensureContext() {
      if (!this.enabled) return null;
      const AudioCtx = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playTone(freq, durationSec, gainLevel) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(gainLevel || 0.12, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
      } catch (_) {
        // Audio playback unavailable
      }
    }

    playTick() {
      this.playTone(660, 0.09, 0.08);
    }

    playFinish() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this.playTone(587.33, 0.14, 0.12); // D5
      setTimeout(() => this.playTone(880, 0.28, 0.14), 130); // A5
    }
  }

  class ExerciseTimerManager {
    constructor(options) {
      this.onUpdate = options.onUpdate || function () {};
      this.onFinish = options.onFinish || function () {};
      this.sound = new SoundPlayer(options.soundEnabled);
      this.timers = new Map();
      this.activeId = null;
      this.intervalId = null;
    }

    setSoundEnabled(enabled) {
      this.sound.enabled = Boolean(enabled);
    }

    initItems(items) {
      this.stopLoop();
      this.timers.clear();
      this.activeId = null;
      items.forEach((item) => {
        this.timers.set(item.id, {
          id: item.id,
          totalSec: item.durationSec,
          remainingSec: item.durationSec,
          running: false,
          finished: false,
          endAt: null,
          lastBeepSec: null
        });
      });
    }

    getState(id) {
      return this.timers.get(id) || null;
    }

    toggle(id) {
      const state = this.timers.get(id);
      if (!state) return;
      if (state.running) {
        this.pause(id);
      } else {
        this.start(id);
      }
    }

    start(id) {
      const state = this.timers.get(id);
      if (!state) return;

      // 他の種目が動いていれば一時停止
      if (this.activeId && this.activeId !== id) {
        this.pause(this.activeId);
      }

      if (state.remainingSec <= 0) {
        state.remainingSec = state.totalSec;
        state.finished = false;
      }

      this.sound.ensureContext();
      state.running = true;
      state.finished = false;
      state.endAt = Date.now() + state.remainingSec * 1000;
      state.lastBeepSec = Math.ceil(state.remainingSec);
      this.activeId = id;

      this.onUpdate(id, state);
      this.startLoop();
    }

    pause(id) {
      const state = this.timers.get(id);
      if (!state || !state.running) return;
      const now = Date.now();
      state.remainingSec = Math.max(0, (state.endAt - now) / 1000);
      state.running = false;
      state.endAt = null;
      if (this.activeId === id) {
        this.activeId = null;
        this.stopLoop();
      }
      this.onUpdate(id, state);
    }

    reset(id) {
      const state = this.timers.get(id);
      if (!state) return;
      if (state.running) {
        state.running = false;
        state.endAt = null;
        if (this.activeId === id) {
          this.activeId = null;
          this.stopLoop();
        }
      }
      state.remainingSec = state.totalSec;
      state.finished = false;
      state.lastBeepSec = null;
      this.onUpdate(id, state);
    }

    startLoop() {
      if (this.intervalId) return;
      this.intervalId = root.setInterval(() => this.tick(), 150);
    }

    stopLoop() {
      if (this.intervalId) {
        root.clearInterval(this.intervalId);
        this.intervalId = null;
      }
    }

    tick() {
      if (!this.activeId) {
        this.stopLoop();
        return;
      }
      const state = this.timers.get(this.activeId);
      if (!state || !state.running) {
        this.activeId = null;
        this.stopLoop();
        return;
      }

      const remaining = Math.max(0, (state.endAt - Date.now()) / 1000);
      state.remainingSec = remaining;

      const ceilSec = Math.ceil(remaining);
      if (ceilSec <= 3 && ceilSec >= 1 && ceilSec !== state.lastBeepSec) {
        state.lastBeepSec = ceilSec;
        this.sound.playTick();
      }

      if (remaining <= 0) {
        state.remainingSec = 0;
        state.running = false;
        state.finished = true;
        state.endAt = null;
        const finishedId = state.id;
        this.activeId = null;
        this.stopLoop();
        this.sound.playFinish();
        this.onUpdate(finishedId, state);
        this.onFinish(finishedId, state);
        return;
      }

      this.onUpdate(state.id, state);
    }
  }

  const exported = {
    formatMMSS,
    ExerciseTimerManager
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.WarmupApp = root.WarmupApp || {};
    root.WarmupApp.Timer = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
