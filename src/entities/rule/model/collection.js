import { compile } from './compile.js';
import { checkBodies } from './limits.js';

export function newDraft() {
  const side = () => ({ headers: '', replace: false, body: '' });
  return { name: '', url: '', method: 'ANY', request: side(), response: side() };
}

export function forStorage(draft) {
  const clear = (side) => (!side.replace && side.body ? { ...side, body: '' } : side);
  const request = clear(draft.request);
  const response = clear(draft.response);
  return request === draft.request && response === draft.response
    ? draft
    : { ...draft, request, response };
}

export function readRecord(raw = {}) {
  if (Array.isArray(raw.rules)) return raw;
  const rules = raw.draft ? [{ id: 'legacy', enabled: !!raw.active, draft: raw.draft }] : [];
  return { rules, error: raw.error || '' };
}

export function changeRules(rules, action) {
  const { id, type } = action;
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,160}$/.test(id))
    throw new Error('Некорректный идентификатор правила.');
  if (type === 'toggle' && typeof action.enabled !== 'boolean')
    throw new Error('Некорректное состояние правила.');
  const entry = rules.find((rule) => rule.id === id);
  if (!entry && type !== 'create') throw new Error('Правило больше не существует.');
  if (type === 'remove') return rules.filter((rule) => rule.id !== id);
  if (type === 'toggle') {
    if (action.enabled && !entry.enabled) checkBodies(entry.draft);
    return rules.map((rule) => (rule.id === id ? { ...rule, enabled: action.enabled } : rule));
  }

  if (type !== 'create' && type !== 'save') throw new Error('Неизвестная команда.');
  compile(action.draft);
  const draft = forStorage(action.draft);
  checkBodies(draft, entry?.draft);
  if (type === 'create') {
    if (entry) throw new Error('Запрос уже добавлен.');
    return [...rules, { id, enabled: true, draft }];
  }
  return rules.map((rule) => (rule.id === id ? { ...rule, draft } : rule));
}

export function activeRules(entries) {
  const result = [];
  for (const entry of entries) {
    if (!entry.enabled) continue;
    const rule = compile(entry.draft);
    const conflict = result.some(
      (other) =>
        other.url === rule.url &&
        (other.method === rule.method || other.method === 'ANY' || rule.method === 'ANY'),
    );
    if (conflict)
      throw new Error(
        'Уже включено правило для этого URL и метода. Измените метод или выключите другое правило.',
      );
    result.push(rule);
  }
  return result;
}

export function matchRule(rules, request) {
  return rules?.find(
    (rule) => rule.url === request.url && (rule.method === 'ANY' || rule.method === request.method),
  );
}
