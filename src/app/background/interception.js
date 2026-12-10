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
  if (!previous) {
    const targets = await chrome.debugger.getTargets();
    const page = targets.find((item) => item.type === 'page' && item.tabId === tabId);
    if (!page || !/^https?:\/\//.test(page.url))
      throw new Error('Выберите открытую вкладку с HTTP(S)-страницей.');
    await chrome.debugger.attach(target, '1.3');
  }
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

export async function resumeRequest(source, event, ready) {
  const outgoing = event.responseStatusCode === undefined && !event.responseErrorReason;
  let block = outgoing;
  try {
    await ready;
    const rule = matchRule(sessions.get(source.tabId), event.request);
    block = outgoing && rule?.request.enabled && rule.request.onError !== 'continue';
    const { method, params } = decide(rule, event);
    await chrome.debugger.sendCommand(source, method, params);
  } catch (error) {
    const params = { requestId: event.requestId };
    if (block) {
      await chrome.debugger.sendCommand(source, 'Fetch.failRequest', {
        ...params,
        errorReason: 'BlockedByClient',
      });
      throw new Error('Исходящий запрос отменён: ' + error.message);
    }
    await chrome.debugger.sendCommand(source, 'Fetch.continueRequest', params);
    throw error;
  }
}
