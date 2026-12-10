import { activeRules, changeRules, forStorage, readRecord } from './collection.js';
import { checkCatalog } from './limits.js';

export const libraryKey = 'ruleLibrary';

export function tabView(library, state = {}) {
  const enabled = new Set(state.enabledIds);
  return {
    rules: library.map((rule) => ({ ...rule, enabled: enabled.has(rule.id) })),
    error: state.error || '',
  };
}

export function migrate(library, records) {
  const entries = library.map((entry) => {
    const draft = forStorage(entry.draft);
    return draft === entry.draft ? entry : { ...entry, draft };
  });
  const tabs = {};
  for (const [key, raw] of Object.entries(records)) {
    if (!/^tab-\d+$/.test(key) || Array.isArray(raw.enabledIds)) continue;
    const enabledIds = [];
    for (const rule of readRecord(raw).rules) {
      const id = 'v13-' + key + '-' + rule.id;
      if (!entries.some((entry) => entry.id === id))
        entries.push({ id, draft: forStorage(rule.draft) });
      if (rule.enabled) enabledIds.push(id);
    }
    tabs[key] = { enabledIds, error: raw.error || '' };
  }
  return { library: entries, tabs };
}

export function planChange(library, tabs, action) {
  const key = 'tab-' + action.tabId;
  const previous = tabView(library, tabs[key]);
  const rules = changeRules(previous.rules, action);
  const updated =
    action.type === 'toggle' ? library : rules.map(({ id, draft }) => ({ id, draft }));
  if (action.type === 'create' || action.type === 'save') checkCatalog(updated, library);
  const changedTabs = {
    [key]: { enabledIds: rules.filter((rule) => rule.enabled).map((rule) => rule.id), error: '' },
  };
  for (const [other, state] of Object.entries(tabs)) {
    if (other === key || !state.enabledIds?.includes(action.id)) continue;
    if (action.type === 'remove')
      changedTabs[other] = {
        enabledIds: state.enabledIds.filter((id) => id !== action.id),
        error: '',
      };
    if (action.type === 'save') changedTabs[other] = { ...state, error: '' };
  }
  // Validate every affected tab before changing any debugger session.
  const configurations = Object.entries(changedTabs).map(([key, state]) => ({
    tabId: Number(key.slice(4)),
    rules: activeRules(tabView(updated, state).rules),
  }));
  return { library: updated, changedTabs, configurations };
}
