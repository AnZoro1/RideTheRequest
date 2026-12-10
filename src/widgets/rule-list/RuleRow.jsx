import React from 'react';

function summary(draft) {
  const parts = [];
  if (draft.response.statusCode?.toString().trim()) parts.push('HTTP ' + draft.response.statusCode);
  if (draft.request.replace) parts.push('Тело запроса');
  if (draft.response.replace) parts.push('Тело ответа');
  if (draft.request.headers.trim()) parts.push('Заголовки запроса');
  if (draft.response.headers.trim()) parts.push('Заголовки ответа');
  return parts.join(' · ');
}

export function RuleRow({ rule: { draft, id, enabled }, busy, onOpen, onToggle }) {
  const url = new URL(draft.url);
  return (
    <li className="rule-row" data-enabled={enabled}>
      <button className="rule-link" onClick={onOpen} disabled={busy} title={url.href}>
        {draft.name?.trim() && <strong className="rule-name">{draft.name.trim()}</strong>}
        <span className="rule-meta">
          <b>{draft.method === 'ANY' ? 'Любой метод' : draft.method}</b>
          <span>{url.host}</span>
        </span>
        <strong className="endpoint">
          {url.pathname}
          {url.search}
        </strong>
        <span className="rule-summary">{summary(draft)}</span>
      </button>
      <input
        className="switch"
        type="checkbox"
        role="switch"
        checked={enabled}
        disabled={busy}
        aria-label={
          'Включить в этой вкладке: ' + (draft.name?.trim() || draft.method + ' ' + url.href)
        }
        onChange={(event) => onToggle(id, event.target.checked)}
      />
    </li>
  );
}
