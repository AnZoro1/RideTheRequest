import { activeRules, changeRules, readRecord } from '../../entities/rule/index.js';
import { readTab, writeTab } from '../../shared/browser/session.js';
import { configure, sessions } from './interception.js';

const queues = new Map();
export const ready = chrome.storage.session.get(null).then((records) => {
  for (const [key, raw] of Object.entries(records)) {
    if (!key.startsWith('tab-')) continue;
    const rules = activeRules(readRecord(raw).rules);
    if (rules.length) sessions.set(Number(key.slice(4)), rules);
  }
});

export function enqueue(id, action) {
  const next = (queues.get(id) ?? ready).catch(() => {}).then(action);
  queues.set(id, next);
  const release = () => {
    if (queues.get(id) === next) queues.delete(id);
  };
  next.then(release, release);
  return next;
}

export function badge(tabId, text) {
  return chrome.action.setBadgeText({ tabId, text }).catch(() => {});
}

export async function operate(action) {
  const { tabId, type } = action;
  const record = readRecord(await readTab(tabId));
  if (type === 'view') return record;
  const rules = changeRules(record.rules, action);
  const active = activeRules(rules);
  const previous = sessions.get(tabId) ?? [];
  await configure(tabId, active);
  const next = { rules, error: '' };
  try {
    await writeTab(tabId, next);
  } catch (error) {
    await configure(tabId, previous);
    throw error;
  }
  await badge(tabId, active.length ? String(active.length) : '');
  return next;
}

export async function recordError(tabId, error) {
  if (!sessions.has(tabId)) return;
  const record = readRecord(await readTab(tabId));
  await writeTab(tabId, { ...record, error: 'Ошибка подмены: ' + error.message });
  await badge(tabId, '!');
}

export async function disconnected(tabId) {
  if (!sessions.has(tabId)) return;
  // A delayed detach event may belong to a previous attachment.
  try {
    await chrome.debugger.sendCommand({ tabId }, 'Runtime.getIsolateId');
    return;
  } catch {
    sessions.delete(tabId);
  }
  const record = readRecord(await readTab(tabId));
  await writeTab(tabId, {
    error: '',
    rules: record.rules.map((rule) => ({ ...rule, enabled: false })),
  });
  await badge(tabId, '');
}
