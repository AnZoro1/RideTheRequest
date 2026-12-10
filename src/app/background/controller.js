import { activeRules } from '../../entities/rule/index.js';
import { libraryKey, migrate, planChange, tabView } from '../../entities/rule/model/library.js';
import { readTab, tabKey, writeTab } from '../../shared/browser/session.js';
import { configure, sessions } from './interception.js';

async function load() {
  const [local, tabs] = await Promise.all([
    chrome.storage.local.get(libraryKey),
    chrome.storage.session.get(null),
  ]);
  return { library: local[libraryKey] ?? [], tabs };
}

async function initialize() {
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  const state = await load();
  const migrated = migrate(state.library, state.tabs);
  if (
    migrated.library.length !== state.library.length ||
    migrated.library.some((entry, index) => entry !== state.library[index])
  ) {
    await chrome.storage.local.set({ [libraryKey]: migrated.library });
  }
  if (Object.keys(migrated.tabs).length) {
    await chrome.storage.session.set(migrated.tabs);
  }
  for (const [key, tab] of Object.entries({ ...state.tabs, ...migrated.tabs })) {
    if (!/^tab-\d+$/.test(key)) continue;
    const rules = activeRules(tabView(migrated.library, tab).rules);
    if (rules.length) sessions.set(Number(key.slice(4)), rules);
  }
}

export const ready = initialize();
// The library spans windows. Serialize mutations across all tabs, including cleanup.
let tail = Promise.resolve();
export function enqueue(action) {
  const next = tail.then(() => ready).then(action);
  tail = next.catch(() => {});
  return next;
}

function badge(tabId, text) {
  return chrome.action.setBadgeText({ tabId, text }).catch(() => {});
}

export async function operate(action) {
  const { library, tabs } = await load();
  const key = tabKey(action.tabId);
  if (action.type === 'view') return tabView(library, tabs[key]);
  const next = planChange(library, tabs, action);
  const applied = [];
  let stored = false;
  try {
    for (const { tabId, rules } of next.configurations) {
      const previous = sessions.get(tabId) ?? [];
      if (!previous.length && !rules.length) continue;
      await configure(tabId, rules);
      applied.push({ tabId, previous });
    }
    if (next.library !== library) {
      await chrome.storage.local.set({ [libraryKey]: next.library });
      stored = true;
    }
    await chrome.storage.session.set(next.changedTabs);
  } catch (error) {
    let libraryRestored = true;
    if (stored) {
      try {
        await chrome.storage.local.set({ [libraryKey]: library });
      } catch {
        libraryRestored = false;
      }
    }
    const stopped = [];
    const cleanupErrors = [];
    for (const { tabId, previous } of applied.reverse()) {
      if (libraryRestored) {
        try {
          await configure(tabId, previous);
          continue;
        } catch {
          /* The debugger may still be running the new rules. */
        }
      }
      stopped.push(tabId);
      await emergencyStop(tabId).catch(() => cleanupErrors.push(tabId));
    }
    if (cleanupErrors.length)
      throw new Error(
        'Перехват остановлен; не удалось сбросить сохранённое состояние вкладок: ' +
          cleanupErrors.join(', '),
      );
    if (!libraryRestored && !stopped.length)
      throw new Error('Не удалось восстановить каталог правил после ошибки записи.');
    if (stopped.length)
      throw new Error('Ошибка отката. Перехват отключён во вкладках: ' + stopped.join(', '));
    throw error;
  }
  await Promise.all(
    next.configurations.map(({ tabId, rules }) =>
      badge(tabId, rules.length ? String(rules.length) : ''),
    ),
  );
  return tabView(next.library, next.changedTabs[key]);
}

async function emergencyStop(tabId) {
  // Stop matching immediately, even if Chrome has already lost the attachment.
  sessions.delete(tabId);
  const target = { tabId };
  await chrome.debugger.sendCommand(target, 'Fetch.disable').catch(() => {});
  await chrome.debugger.detach(target).catch(() => {});
  try {
    await writeTab(tabId, { enabledIds: [], error: 'Перехват отключён после ошибки отката.' });
  } catch {
    await chrome.storage.session.remove(tabKey(tabId));
  } finally {
    await badge(tabId, '!');
  }
}

export async function recordError(tabId, error) {
  if (!sessions.has(tabId)) return;
  const state = await readTab(tabId);
  await writeTab(tabId, { ...state, error: 'Ошибка подмены: ' + error.message });
  await badge(tabId, '!');
}

export async function disconnected(tabId) {
  if (!sessions.has(tabId)) return;
  try {
    await chrome.debugger.sendCommand({ tabId }, 'Runtime.getIsolateId');
    return;
  } catch {
    sessions.delete(tabId);
  }
  await writeTab(tabId, { enabledIds: [], error: '' });
  await badge(tabId, '');
}
