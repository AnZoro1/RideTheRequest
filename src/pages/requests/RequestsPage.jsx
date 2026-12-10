import React, { useState } from 'react';
import { RuleEditor } from '../../features/edit-rule/RuleEditor.jsx';
import { RuleList } from '../../widgets/rule-list/RuleList.jsx';
import { newDraft } from '../../entities/rule/index.js';
import { useRules } from './use-rules.js';

export function RequestsPage({ tabId, drafts }) {
  const { record, busy, error, clearError, run } = useRules(tabId);
  const [editor, setEditor] = useState(() => drafts.get(tabId) ?? null);

  function navigate(next) {
    if (next) drafts.set(tabId, next);
    else drafts.delete(tabId);
    clearError();
    setEditor(next);
  }
  function open(rule) {
    navigate({
      id: rule?.id ?? crypto.randomUUID(),
      existing: !!rule,
      draft: rule?.draft ?? newDraft(),
      direction: 'response',
    });
  }
  async function finish(action) {
    if (await run(action)) navigate(null);
  }

  return (
    <main>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!record && !error && <p role="status">Загрузка запросов…</p>}
      {record &&
        (editor ? (
          <RuleEditor
            key={editor.id}
            editor={editor}
            busy={busy}
            onChange={navigate}
            onCancel={() => navigate(null)}
            onSubmit={finish}
          />
        ) : (
          <RuleList
            rules={record.rules}
            busy={busy}
            onOpen={open}
            onToggle={(id, enabled) => run({ type: 'toggle', id, enabled })}
          />
        ))}
    </main>
  );
}
