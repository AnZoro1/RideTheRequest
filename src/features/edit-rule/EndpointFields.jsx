import React from 'react';

const methods = ['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'];

export function EndpointFields({ draft, onChange }) {
  return (
    <div className="fields">
      <label>
        Название правила
        <input
          type="text"
          maxLength={120}
          placeholder="Например, ошибка при загрузке заказов"
          value={draft.name ?? ''}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </label>
      <label>
        Точный URL запроса
        <input
          autoFocus
          type="url"
          required
          placeholder="https://example.com/api/orders"
          spellCheck={false}
          value={draft.url}
          onChange={(e) => onChange({ url: e.target.value })}
        />
      </label>
      <label className="method-field">
        HTTP-метод
        <select value={draft.method} onChange={(e) => onChange({ method: e.target.value })}>
          {methods.map((method) => (
            <option key={method} value={method}>
              {method === 'ANY' ? 'Любой' : method}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
