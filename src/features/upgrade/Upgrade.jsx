import React, { useState } from 'react';
import { libraryKey, migrate } from '../../entities/rule/model/library.js';

// Reloading an unpacked extension clears storage.session. This runs inside the old
// extension instance when the updated panel is opened before the user reloads it.
export function Upgrade() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function transfer() {
    setBusy(true);
    try {
      await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
      const [local, session] = await Promise.all([
        chrome.storage.local.get(libraryKey),
        chrome.storage.session.get(null),
      ]);
      const { library } = migrate(local[libraryKey] ?? [], session);
      await chrome.storage.local.set({ [libraryKey]: library });
      chrome.runtime.reload();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <main>
      <h1>Перенос правил</h1>
      <p>Сохраните запросы открытых вкладок перед обновлением расширения.</p>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy} onClick={transfer}>
        Сохранить и обновить
      </button>
    </main>
  );
}
