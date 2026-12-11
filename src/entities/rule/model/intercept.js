import { resourceTypes } from './compile.js';
import { statusPhrases } from './status-phrases.js';

const representationHeaders = new Set([
  'content-length',
  'content-encoding',
  'transfer-encoding',
  'content-md5',
  'digest',
  'content-digest',
  'repr-digest',
  'etag',
  'last-modified',
]);

function mergeHeaders(original, edits, replacingBody) {
  const replaced = new Set(edits.map((h) => h.name.toLowerCase()));
  const headers = original.filter(({ name }) => {
    const key = name.toLowerCase();
    return !replaced.has(key) && !(replacingBody && representationHeaders.has(key));
  });
  return headers.concat(edits.filter((h) => h.value !== null));
}

function base64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

function changeRequest(side, request, pass) {
  const body = side.body !== null && !['GET', 'HEAD'].includes(request.method);
  if (!side.enabled || (!body && !side.headers.length)) return pass;
  const original = Object.entries(request.headers).map(([name, value]) => ({ name, value }));
  if (
    side.headers.length ||
    (body && original.some((h) => representationHeaders.has(h.name.toLowerCase())))
  ) {
    pass.params.headers = mergeHeaders(original, side.headers, body);
  }
  if (body) pass.params.postData = base64(side.body);
  return pass;
}

function changeResponse(side, event, pass) {
  const { requestId, request, responseStatusCode: status } = event;

  const responseCode = side.statusCode ?? status;
  const statusChanged = responseCode !== status;
  const mustBeEmpty = [204, 205, 304].includes(responseCode);
  const useCustomBody =
    side.body !== null &&
    request.method !== 'HEAD' &&
    !mustBeEmpty &&
    responseCode >= 200 &&
    responseCode !== 206 &&
    !(responseCode >= 300 && responseCode < 400);
  const useEmptyBody =
    (statusChanged && mustBeEmpty && request.method !== 'HEAD') ||
    (side.statusCode !== null && responseCode >= 400 && !useCustomBody);
  if (!side.enabled || (!statusChanged && !useCustomBody && !useEmptyBody && !side.headers.length))
    return pass;

  const responseHeaders = mergeHeaders(
    event.responseHeaders || [],
    side.headers,
    useCustomBody || useEmptyBody,
  );
  if (useCustomBody && event.resourceType === 'Document') {
    // Keep locally supplied markup from running with the destination site's privileges.
    responseHeaders.push({ name: 'Content-Security-Policy', value: "sandbox; default-src 'none'" });
  }
  const responsePhrase = statusChanged ? statusPhrases[responseCode] : event.responseStatusText;
  const params = { requestId, responseCode, responseHeaders };
  if (responsePhrase) params.responsePhrase = responsePhrase;
  if (useCustomBody || useEmptyBody) {
    params.body = useCustomBody ? base64(side.body) : '';
    return { method: 'Fetch.fulfillRequest', params };
  }
  return { method: 'Fetch.continueResponse', params };
}

export function decide(rule, event) {
  const { requestId, request } = event;
  const pass = { method: 'Fetch.continueRequest', params: { requestId } };
  if (
    !rule ||
    request.url !== rule.url ||
    (rule.method !== 'ANY' && rule.method !== request.method) ||
    !resourceTypes.includes(event.resourceType) ||
    event.responseErrorReason
  )
    return pass;

  return event.responseStatusCode === undefined
    ? changeRequest(rule.request, request, pass)
    : changeResponse(rule.response, event, pass);
}
