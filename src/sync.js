/**
 * 実施データの外部送信（Google Apps Script）と送信待ちキュー管理
 * - URLパラメータ ?a=H001〜H010 の選手コード解析
 * - 送信ペイロード構築（JSON / Content-Type: text/plain）
 * - 送信失敗時の localStorage キュー保存と次回起動時の自動再送
 */
(function (root) {
  'use strict';

  const Exercises =
    typeof module !== 'undefined' && module.exports
      ? require('./exercises.js')
      : root.WarmupApp && root.WarmupApp.Exercises;

  const Generator =
    typeof module !== 'undefined' && module.exports
      ? require('./generator.js')
      : root.WarmupApp && root.WarmupApp.Generator;

  const ENDPOINT_URL =
    'https://script.google.com/macros/s/AKfycbxl33KSd4UzWu2f1Crbm2CGNixNxL6sVwDnThMpM81kcIdudj8d-JsiHIWPX98NenBs/exec';
  const SHARED_KEY = 'hagoromo-wup-2026';
  const NOTIFY_EMAIL = 'tsuji.kazuya@gmail.com';
  const EVENT_TYPE_GENERATED = 'menu_generated';
  const ATHLETE_CODES = ['H001', 'H002', 'H003', 'H004', 'H005', 'H006', 'H007', 'H008', 'H009', 'H010'];
  const QUEUE_STORAGE_KEY = 'runner_warmup_pending_queue_v1';
  const MAX_QUEUE_ITEMS = 50;
  // 送信開始日（Asia/Tokyo の日付がこの日付以降のときだけ送信する）
  const SEND_START_DATE = '2027-03-01';
  const SEND_GATE_MESSAGE = '3月から送信できます';

  /**
   * Asia/Tokyo の日付を 'YYYY-MM-DD' で返す
   */
  function tokyoDateString(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
    const target = Number.isNaN(d.getTime()) ? new Date() : d;
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Tokyo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(target);
      const map = {};
      parts.forEach((p) => {
        map[p.type] = p.value;
      });
      return `${map.year}-${map.month}-${map.day}`;
    } catch (_) {
      return formatLocalDate(target);
    }
  }

  /**
   * 送信が有効な期間かどうか（2027-03-01 以降のみ送信する）
   */
  function isSendEnabled(dateInput) {
    return tokyoDateString(dateInput) >= SEND_START_DATE;
  }

  let isFlushingDefault = false;

  function resolveStorage(customStorage) {
    if (customStorage) return customStorage;
    try {
      return root.localStorage || null;
    } catch (_) {
      return null;
    }
  }

  function resolveFetch(customFetch) {
    if (typeof customFetch === 'function') return customFetch;
    if (typeof root.fetch === 'function') return root.fetch.bind(root);
    if (typeof fetch === 'function') return fetch;
    return null;
  }

  function isValidAthleteCode(code) {
    if (typeof code !== 'string') return false;
    return ATHLETE_CODES.includes(code.trim().toUpperCase());
  }

  function normalizeAthleteCode(code) {
    if (typeof code !== 'string') return null;
    const normalized = code.trim().toUpperCase();
    return ATHLETE_CODES.includes(normalized) ? normalized : null;
  }

  function parseAthleteCodeFromSearch(search) {
    if (!search || typeof search !== 'string') return null;
    try {
      const params = new URLSearchParams(search);
      return normalizeAthleteCode(params.get('a'));
    } catch (_) {
      return null;
    }
  }

  function formatLocalDate(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
    if (Number.isNaN(d.getTime())) {
      const now = new Date();
      return formatLocalDate(now);
    }
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  /**
   * 外部送信用ペイロードを構築する
   */
  function buildRecordPayload(params) {
    const { athleteCode, program, completed, date } = params || {};
    const input = (program && program.input) || {};
    const items = Array.isArray(program && program.items) ? program.items : [];
    const reasons = Array.isArray(program && program.reasons) ? program.reasons : [];

    const siteLabels = (Exercises && Exercises.SITE_LABELS) || {};
    const sleepLabels = (Generator && Generator.SLEEP_QUALITY_LABELS) || {};
    const menstrualLabels = (Generator && Generator.MENSTRUAL_LABELS) || {};
    const anemiaLabels = (Generator && Generator.ANEMIA_LABELS) || {};
    const purposeLabels = (Generator && Generator.PURPOSE_LABELS) || {};

    const rawPainSites = Array.isArray(input.painSites)
      ? input.painSites.filter((s) => s && s !== 'none')
      : [];
    const painLevel = typeof input.painLevel === 'number' ? input.painLevel : Number(input.painLevel) || 0;
    const pains = rawPainSites.map((site) => ({
      site: siteLabels[site] || site,
      level: painLevel
    }));

    const restingHr =
      input.restingHr !== null && input.restingHr !== undefined && input.restingHr !== ''
        ? Number(input.restingHr)
        : null;

    const menuSummary = items
      .map((item) => (item.prescription ? `${item.name}（${item.prescription}）` : item.name))
      .join(' / ');

    return {
      key: SHARED_KEY,
      athleteCode: normalizeAthleteCode(athleteCode) || String(athleteCode || ''),
      date: typeof date === 'string' && date.trim() ? date.trim() : formatLocalDate(new Date()),
      fatigue: typeof input.fatigue === 'number' ? input.fatigue : Number(input.fatigue) || 0,
      pains,
      sleepHours: typeof input.sleepHours === 'number' ? input.sleepHours : Number(input.sleepHours) || 0,
      sleepQuality: sleepLabels[input.sleepQuality] || input.sleepQuality || '',
      restingHr: Number.isNaN(restingHr) ? null : restingHr,
      menstruation: menstrualLabels[input.menstrualStatus] || input.menstrualStatus || '',
      anemiaSigns: anemiaLabels[input.anemiaSign] || input.anemiaSign || '',
      purpose: purposeLabels[input.purpose] || input.purpose || '',
      minutes:
        typeof input.availableMinutes === 'number'
          ? input.availableMinutes
          : (program && program.meta && program.meta.totalMinutesRounded) || 0,
      menuSummary,
      adjustments: reasons.slice(),
      completed: Boolean(completed)
    };
  }

  /**
   * メニュー作成直後の自動メール通知用ペイロードを構築する
   */
  function buildGeneratedMenuPayload(params) {
    const { athleteCode, program, date, notifyEmail } = params || {};
    const base = buildRecordPayload({
      athleteCode,
      program,
      completed: false,
      date
    });
    return Object.assign(
      {
        eventType: EVENT_TYPE_GENERATED,
        notifyEmail: notifyEmail || NOTIFY_EMAIL
      },
      base,
      {
        staffConsult: Boolean(program && program.needsStaffConsult),
        staffNotices: Array.isArray(program && program.staffNotices)
          ? program.staffNotices.slice()
          : []
      }
    );
  }

  function getPendingQueue(customStorage) {
    const storage = resolveStorage(customStorage);
    if (!storage) return [];
    try {
      const raw = storage.getItem(QUEUE_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function savePendingQueue(queue, customStorage) {
    const storage = resolveStorage(customStorage);
    if (!storage) return false;
    try {
      const trimmed = Array.isArray(queue) ? queue.slice(-MAX_QUEUE_ITEMS) : [];
      storage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(trimmed));
      return true;
    } catch (_) {
      return false;
    }
  }

  function enqueueRecord(payload, options) {
    const opts = options || {};
    const queue = getPendingQueue(opts.storage);
    const entry = {
      queueId: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      queuedAt: new Date().toISOString(),
      historyId: opts.historyId || null,
      payload
    };
    queue.push(entry);
    savePendingQueue(queue, opts.storage);
    return entry;
  }

  async function postPayload(payload, options) {
    const opts = options || {};
    const fetchFn = resolveFetch(opts.fetchFn);
    const endpoint = opts.endpointUrl || ENDPOINT_URL;

    if (!fetchFn) {
      return { ok: false, error: 'fetch is unavailable' };
    }

    try {
      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain'
        },
        body: JSON.stringify(payload)
      });

      if (!response || !response.ok) {
        const status = response ? response.status : 'unknown';
        return { ok: false, error: `HTTP ${status}` };
      }

      if (typeof response.text === 'function') {
        const text = await response.text().catch(() => '');
        if (text) {
          try {
            const parsed = JSON.parse(text);
            if (
              parsed &&
              typeof parsed === 'object' &&
              (parsed.ok === false || parsed.status === 'error' || Boolean(parsed.error))
            ) {
              return { ok: false, error: parsed.error || 'Server rejected payload' };
            }
          } catch (_) {
            // プレーンテキスト応答の2xxは成功扱い
          }
        }
      }

      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  }

  /**
   * 実施データを送信する。失敗時は localStorage の送信待ちキューに保存する。
   */
  async function submitRecord(payload, options) {
    const opts = options || {};
    const res = await postPayload(payload, opts);
    if (res.ok) {
      return { ok: true, queued: false };
    }

    const queuedEntry = enqueueRecord(payload, {
      storage: opts.storage,
      historyId: opts.historyId
    });
    return {
      ok: false,
      queued: true,
      queueId: queuedEntry.queueId,
      error: res.error
    };
  }

  /**
   * 送信待ちキュー内の未送信データを順次自動再送する
   */
  async function flushPendingQueue(options) {
    const opts = options || {};
    const useDefaultLock = !opts.storage;
    if (useDefaultLock && isFlushingDefault) {
      return { attempted: 0, sent: 0, remaining: getPendingQueue(opts.storage).length, sentHistoryIds: [] };
    }

    if (useDefaultLock) {
      isFlushingDefault = true;
    }

    try {
      const initialQueue = getPendingQueue(opts.storage);
      if (initialQueue.length === 0) {
        return { attempted: 0, sent: 0, remaining: 0, sentHistoryIds: [] };
      }

      let sent = 0;
      const sentHistoryIds = [];
      const failedIds = new Set();

      for (const item of initialQueue) {
        if (!item || !item.payload) {
          removeQueueItem(item && item.queueId, opts.storage);
          continue;
        }
        const res = await postPayload(item.payload, opts);
        if (res.ok) {
          sent += 1;
          if (item.historyId) {
            sentHistoryIds.push(item.historyId);
          }
          removeQueueItem(item.queueId, opts.storage);
        } else {
          failedIds.add(item.queueId);
        }
      }

      const remaining = getPendingQueue(opts.storage).length;
      return {
        attempted: initialQueue.length,
        sent,
        remaining,
        sentHistoryIds
      };
    } finally {
      if (useDefaultLock) {
        isFlushingDefault = false;
      }
    }
  }

  function removeQueueItem(queueId, customStorage) {
    const current = getPendingQueue(customStorage);
    const next = current.filter((item) => item && item.queueId !== queueId);
    savePendingQueue(next, customStorage);
  }

  function sendGeneratedMenu(payload, options) {
    return submitRecord(payload, options);
  }

  const exported = {
    ENDPOINT_URL,
    SHARED_KEY,
    NOTIFY_EMAIL,
    EVENT_TYPE_GENERATED,
    ATHLETE_CODES,
    QUEUE_STORAGE_KEY,
    SEND_START_DATE,
    SEND_GATE_MESSAGE,
    tokyoDateString,
    isSendEnabled,
    isValidAthleteCode,
    normalizeAthleteCode,
    parseAthleteCodeFromSearch,
    formatLocalDate,
    buildRecordPayload,
    buildGeneratedMenuPayload,
    getPendingQueue,
    savePendingQueue,
    enqueueRecord,
    postPayload,
    submitRecord,
    sendGeneratedMenu,
    flushPendingQueue
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.WarmupApp = root.WarmupApp || {};
    root.WarmupApp.Sync = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
