import React from 'react';

export function MessageFields({ direction, side, onDirection, onChange }) {
  return (
    <section className="fields">
      <div className="segments" role="group" aria-label="Направление подмены">
        {Object.entries({ request: 'Запрос', response: 'Ответ' }).map(([key, label]) => (
          <button
            type="button"
            key={key}
            aria-pressed={direction === key}
            onClick={() => onDirection(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {direction === 'request' && (
        <label>
          При ошибке подмены запроса
          <select
            value={side.onError ?? 'block'}
            onChange={(e) => onChange({ onError: e.target.value })}
          >
            <option value="block">Отменить запрос</option>
            <option value="continue">Отправить исходный запрос</option>
          </select>
        </label>
      )}
      {direction === 'response' && (
        <label>
          Код ответа <small>Status code</small>
          <input
            inputMode="numeric"
            placeholder="Как у сервера"
            maxLength={3}
            pattern="[2-5][0-9]{2}"
            value={side.statusCode ?? ''}
            onChange={(e) => onChange({ statusCode: e.target.value })}
          />
        </label>
      )}
      <label>
        Заголовки
        <textarea
          rows={2}
          spellCheck={false}
          placeholder="Content-Type: application/json"
          value={side.headers}
          onChange={(e) => onChange({ headers: e.target.value })}
        />
        <small>По одному на строку. Для удаления укажите -Name.</small>
      </label>
      <label className="toggle-line">
        Заменить тело
        <input
          className="switch"
          role="switch"
          type="checkbox"
          checked={side.replace}
          onChange={(e) => onChange({ replace: e.target.checked })}
        />
      </label>
      {!side.replace && side.body && <small>При сохранении скрытое тело будет очищено.</small>}
      {side.replace && (
        <label>
          Новое тело <small>UTF-8</small>
          <textarea
            rows={6}
            spellCheck={false}
            placeholder='{"status":"ok"}'
            value={side.body}
            onChange={(e) => onChange({ body: e.target.value })}
          />
        </label>
      )}
    </section>
  );
}
