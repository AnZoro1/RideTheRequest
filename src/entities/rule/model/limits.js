const encoder = new TextEncoder();
const bodyLimit = 1024 * 1024;
const catalogLimit = 8 * bodyLimit;
const bytes = (text) => encoder.encode(text).byteLength;

export function checkBodies(draft, previous) {
  for (const [key, label] of [['request', 'запроса'], ['response', 'ответа']]) {
    const side = draft[key];
    if (!side.replace) continue;
    if (previous?.[key].replace && side.body === previous[key].body) continue;
    const size = bytes(side.body);
    if (size <= bodyLimit) continue;
    if (previous?.[key].replace && size < bytes(previous[key].body)) continue;
    throw new Error('Размер тела ' + label + ' превышает 1 МиБ. Уменьшите тело подмены.');
  }
}

export function checkCatalog(updated, previous) {
  const size = bytes(JSON.stringify(updated));
  if (size > catalogLimit && size >= bytes(JSON.stringify(previous)))
    throw new Error('Размер каталога превышает 8 МиБ. Уменьшите или удалите правила.');
}
