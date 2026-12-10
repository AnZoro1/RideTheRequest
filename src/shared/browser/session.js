export const tabKey = (id) => 'tab-' + id;

export async function readTab(id) {
  return (await chrome.storage.session.get(tabKey(id)))[tabKey(id)];
}

export const writeTab = (id, record) => chrome.storage.session.set({ [tabKey(id)]: record });

export async function sendAction(tabId, action) {
  const response = await chrome.runtime.sendMessage({ ...action, tabId });
  if (response.error) throw new Error(response.error);
  return response.value;
}
