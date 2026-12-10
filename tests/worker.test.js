import assert from 'node:assert/strict';
import { it } from 'node:test';
import { newDraft } from '../src/entities/rule/index.js';
const events = {},
  attached = new Set(),
  local = {},
  session = {};
const hook = (key) => ({
  addListener: (fn) => {
    events[key] = fn;
  },
});
let accessLevel,
  failWrite = false;
const area = (store) => ({
  get: async (key) =>
    key === null ? structuredClone(store) : { [key]: structuredClone(store[key]) },
  set: async (data) => {
    if (failWrite && store === session) {
      failWrite = false;
      throw Error('storage busy');
    }
    Object.assign(store, structuredClone(data));
  },
  remove: async (key) => {
    delete store[key];
  },
});
globalThis.chrome = {
  runtime: {
    id: 'test',
    getURL: (path) => 'chrome-extension://test/' + path,
    onMessage: hook('message'),
  },
  storage: {
    local: {
      ...area(local),
      setAccessLevel: async (o) => {
        accessLevel = o.accessLevel;
      },
    },
    session: area(session),
  },
  action: { onClicked: hook('click'), setBadgeText: async () => {} },
  tabs: { onRemoved: hook('close') },
  debugger: {
    onEvent: hook('pause'),
    onDetach: hook('detach'),
    getTargets: async () =>
      [1, 2].map((tabId) => ({ type: 'page', tabId, url: 'https://example.test' })),
    attach: async ({ tabId }) => {
      attached.add(tabId);
    },
    detach: async ({ tabId }) => {
      attached.delete(tabId);
    },
    sendCommand: async ({ tabId }) => {
      if (!attached.has(tabId)) throw Error('detached');
    },
  },
};
const sender = { id: 'test', url: 'chrome-extension://test/popup.html' };
const send = (tabId, type, fields = {}) =>
  new Promise((resolve) => events.message({ tabId, type, ...fields }, sender, resolve));
const draft = { ...newDraft(), url: 'https://example.test/orders', name: 'Orders' };
draft.response.statusCode = '403';

it('проверяет отправителя, хранение, изоляцию вкладок и откат записи', async () => {
  await import('../background.js');
  for (const denied of [
    { ...sender, id: 'other' },
    { ...sender, url: 'https://example.test/' },
  ]) {
    assert.equal(
      events.message({ tabId: 1, type: 'view' }, denied, () => assert.fail('unexpected reply')),
      undefined,
    );
  }
  assert.equal((await send(1, 'create', { id: 'orders', draft })).value.rules.length, 1);
  assert.equal(accessLevel, 'TRUSTED_CONTEXTS');
  assert.equal((await send(2, 'view')).value.rules[0].enabled, false);
  assert.match((await send(42, 'toggle', { id: 'orders', enabled: true })).error, /HTTP/);
  await send(2, 'toggle', { id: 'orders', enabled: true });
  const saved = structuredClone(local);
  const { sessions } = await import('../src/app/background/interception.js');
  const originalSessions = [sessions.get(1), sessions.get(2)];
  const savedTabs = structuredClone(session);
  const oversized = structuredClone(draft);
  Object.assign(oversized.response, { replace: true, body: 'x'.repeat(1048577) });
  assert.match((await send(1, 'save', { id: 'orders', draft: oversized })).error, /1 МиБ/);
  assert.match((await send(1, 'create', { id: 'large', draft: oversized })).error, /1 МиБ/);
  assert.deepEqual(local, saved);
  assert.deepEqual(session, savedTabs);
  assert.equal(sessions.get(1), originalSessions[0]);
  assert.equal(sessions.get(2), originalSessions[1]);
  failWrite = true;
  assert.equal((await send(1, 'remove', { id: 'orders' })).error, 'storage busy');
  assert.deepEqual(local, saved);
  assert.deepEqual([...attached].sort(), [1, 2]);
  await events.close(1);
  assert.equal((await send(2, 'view')).value.rules[0].enabled, true);
  assert.equal((await send(1, 'view')).value.rules[0].enabled, false);
  await send(2, 'remove', { id: 'orders' });
  assert.equal((await send(1, 'view')).value.rules.length, 0);
  Object.assign(local, saved);
  for (const k of Object.keys(session)) delete session[k];
  const restarted = (await send(2, 'view')).value.rules;
  assert.equal(restarted[0].draft.name, 'Orders');
  assert.equal(restarted[0].enabled, false);
});

it('останавливает перехват при сбое записи и повторной настройки отладчика', async () => {
  await import('../background.js');
  const original = chrome.debugger.sendCommand;
  const { sessions } = await import('../src/app/background/interception.js');
  const other = { ...draft, url: 'https://example.test/products' };
  assert.ok((await send(1, 'create', { id: 'rollback-base', draft })).value);
  let enableCalls = 0;
  chrome.debugger.sendCommand = async (target, method, params) => {
    if (method === 'Fetch.enable' && ++enableCalls === 2) throw Error('simulated rollback failure');
    return original(target, method, params);
  };
  try {
    failWrite = true;
    assert.match(
      (await send(1, 'create', { id: 'other', draft: other })).error,
      /Перехват отключён/,
    );
    assert.equal(attached.has(1), false);
    assert.equal(sessions.has(1), false);
    const view = (await send(1, 'view')).value;
    assert.ok(view.error);
    assert.ok(view.rules.some((rule) => rule.id === 'rollback-base'));
    assert.ok(view.rules.every((rule) => !rule.enabled && rule.id !== 'other'));
  } finally {
    chrome.debugger.sendCommand = original;
  }
});
