import { decide, matchRule, patterns } from '../../entities/rule/index.js';

export const sessions = new Map();

export async function configure(tabId, rules) {
  const target = { tabId };
  const previous = sessions.get(tabId);
  if (!rules.length) {
    if (previous) await chrome.debugger.detach(target);
    sessions.delete(tabId);
    return;
  }
  if (!previous) await chrome.debugger.attach(target, '1.3');
  try {
    await chrome.debugger.sendCommand(target, 'Fetch.enable', {
      patterns: rules.flatMap(patterns),
    });
    sessions.set(tabId, rules);
  } catch (error) {
    if (!previous) await chrome.debugger.detach(target).catch(() => {});
    throw error;
  }
}

export async function resumeRequest(source, event) {
  const rule = matchRule(sessions.get(source.tabId), event.request);
  const { method, params } = decide(rule, event);
  await chrome.debugger.sendCommand(source, method, params);
}
