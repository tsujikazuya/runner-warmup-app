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

test('APP_PIN は4桁の数字で定義されている', () => {
  assert.match(Pin.APP_PIN, /^[0-9]{4}$/);
});

test('verifyPin は正しいPINだけを通し、前後の空白は許容する', () => {
  assert.equal(Pin.verifyPin(Pin.APP_PIN), true);
  assert.equal(Pin.verifyPin(' ' + Pin.APP_PIN + ' '), true);
  assert.equal(Pin.verifyPin('0000'), Pin.APP_PIN === '0000');
  assert.equal(Pin.verifyPin(''), false);
  assert.equal(Pin.verifyPin('123'), false);
  assert.equal(Pin.verifyPin(null), false);
  assert.equal(Pin.verifyPin(undefined), false);
  assert.equal(Pin.verifyPin(2027), false);
});

test('unlock すると isUnlocked が true になり、別のストレージでは false のまま', () => {
  const storage = createMemoryStorage();
  assert.equal(Pin.isUnlocked(storage), false);
  Pin.unlock(storage);
  assert.equal(Pin.isUnlocked(storage), true);
  assert.equal(storage.getItem(Pin.SESSION_KEY), '1');
  const other = createMemoryStorage();
  assert.equal(Pin.isUnlocked(other), false);
});
