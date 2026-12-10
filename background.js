import {
  disconnected,
  enqueue,
  operate,
  ready,
  recordError,
} from './src/app/background/controller.js';
import { resumeRequest, sessions } from './src/app/background/interception.js';
import { tabKey } from './src/shared/browser/session.js';

chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ windowId: tab.windowId }).catch((error) => console.error(error.message));
});

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.url !== chrome.runtime.getURL('popup.html') || !Number.isInteger(message.tabId))
    return;
  enqueue(message.tabId, () => operate(message)).then(
    (value) => reply({ value }),
    (error) => reply({ error: error.message }),
  );
  return true;
});

chrome.debugger.onEvent.addListener(async (source, method, event) => {
  if (method !== 'Fetch.requestPaused') return;
  try {
    await ready;
    await resumeRequest(source, event);
  } catch (error) {
    await chrome.debugger
      .sendCommand(source, 'Fetch.continueRequest', { requestId: event.requestId })
      .catch(() => {});
    await enqueue(source.tabId, () => recordError(source.tabId, error));
  }
});

chrome.debugger.onDetach.addListener(({ tabId }) => enqueue(tabId, () => disconnected(tabId)));
chrome.tabs.onRemoved.addListener((tabId) =>
  enqueue(tabId, async () => {
    sessions.delete(tabId);
    await chrome.storage.session.remove(tabKey(tabId));
  }),
);
