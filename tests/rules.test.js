import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  activeRules,
  changeRules,
  decide,
  matchRule,
  newDraft,
  patterns,
  readRecord,
} from '../src/entities/rule/index.js';

function create(id, path, method = 'ANY') {
  const draft = newDraft();
  draft.url = 'https://example.test' + path;
  draft.method = method;
  draft.response.statusCode = '403';
  return { type: 'create', id, draft };
}

describe('Правила вкладки', () => {
  it('переносит сохранённое правило предыдущей версии', () => {
    const { draft } = create('first', '/first');
    const record = readRecord({ active: true, draft });
    assert.deepEqual(record.rules, [{ id: 'legacy', enabled: true, draft }]);
  });

  it('подбирает разные правила для GET и POST одного URL', () => {
    let rules = changeRules([], create('one', '/orders', 'GET'));
    rules = changeRules(rules, create('two', '/orders', 'POST'));
    const compiled = activeRules(rules);
    for (const method of ['GET', 'POST']) {
      assert.equal(matchRule(compiled, { url: rules[0].draft.url, method }).method, method);
    }
    assert.throws(
      () => activeRules(changeRules(rules, create('three', '/orders'))),
      /Уже включено/,
    );
  });

  it('выключает только выбранное правило', () => {
    let rules = changeRules([], create('one', '/orders'));
    rules = changeRules(rules, create('two', '/products'));
    rules = changeRules(rules, { type: 'toggle', id: 'one', enabled: false });
    assert.deepEqual(
      activeRules(rules).map((rule) => rule.url),
      ['https://example.test/products'],
    );
    assert.equal(rules.length, 2);
  });

  it('подменяет тело при пустой HTTP reason phrase', () => {
    const action = create('one', '/products');
    action.draft.response = { replace: true, body: 'тест', headers: '', statusCode: '' };
    const [rule] = activeRules(changeRules([], action));
    const change = decide(rule, {
      requestId: '1',
      resourceType: 'Fetch',
      request: { url: rule.url, method: 'GET' },
      responseStatusCode: 200,
      responseStatusText: '',
      responseHeaders: [],
    });
    assert.equal(change.method, 'Fetch.fulfillRequest');
    assert.equal(change.params.responseCode, 200);
    assert.ok(!('responsePhrase' in change.params));
    assert.equal(Buffer.from(change.params.body, 'base64').toString(), 'тест');
  });
});

it('сопоставляет URL с буквальными ? и * для Fetch и XHR', () => {
  const action = create('orders', '/api/orders?x=1&tag=a*b');
  const rules = activeRules(changeRules([], action));
  const [rule] = rules;
  const urlPattern = String.raw`https://example.test/api/orders\?x=1&tag=a\*b`;
  assert.deepEqual(patterns(rule), ['XHR', 'Fetch', 'Document'].map((resourceType) => ({
    urlPattern, resourceType, requestStage: 'Response',
  })));
  assert.equal(matchRule(rules, { url: rule.url, method: 'GET' }), rule);
  for (const url of [rule.url.replace('?','Z'), rule.url.replace('*','zz'), rule.url.replace('x=1','x=2')]) {
    assert.equal(matchRule(rules, { url, method: 'GET' }), undefined);
  }
});

it('подменяет ответ при открытии URL как документа', () => {
  const action = create('posts', '/posts', 'GET');
  Object.assign(action.draft.response, { replace: true, body: '[]', statusCode: '404' });
  const [rule] = activeRules(changeRules([], action));
  const change = decide(rule, {
    requestId: 'posts',
    resourceType: 'Document',
    request: { url: rule.url, method: 'GET' },
    responseStatusCode: 304,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
  });

  assert.equal(change.method, 'Fetch.fulfillRequest');
  assert.equal(change.params.responseCode, 404);
  assert.equal(Buffer.from(change.params.body, 'base64').toString(), '[]');
  assert.ok(change.params.responseHeaders.some(
    ({ name, value }) => name === 'Content-Security-Policy' && value.includes('sandbox'),
  ));
});

it('возвращает пустое тело для явно заданного статуса ошибки', () => {
  for (const [originalStatus, status] of [[200, 401], [304, 404], [401, 401], [200, 500]]) {
    const action = create('comments', '/comments', 'GET');
    action.draft.response.statusCode = String(status);
    const [rule] = activeRules(changeRules([], action));
    const change = decide(rule, {
      requestId: 'comments',
      resourceType: 'Document',
      request: { url: rule.url, method: 'GET' },
      responseStatusCode: originalStatus,
      responseHeaders: [
        { name: 'Content-Length', value: '10' },
        { name: 'ETag', value: '"original"' },
        { name: 'Content-Type', value: 'application/json' },
      ],
    });

    assert.equal(change.method, 'Fetch.fulfillRequest');
    assert.equal(change.params.responseCode, status);
    assert.equal(change.params.body, '');
    assert.deepEqual(change.params.responseHeaders, [
      { name: 'Content-Type', value: 'application/json' },
    ]);
  }
});
