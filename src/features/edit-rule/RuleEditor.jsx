import React, { useState } from 'react';
import { EndpointFields } from './EndpointFields.jsx';
import { MessageFields } from './MessageFields.jsx';

export function RuleEditor({ editor, busy, onChange, onCancel, onSubmit }) {
  const { id, existing, draft, direction } = editor;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const update = (patch) => onChange({ ...editor, draft: { ...draft, ...patch } });
  function save(event) {
    event.preventDefault();
    onSubmit({ type: existing ? 'save' : 'create', id, draft });
  }
  return (
    <>
      <button type="button" className="back" disabled={busy} onClick={onCancel}>
        ← К списку
      </button>
      <h1>{existing ? 'Настройки запроса' : 'Новый запрос'}</h1>
      <form onSubmit={save}>
        <fieldset disabled={busy}>
          <EndpointFields draft={draft} onChange={update} />
          <MessageFields
            direction={direction}
            side={draft[direction]}
            onDirection={(value) => onChange({ ...editor, direction: value })}
            onChange={(patch) => update({ [direction]: { ...draft[direction], ...patch } })}
          />
          <footer>
            <button className="primary" type="submit">
              {existing ? 'Сохранить изменения' : 'Добавить и включить'}
            </button>
            {existing && (
              <button className="danger" type="button" onClick={() => setConfirmDelete(true)}>
                Удалить
              </button>
            )}
          </footer>
          {confirmDelete && (
            <div className="confirm">
              <strong>Удалить правило из общего списка во всех вкладках?</strong>
              <div>
                <button
                  className="danger"
                  type="button"
                  onClick={() => onSubmit({ type: 'remove', id })}
                >
                  Да, удалить
                </button>
                <button className="back" type="button" onClick={() => setConfirmDelete(false)}>
                  Отмена
                </button>
              </div>
            </div>
          )}
        </fieldset>
      </form>
    </>
  );
}
