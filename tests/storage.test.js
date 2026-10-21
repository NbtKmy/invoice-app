import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/storage.js';

test('保存して読める', () => {
  const map = new Map();
  const store = createStore({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) });
  store.set('a', '1');
  assert.equal(store.get('a'), '1');
  assert.equal(store.get('none'), null);
});

test('localStorage が例外を投げても動く', () => {
  const store = createStore({
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
  });
  assert.doesNotThrow(() => store.set('a', '1'));
  assert.equal(store.get('a'), null);
});

test('localStorage 自体が無くても動く', () => {
  const store = createStore(undefined);
  assert.doesNotThrow(() => store.set('a', '1'));
  assert.equal(store.get('a'), null);
});

test('remove で保存した値が消える', () => {
  const map = new Map();
  const store = createStore({
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  });
  store.set('a', '1');
  store.remove('a');
  assert.equal(store.get('a'), null);
});

test('remove も localStorage が例外を投げたり無かったりしても動く', () => {
  const blocked = createStore({ removeItem: () => { throw new Error('blocked'); } });
  assert.doesNotThrow(() => blocked.remove('a'));
  assert.doesNotThrow(() => createStore(undefined).remove('a'));
});
