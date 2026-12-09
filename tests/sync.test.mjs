import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Generator = require('../src/generator.js');
const Sync = require('../src/sync.js');

function createMockStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    }
  };
}

const sampleProgram = Generator.generateProgram({
  fatigue: 4,
  painSites: ['achilles', 'calf'],
  painLevel: 3,
  sleepHours: 7.5,
  sleepQuality: 'normal',
  restingHr: 50,
  baselineHr: 49,
  menstrualStatus: 'normal',
  anemiaSign: 'none',
  purpose: 'jog',
  availableMinutes: 15
});

test('定数（ENDPOINT_URL・SHARED_KEY・ATHLETE_CODES）が仕様どおり定義されている', () => {
  assert.equal(
    Sync.ENDPOINT_URL,
    'https://script.google.com/macros/s/AKfycbxl33KSd4UzWu2f1Crbm2CGNixNxL6sVwDnThMpM81kcIdudj8d-JsiHIWPX98NenBs/exec'
  );
  assert.equal(Sync.SHARED_KEY, 'hagoromo-wup-2026');
  assert.deepEqual(Sync.ATHLETE_CODES, ['H001', 'H002', 'H003', 'H004', 'H005', 'H006', 'H007', 'H008', 'H009', 'H010']);
});

test('URLパラメータ ?a=H001〜H010 から選手コードを正しく受け取り、未指定や範囲外はnullを返す', () => {
  assert.equal(Sync.parseAthleteCodeFromSearch('?a=H001'), 'H001');
  assert.equal(Sync.parseAthleteCodeFromSearch('?a=h005'), 'H005');
  assert.equal(Sync.parseAthleteCodeFromSearch('?foo=1&a=H003&bar=2'), 'H003');
  assert.equal(Sync.parseAthleteCodeFromSearch(''), null);
  assert.equal(Sync.parseAthleteCodeFromSearch('?a='), null);
  assert.equal(Sync.parseAthleteCodeFromSearch('?a=H006'), 'H006');
  assert.equal(Sync.parseAthleteCodeFromSearch('?a=H010'), 'H010');
  assert.equal(Sync.parseAthleteCodeFromSearch('?a=H011'), null);
  assert.equal(Sync.parseAthleteCodeFromSearch('?a=INVALID'), null);
});

test('buildRecordPayload が必須15項目を正しい形式で構築する', () => {
  const payload = Sync.buildRecordPayload({
    athleteCode: 'H002',
    program: sampleProgram,
    completed: true,
    date: '2026-12-02'
  });

  const expectedKeys = [
    'key',
    'athleteCode',
    'date',
    'fatigue',
    'pains',
    'sleepHours',
    'sleepQuality',
    'restingHr',
    'menstruation',
    'anemiaSigns',
    'purpose',
    'minutes',
    'menuSummary',
    'adjustments',
    'completed'
  ];

  assert.deepEqual(Object.keys(payload), expectedKeys);
  assert.equal(payload.key, 'hagoromo-wup-2026');
  assert.equal(payload.athleteCode, 'H002');
  assert.equal(payload.date, '2026-12-02');
  assert.equal(payload.fatigue, 4);
  assert.deepEqual(payload.pains, [
    { site: 'アキレス腱', level: 3 },
    { site: 'ふくらはぎ', level: 3 }
  ]);
  assert.equal(payload.sleepHours, 7.5);
  assert.equal(payload.sleepQuality, '普通');
  assert.equal(payload.restingHr, 50);
  assert.equal(payload.menstruation, '通常期');
  assert.equal(payload.anemiaSigns, 'なし');
  assert.equal(payload.purpose, 'ジョグ');
  assert.equal(payload.minutes, 15);
  assert.ok(typeof payload.menuSummary === 'string' && payload.menuSummary.length > 0);
  assert.ok(Array.isArray(payload.adjustments) && payload.adjustments.length > 0);
  assert.equal(payload.completed, true);
});

test('痛みなし・安静時心拍数未入力でも buildRecordPayload が安全に構築される', () => {
  const noPainProgram = Generator.generateProgram({
    fatigue: 2,
    painSites: ['none'],
    painLevel: 0,
    sleepHours: 8,
    sleepQuality: 'good',
    restingHr: '',
    menstrualStatus: 'normal',
    anemiaSign: 'none',
    purpose: 'light',
    availableMinutes: 10
  });

  const payload = Sync.buildRecordPayload({
    athleteCode: 'H001',
    program: noPainProgram,
    completed: true,
    date: '2026-12-02'
  });

  assert.deepEqual(payload.pains, []);
  assert.equal(payload.restingHr, null);
  assert.equal(payload.minutes, 10);
});

test('submitRecord 成功時: ENDPOINT_URL へ Content-Type: text/plain で JSON を POST しキューには残らない', async () => {
  const storage = createMockStorage();
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({ ok: true });
      }
    };
  };

  const payload = Sync.buildRecordPayload({
    athleteCode: 'H003',
    program: sampleProgram,
    completed: true,
    date: '2026-12-02'
  });

  const result = await Sync.submitRecord(payload, {
    fetchFn: mockFetch,
    storage,
    historyId: 'rec_test_1'
  });

  assert.equal(result.ok, true);
  assert.equal(result.queued, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, Sync.ENDPOINT_URL);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['Content-Type'], 'text/plain');
  assert.deepEqual(JSON.parse(calls[0].init.body), payload);
  assert.equal(Sync.getPendingQueue(storage).length, 0);
});

test('submitRecord 失敗時（ネットワークエラー・HTTPエラー・GASエラー応答）: localStorage 送信待ちキューに保存される', async () => {
  const storage = createMockStorage();
  const payload = Sync.buildRecordPayload({
    athleteCode: 'H004',
    program: sampleProgram,
    completed: true,
    date: '2026-12-02'
  });

  // 1. ネットワークエラー
  const resNet = await Sync.submitRecord(payload, {
    fetchFn: async () => {
      throw new Error('Network offline');
    },
    storage,
    historyId: 'rec_net'
  });
  assert.equal(resNet.ok, false);
  assert.equal(resNet.queued, true);

  // 2. HTTP 500
  const res500 = await Sync.submitRecord(payload, {
    fetchFn: async () => ({ ok: false, status: 500, async text() { return 'error'; } }),
    storage,
    historyId: 'rec_500'
  });
  assert.equal(res500.ok, false);
  assert.equal(res500.queued, true);

  // 3. GAS JSONエラー応答
  const resGasErr = await Sync.submitRecord(payload, {
    fetchFn: async () => ({
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({ ok: false, error: 'invalid key' });
      }
    }),
    storage,
    historyId: 'rec_gas'
  });
  assert.equal(resGasErr.ok, false);
  assert.equal(resGasErr.queued, true);

  const queue = Sync.getPendingQueue(storage);
  assert.equal(queue.length, 3);
  assert.deepEqual(
    queue.map((q) => q.historyId),
    ['rec_net', 'rec_500', 'rec_gas']
  );
  assert.deepEqual(queue[0].payload, payload);
});

test('flushPendingQueue: 次回起動時にキュー内の未送信データを自動再送し、成功したものをキューから削除する', async () => {
  const storage = createMockStorage();
  const payload1 = Sync.buildRecordPayload({
    athleteCode: 'H001',
    program: sampleProgram,
    completed: true,
    date: '2026-12-01'
  });
  const payload2 = Sync.buildRecordPayload({
    athleteCode: 'H005',
    program: sampleProgram,
    completed: true,
    date: '2026-12-02'
  });

  await Sync.submitRecord(payload1, {
    fetchFn: async () => {
      throw new Error('offline');
    },
    storage,
    historyId: 'rec_1'
  });
  await Sync.submitRecord(payload2, {
    fetchFn: async () => {
      throw new Error('offline');
    },
    storage,
    historyId: 'rec_2'
  });
  assert.equal(Sync.getPendingQueue(storage).length, 2);

  // 次回起動時（オンライン復帰）の自動再送
  const sentBodies = [];
  const flushResult = await Sync.flushPendingQueue({
    storage,
    fetchFn: async (url, init) => {
      assert.equal(url, Sync.ENDPOINT_URL);
      assert.equal(init.headers['Content-Type'], 'text/plain');
      sentBodies.push(JSON.parse(init.body));
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({ ok: true });
        }
      };
    }
  });

  assert.equal(flushResult.attempted, 2);
  assert.equal(flushResult.sent, 2);
  assert.equal(flushResult.remaining, 0);
  assert.deepEqual(flushResult.sentHistoryIds, ['rec_1', 'rec_2']);
  assert.deepEqual(sentBodies, [payload1, payload2]);
  assert.equal(Sync.getPendingQueue(storage).length, 0);
});

test('flushPendingQueue 部分失敗時: 成功した項目のみキューから削除し、失敗した項目は残す', async () => {
  const storage = createMockStorage();
  const payload1 = Sync.buildRecordPayload({
    athleteCode: 'H001',
    program: sampleProgram,
    completed: true,
    date: '2026-12-01'
  });
  const payload2 = Sync.buildRecordPayload({
    athleteCode: 'H002',
    program: sampleProgram,
    completed: true,
    date: '2026-12-02'
  });

  Sync.enqueueRecord(payload1, { storage, historyId: 'rec_ok' });
  Sync.enqueueRecord(payload2, { storage, historyId: 'rec_fail' });

  let callCount = 0;
  const flushResult = await Sync.flushPendingQueue({
    storage,
    fetchFn: async () => {
      callCount += 1;
      if (callCount === 1) {
        return { ok: true, status: 200, async text() { return 'OK'; } };
      }
      throw new Error('temporary failure');
    }
  });

  assert.equal(flushResult.attempted, 2);
  assert.equal(flushResult.sent, 1);
  assert.equal(flushResult.remaining, 1);
  assert.deepEqual(flushResult.sentHistoryIds, ['rec_ok']);

  const remaining = Sync.getPendingQueue(storage);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].historyId, 'rec_fail');
  assert.equal(remaining[0].payload.athleteCode, 'H002');
});

test('buildGeneratedMenuPayload がメニュー作成直後の自動メール通知用ペイロードを構築する', () => {
  const highFatigueProgram = Generator.generateProgram({
    fatigue: 8,
    painSites: ['knee'],
    painLevel: 5,
    sleepHours: 6,
    sleepQuality: 'bad',
    restingHr: 58,
    baselineHr: 48,
    menstrualStatus: 'normal',
    anemiaSign: 'none',
    purpose: 'point',
    availableMinutes: 15
  });

  const payload = Sync.buildGeneratedMenuPayload({
    athleteCode: 'H004',
    program: highFatigueProgram,
    date: '2026-12-02'
  });

  assert.equal(payload.eventType, 'menu_generated');
  assert.equal(payload.notifyEmail, 'tsuji.kazuya@gmail.com');
  assert.equal(payload.key, Sync.SHARED_KEY);
  assert.equal(payload.athleteCode, 'H004');
  assert.equal(payload.completed, false);
  assert.equal(payload.staffConsult, true);
  assert.ok(Array.isArray(payload.staffNotices) && payload.staffNotices.length > 0);
  assert.ok(payload.menuSummary.length > 0);
  assert.ok(Array.isArray(payload.adjustments) && payload.adjustments.length > 0);
});

test('sendGeneratedMenu が ENDPOINT_URL へ自動送信し、失敗時はキューへ保存する', async () => {
  const storage = createMockStorage();
  const payload = Sync.buildGeneratedMenuPayload({
    athleteCode: 'H001',
    program: sampleProgram,
    date: '2026-12-02'
  });

  let sentBody = null;
  const okRes = await Sync.sendGeneratedMenu(payload, {
    storage,
    fetchFn: async (url, init) => {
      assert.equal(url, Sync.ENDPOINT_URL);
      assert.equal(init.method, 'POST');
      assert.equal(init.headers['Content-Type'], 'text/plain');
      sentBody = JSON.parse(init.body);
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({ ok: true, emailed: true });
        }
      };
    }
  });

  assert.equal(okRes.ok, true);
  assert.equal(sentBody.eventType, 'menu_generated');
  assert.equal(sentBody.notifyEmail, 'tsuji.kazuya@gmail.com');
  assert.equal(Sync.getPendingQueue(storage).length, 0);

  const failRes = await Sync.sendGeneratedMenu(payload, {
    storage,
    fetchFn: async () => {
      throw new Error('offline');
    }
  });
  assert.equal(failRes.ok, false);
  assert.equal(failRes.queued, true);
  assert.equal(Sync.getPendingQueue(storage).length, 1);
});

test('送信ゲート: Asia/Tokyo の日付で 2027-03-01 から送信可能になる', () => {
  assert.equal(Sync.SEND_START_DATE, '2027-03-01');
  assert.equal(Sync.SEND_GATE_MESSAGE, '3月から送信できます');
  // 2027-02-28 23:59:59 JST = 2027-02-28T14:59:59Z → まだ送信不可
  assert.equal(Sync.tokyoDateString(new Date('2027-02-28T14:59:59Z')), '2027-02-28');
  assert.equal(Sync.isSendEnabled(new Date('2027-02-28T14:59:59Z')), false);
  // 2027-03-01 00:00:00 JST = 2027-02-28T15:00:00Z → 送信可能
  assert.equal(Sync.tokyoDateString(new Date('2027-02-28T15:00:00Z')), '2027-03-01');
  assert.equal(Sync.isSendEnabled(new Date('2027-02-28T15:00:00Z')), true);
  // 2026年内は送信不可
  assert.equal(Sync.isSendEnabled(new Date('2026-12-31T14:59:59Z')), false);
});
