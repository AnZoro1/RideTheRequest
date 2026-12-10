import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { newDraft, compile } from '../src/entities/rule/index.js';
import { migrate, planChange, tabView } from '../src/entities/rule/model/library.js';

const draft = (name, url = 'https://example.test/orders') => ({
  ...newDraft(),
  name,
  url,
  response: { headers: '', replace: false, body: '', statusCode: '403' },
});
describe('Общий каталог', () => {
  it('сохраняет имя и изолирует переключатели двух вкладок', () => {
    const add = planChange([], {}, { tabId: 1, type: 'create', id: 'one', draft: draft('Ошибка') });
    assert.equal(add.library[0].draft.name, 'Ошибка');
    assert.ok(!('enabled' in add.library[0]));
    assert.equal(tabView(add.library).rules[0].enabled, false);
    const enabled = planChange(add.library, add.changedTabs, {
      tabId: 2,
      type: 'toggle',
      id: 'one',
      enabled: true,
    });
    assert.deepEqual(Object.keys(enabled.changedTabs), ['tab-2']);
    const tabs = { ...add.changedTabs, ...enabled.changedTabs };
    const save = planChange(add.library, tabs, {
      tabId: 1,
      type: 'save',
      id: 'one',
      draft: draft('Временный отказ'),
    });
    assert.deepEqual(
      save.configurations.map((t) => t.tabId),
      [1, 2],
    );
    const del = planChange(save.library, tabs, { tabId: 2, type: 'remove', id: 'one' });
    assert.deepEqual(del.library, []);
    assert.ok(Object.values(del.changedTabs).every((t) => t.enabledIds.length === 0));
  });

  it('повторный перенос сохраняет оба одноимённых старых идентификатора', () => {
    const records = {
      'tab-1': { draft: draft('Первый'), active: true },
      'tab-2': { draft: draft('Второй'), active: false },
    };
    const first = migrate([], records);
    const repeated = migrate(first.library, records);
    assert.deepEqual(first, repeated);
    assert.equal(first.library.length, 2);
    assert.deepEqual(
      tabView(first.library, first.tabs['tab-1']).rules.map((x) => x.enabled),
      [true, false],
    );
  });

  it('проверяет конфликт также в другой активной вкладке', () => {
    const library = [
      { id: 'one', draft: draft('A') },
      { id: 'two', draft: draft('B', 'https://example.test/products') },
    ];
    assert.throws(
      () =>
        planChange(
          library,
          { 'tab-2': { enabledIds: ['one', 'two'] } },
          { type: 'save', tabId: 1, id: 'two', draft: draft('B') },
        ),
      /Уже включено/,
    );
  });

  it('отклоняет некорректные поля на стороне обработчика', () => {
    assert.throws(() => compile({ ...draft('A'), url: 'file:///example.json' }), /HTTP/);
    assert.throws(() => compile(draft('а'.repeat(121))), /название/);
    assert.throws(
      () => compile({ ...draft('A'), response: { headers: {}, body: 0, replace: 'on' } }),
      /Некорректные/,
    );
    assert.throws(
      () => planChange([], {}, { type: 'create', tabId: 1, id: 'bad id', draft: draft('A') }),
      /идентификатор/,
    );
  });
});

it('очищает скрытые тела при сохранении и переносе старых правил', () => {
  const sample = draft('Проверка');
  sample.request.body = 'несохранённое тело запроса';
  sample.response.body = 'несохранённое тело ответа';
  const legacy = { id: 'one', draft: sample };
  const cleaned = planChange([], {}, { tabId: 1, type: 'create', ...legacy }).library;
  assert.equal(cleaned[0].draft.request.body, '');
  assert.equal(cleaned[0].draft.response.body, '');
  assert.deepEqual(migrate([legacy], {}).library, cleaned);
  assert.deepEqual(migrate([], { 'tab-1': { draft: sample } }).library[0].draft, cleaned[0].draft);
  sample.response.replace = true;
  const saved = planChange(cleaned, {}, { tabId: 1, type: 'save', ...legacy });
  assert.equal(saved.library[0].draft.response.body, sample.response.body);
  assert.equal(saved.library[0].draft.request.body, '');
});

it('проверяет UTF-8 на границе 1 МиБ для каждого тела', () => {
  for (const key of ['request', 'response']) {
    const sample = draft('Тело');
    const action = { type: 'create', tabId: 1, id: 'one', draft: sample };
    Object.assign(sample[key], { replace: true, body: 'я😀яя'.repeat(104857) + 'яяя' });
    assert.equal(Buffer.byteLength(sample[key].body), 1048576);
    assert.doesNotThrow(() => planChange([], {}, action));
    sample[key].body += 'a';
    assert.throws(() => planChange([], {}, action), /1 МиБ/);
    const legacy = [{ id: 'one', draft: structuredClone(sample) }];
    assert.throws(() => planChange(legacy, {}, { ...action, type: 'toggle', enabled: true }), /1 МиБ/);
    legacy[0].draft[key].body += 'a';
    assert.doesNotThrow(() => planChange(legacy, {}, { ...action, type: 'save' }));
    sample[key].replace = false;
    assert.equal(planChange([], {}, action).library[0].draft[key].body, '');
  }
});

it('учитывает заголовки и JSON-экранирование на границе 8 МиБ', () => {
  const sample = draft('Каталог');
  sample.request.headers = 'X-Pad: "';
  const library = [{ id: 'one', draft: sample }];
  sample.request.headers += 'x'.repeat(8 * 1048576 - Buffer.byteLength(JSON.stringify(library)));
  const action = { type: 'create', tabId: 1, ...library[0] };
  assert.doesNotThrow(() => planChange([], {}, action));
  sample.request.headers += 'x';
  assert.throws(() => planChange([], {}, action), /8 МиБ/);
  const legacy = structuredClone(library);
  legacy[0].draft.request.headers += 'x';
  assert.doesNotThrow(() => planChange(legacy, {}, { ...action, type: 'save' }));
  assert.deepEqual(planChange(legacy, {}, { ...action, type: 'remove' }).library, []);
});
