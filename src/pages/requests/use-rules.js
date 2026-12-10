import { useEffect, useState } from 'react';
import { sendAction, tabKey } from '../../shared/browser/session.js';
import { readRecord } from '../../entities/rule/index.js';

export function useRules(tabId) {
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    let receivedChange = false;
    function sync(changes, area) {
      const change = changes[tabKey(tabId)];
      if (area === 'session' && change) {
        receivedChange = true;
        setRecord(readRecord(change.newValue));
      }
    }
    chrome.storage.onChanged.addListener(sync);
    sendAction(tabId, { type: 'view' })
      .then((value) => {
        if (current && !receivedChange) setRecord(value);
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
      chrome.storage.onChanged.removeListener(sync);
    };
  }, [tabId]);

  async function run(action) {
    setBusy(true);
    setError('');
    try {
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
