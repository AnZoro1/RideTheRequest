import React from 'react';
import { RuleRow } from './RuleRow.jsx';

export function RuleList({ rules, busy, onOpen, onToggle }) {
  const enabled = rules.filter((rule) => rule.enabled).length;
  return (
    <>
      <div className="section-heading">
        <h1>Запросы</h1>
        {rules.length > 0 && (
          <span className="count">
            В этой вкладке: {enabled} из {rules.length}
          </span>
        )}
      </div>
      {rules.length ? (
        <ul className="rule-list">
          {rules.map((rule) => (
            <RuleRow
              key={rule.id}
              rule={rule}
              busy={busy}
              onOpen={() => onOpen(rule)}
              onToggle={onToggle}
            />
          ))}
        </ul>
      ) : (
        <div className="empty">
          <strong>Здесь появятся сохранённые запросы</strong>
          <p>Добавьте URL, чтобы изменить статус, заголовки или тело.</p>
        </div>
      )}
      <button className="primary add" disabled={busy} onClick={() => onOpen()}>
        <span aria-hidden="true">＋</span> Добавить запрос
      </button>
    </>
  );
}
