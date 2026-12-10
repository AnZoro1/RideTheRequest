import { useState, useEffect } from 'react';

export function useActiveTab(drafts) {
  const [tab, setTab] = useState(null);
  const [notice, setNotice] = useState('Загрузка вкладки…');
  useEffect(() => {
    let revision = 0;
    let windowId;
    let activeId;
    async function refresh() {
      const version = ++revision;
      try {
        const [page] = await chrome.tabs.query({ active: true, currentWindow: true });
        // activeTab grants URL access only for tabs where the toolbar action was invoked.
        let url = page?.url;
        if (page && !url) {
          const targets = await chrome.debugger.getTargets();
          url = targets.find((target) => target.tabId === page.id && target.type === 'page')?.url;
        }
        if (version !== revision) return;
        windowId = page?.windowId;
        activeId = page?.id;
        setTab(/^https?:/.test(url || '') ? { id: activeId, host: new URL(url).host } : null);
        setNotice('Откройте вкладку с HTTP(S)-страницей.');
      } catch (error) {
        if (version === revision) {
          setTab(null);
          setNotice(error.message);
        }
      }
    }
    function activated(info) {
      if (windowId === undefined || windowId === info.windowId) {
        setTab(null);
        setNotice('Загрузка вкладки…');
        refresh();
      }
    }
    function updated(id, changes) {
      if (id === activeId && (changes.url || changes.status === 'complete')) refresh();
    }
    function removed(id) {
      drafts.delete(id);
    }
    chrome.tabs.onActivated.addListener(activated);
    chrome.tabs.onUpdated.addListener(updated);
    chrome.tabs.onRemoved.addListener(removed);
    refresh();
    return () => {
      revision++;
      chrome.tabs.onActivated.removeListener(activated);
      chrome.tabs.onUpdated.removeListener(updated);
      chrome.tabs.onRemoved.removeListener(removed);
    };
  }, [drafts]);

  return { tab, notice };
}
