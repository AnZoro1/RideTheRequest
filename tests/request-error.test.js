import assert from 'node:assert/strict';
import { it } from 'node:test';
import { newDraft, compile } from '../src/entities/rule/index.js';
import { resumeRequest, sessions } from '../src/app/background/interception.js';

it('отменяет исходящий запрос по умолчанию и допускает явную отправку оригинала', async () => {
  const tabId = 1;
  const draft = newDraft();
  draft.url = 'https://example.test/orders';
  draft.request.headers = 'X-QA: test';
  const event = {
    requestId: 'fixture',
    resourceType: 'Fetch',
    request: { url: draft.url, method: 'GET', headers: {} },
  };
  const calls = [];
  globalThis.chrome = {
    debugger: {
      sendCommand: async (_source, method, params) => {
        calls.push({ method, params });
        if (params.headers) throw Error('rejected edit');
      },
    },
  };
  for (const [mode, expected] of [
    [undefined, 'Fetch.failRequest'],
    ['block', 'Fetch.failRequest'],
    ['continue', 'Fetch.continueRequest'],
  ]) {
    calls.length = 0;
    draft.request.onError = mode;
    sessions.set(tabId, [compile(draft)]);
    await assert.rejects(resumeRequest({ tabId }, event, Promise.resolve()), /rejected edit/);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].method, expected);
    assert.ok(!calls[1].params.headers);
  }
  draft.request.onError = 'block';
  sessions.set(tabId, [compile(draft)]);
  calls.length = 0;
  chrome.debugger.sendCommand = async (_source, method) => {
    calls.push(method);
    throw Error('command failed');
  };
  await assert.rejects(resumeRequest({ tabId }, event, Promise.resolve()), /command failed/);
  assert.deepEqual(calls, ['Fetch.continueRequest', 'Fetch.failRequest']);
  sessions.clear();
});
