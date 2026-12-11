export const resourceTypes = ['XHR', 'Fetch', 'Document'];

const transportHeaders = new Set([
  'host',
  'connection',
  'content-length',
  'transfer-encoding',
  'trailer',
  'upgrade',
]);
function parseSide(side) {
  const headers = [];
  const seen = new Set();
  for (const raw of side.headers.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    const remove = colon < 0 && line.startsWith('-');
    const name = (remove ? line.slice(1) : line.slice(0, colon)).trim();
    const value = remove ? null : line.slice(colon + 1).trim();
    const key = name.toLowerCase();
    if (
      (!remove && colon < 1) ||
      !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) ||
      (value !== null && /[^\t\x20-\x7E]/.test(value))
    ) {
      throw new Error(
        'Формат заголовка: Name: value или -Name. Для значений используйте печатный ASCII.',
      );
    }
    if (transportHeaders.has(key))
      throw new Error('Транспортным заголовком ' + name + ' управляет Chrome.');
    if (side.replace && key === 'content-encoding' && value !== null)
      throw new Error('Новое тело передаётся как текст UTF-8 без сжатия.');
    if (seen.has(key)) throw new Error('Заголовок указан дважды: ' + name);
    seen.add(key);
    headers.push({ name, value });
  }
  return {
    headers,
    body: side.replace ? side.body : null,
    enabled: side.replace || headers.length > 0,
  };
}

export function compile(draft) {
  if (
    !draft ||
    typeof draft.url !== 'string' ||
    typeof (draft.name ?? '') !== 'string' ||
    (draft.name?.length ?? 0) > 120
  )
    throw new Error('Проверьте адрес и название правила (до 120 символов).');
  for (const side of [draft.request, draft.response]) {
    if (
      !side ||
      typeof side.headers !== 'string' ||
      typeof side.body !== 'string' ||
      typeof side.replace !== 'boolean'
    ) {
      throw new Error('Некорректные заголовки или тело правила.');
    }
  }
  let url;
  try {
    url = new URL(draft.url);
  } catch {
    throw new Error('Введите полный URL с http:// или https://.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new Error('Нужен HTTP(S) URL без логина, пароля и фрагмента #.');
  }
  const { method } = draft;
  if (!['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].includes(method))
    throw new Error('Неизвестный HTTP-метод.');
  const onError = draft.request.onError ?? 'block';
  if (!['block', 'continue'].includes(onError))
    throw new Error('Неизвестное действие при ошибке запроса.');
  const request = { ...parseSide(draft.request), onError };
  const response = parseSide(draft.response);
  const statusText = String(draft.response.statusCode ?? '').trim();
  if (statusText && !/^[2-5][0-9]{2}$/.test(statusText)) {
    throw new Error('Status code должен быть целым числом от 200 до 599.');
  }
  response.statusCode = statusText ? Number(statusText) : null;
  response.enabled ||= response.statusCode !== null;
  if (!request.enabled && !response.enabled)
    throw new Error('Задайте статус ответа, заголовок или новое тело.');
  if (request.body !== null && ['GET', 'HEAD'].includes(method))
    throw new Error('У этого метода нет тела запроса.');
  return { url: url.href, method, request, response };
}

export function patterns(rule) {
  const urlPattern = rule.url.replace(/[\\*?]/g, '\\$&');
  const result = [];
  for (const [side, requestStage] of [
    ['request', 'Request'],
    ['response', 'Response'],
  ]) {
    if (!rule[side].enabled) continue;
    for (const resourceType of resourceTypes)
      result.push({ urlPattern, resourceType, requestStage });
  }
  return result;
}
