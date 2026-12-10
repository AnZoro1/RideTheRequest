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
  if (
    sender.id !== chrome.runtime.id ||
    sender.url !== chrome.runtime.getURL('popup.html') ||
    !Number.isSafeInteger(message?.tabId) ||
    message.tabId < 0 ||
    !['view', 'create', 'save', 'toggle', 'remove'].includes(message.type)
  )
    return;
  enqueue(() => operate(message)).then(
    (value) => reply({ value }),
    (error) => reply({ error: error.message }),
  );
  return true;
});

chrome.debugger.onEvent.addListener(async (source, method, event) => {
  if (method !== 'Fetch.requestPaused') return;
  try {
    await resumeRequest(source, event, ready);
  } catch (error) {
    await enqueue(() => recordError(source.tabId, error));
  }
});

chrome.debugger.onDetach.addListener(({ tabId }) => enqueue(() => disconnected(tabId)));
chrome.tabs.onRemoved.addListener((tabId) =>
  enqueue(async () => {
    sessions.delete(tabId);
    await chrome.storage.session.remove(tabKey(tabId));
  }),
);
