import { useEffect, useState } from 'react';
import { sendAction, tabKey } from '../../shared/browser/session.js';
import { libraryKey } from '../../entities/rule/model/library.js';
import { forStorage } from '../../entities/rule/model/collection.js';
import { checkBodies } from '../../entities/rule/model/limits.js';

export function useRules(tabId) {
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    let revision = 0;
    function refresh() {
      const version = ++revision;
      sendAction(tabId, { type: 'view' })
        .then((value) => {
          if (current && version === revision) setRecord(value);
        })
        .catch((e) => {
          if (current && version === revision) setError(e.message);
        });
    }
    function sync(changes, area) {
      if (
        (area === 'local' && changes[libraryKey]) ||
        (area === 'session' && changes[tabKey(tabId)])
      )
        refresh();
    }
    chrome.storage.onChanged.addListener(sync);
    refresh();
    return () => {
      current = false;
      chrome.storage.onChanged.removeListener(sync);
    };
  }, [tabId]);

  async function run(action) {
    setBusy(true);
    setError('');
    try {
      if (action.draft) {
        const draft = forStorage(action.draft);
        checkBodies(draft, record?.rules.find((rule) => rule.id === action.id)?.draft);
        action = { ...action, draft };
      }
      setRecord(await sendAction(tabId, action));
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { record, error: error || record?.error, clearError: () => setError(''), busy, run };
}
