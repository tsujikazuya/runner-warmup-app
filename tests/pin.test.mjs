import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Pin = require('../src/pin.js');

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
}

// 選手コード → PIN の対応表（仕様）
const EXPECTED_ATHLETE_PINS = {
  H001: '3814',
  H002: '5279',
  H003: '6941',
  H004: '2468',
  H005: '8153',
  H006: '4726',
  H007: '9582',
  H008: '6137',
  H009: '3294',
  H010: '7649'
};

test('APP_PIN はスタッフ用マスターPIN（4桁）で、値は 2027', () => {
  assert.match(Pin.APP_PIN, /^[0-9]{4}$/);
  assert.equal(Pin.APP_PIN, '2027');
});

test('ATHLETE_PINS は仕様どおりの対応表で、全て4桁・重複なし・マスターPINと一致しない', () => {
  assert.deepEqual(Pin.ATHLETE_PINS, EXPECTED_ATHLETE_PINS);
  const pins = Object.values(Pin.ATHLETE_PINS);
  assert.equal(pins.length, 10);
  pins.forEach((pin) => assert.match(pin, /^[0-9]{4}$/));
  assert.equal(new Set(pins).size, pins.length);
  assert.equal(pins.includes(Pin.APP_PIN), false);
});

test('athleteCodeForPin は各選手PINから選手コードを返し、不明なPINは null', () => {
  for (const [code, pin] of Object.entries(EXPECTED_ATHLETE_PINS)) {
    assert.equal(Pin.athleteCodeForPin(pin), code);
    assert.equal(Pin.athleteCodeForPin(' ' + pin + ' '), code);
  }
  assert.equal(Pin.athleteCodeForPin(Pin.APP_PIN), null);
  assert.equal(Pin.athleteCodeForPin('0000'), null);
  assert.equal(Pin.athleteCodeForPin(''), null);
  assert.equal(Pin.athleteCodeForPin(null), null);
  assert.equal(Pin.athleteCodeForPin(3814), null);
});

test('resolvePin はマスターPINをスタッフ、選手PINを選手固定として解決する', () => {
  assert.deepEqual(Pin.resolvePin(Pin.APP_PIN), { mode: 'staff' });
  assert.deepEqual(Pin.resolvePin(' ' + Pin.APP_PIN + ' '), { mode: 'staff' });
  for (const [code, pin] of Object.entries(EXPECTED_ATHLETE_PINS)) {
    assert.deepEqual(Pin.resolvePin(pin), { mode: 'athlete', athleteCode: code });
  }
  assert.equal(Pin.resolvePin('0000'), null);
  assert.equal(Pin.resolvePin(''), null);
  assert.equal(Pin.resolvePin('123'), null);
  assert.equal(Pin.resolvePin(null), null);
  assert.equal(Pin.resolvePin(undefined), null);
  assert.equal(Pin.resolvePin(2027), null);
});

test('verifyPin はマスターPINと選手PINだけを通す', () => {
  assert.equal(Pin.verifyPin(Pin.APP_PIN), true);
  assert.equal(Pin.verifyPin('3814'), true);
  assert.equal(Pin.verifyPin('0000'), false);
  assert.equal(Pin.verifyPin(''), false);
  assert.equal(Pin.verifyPin(null), false);
  assert.equal(Pin.verifyPin(2027), false);
});

test('unlockWithPin で選手PINを使うと選手固定のまま解除状態が保持される', () => {
  const storage = createMemoryStorage();
  assert.equal(Pin.isUnlocked(storage), false);
  assert.equal(Pin.getLock(storage), null);

  const lock = Pin.unlockWithPin('6941', storage);
  assert.deepEqual(lock, { mode: 'athlete', athleteCode: 'H003' });
  assert.equal(Pin.isUnlocked(storage), true);
  assert.deepEqual(Pin.getLock(storage), { mode: 'athlete', athleteCode: 'H003' });

  const other = createMemoryStorage();
  assert.equal(Pin.isUnlocked(other), false);
  assert.equal(Pin.getLock(other), null);
});

test('unlockWithPin でマスターPINを使うとスタッフモードで解除される', () => {
  const storage = createMemoryStorage();
  const lock = Pin.unlockWithPin(Pin.APP_PIN, storage);
  assert.deepEqual(lock, { mode: 'staff' });
  assert.deepEqual(Pin.getLock(storage), { mode: 'staff' });
});

test('unlockWithPin は間違ったPINでは解除しない', () => {
  const storage = createMemoryStorage();
  assert.equal(Pin.unlockWithPin('0000', storage), null);
  assert.equal(Pin.isUnlocked(storage), false);
  assert.equal(Pin.getLock(storage), null);
});

test('unlock(storage) は従来互換でスタッフモードとして解除する', () => {
  const storage = createMemoryStorage();
  Pin.unlock(storage);
  assert.equal(Pin.isUnlocked(storage), true);
  assert.deepEqual(Pin.getLock(storage), { mode: 'staff' });
});

test('getLock は旧形式の値 1 をスタッフモードとして読み取る', () => {
  const storage = createMemoryStorage();
  storage.setItem(Pin.SESSION_KEY, '1');
  assert.deepEqual(Pin.getLock(storage), { mode: 'staff' });
  assert.equal(Pin.isUnlocked(storage), true);
});
