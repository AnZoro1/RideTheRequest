import React, { useRef } from 'react';
import { RequestsPage } from '../pages/requests/RequestsPage.jsx';
import { useActiveTab } from '../shared/browser/use-active-tab.js';

export function App() {
  const drafts = useRef(new Map()).current;
  const { tab, notice } = useActiveTab(drafts);
  return (
    <>
      <header className="masthead">
        <span className="brand-mark" aria-hidden="true">
          ⇄
        </span>
        <strong>Local Overrides</strong>
        {tab && (
          <span className="host" title={tab.host}>
            {tab.host}
          </span>
        )}
      </header>
      {tab ? <RequestsPage key={tab.id} tabId={tab.id} drafts={drafts} /> : <main>{notice}</main>}
    </>
  );
}
