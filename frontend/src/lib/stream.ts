import { ApiError, apiUrl, authHeaders, toApiError } from './api';

/**
 * Parses the gateway's SSE format: frames separated by a blank line, each `data:{"text":"..."}` (Spring
 * writes no space after the colon, but a space is accepted too). Returns [texts, leftover-incomplete-frame].
 */
export function parseSseFrames(buffer: string): [string[], string] {
  const texts: string[] = [];
  const parts = buffer.split(/\r?\n\r?\n/);
  const rest = parts.pop() ?? '';
  for (const frame of parts) {
    const data = frame
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).replace(/^ /, ''))
      .join('\n');
    if (!data) continue;
    try {
      const { text } = JSON.parse(data) as { text?: string };
      if (text) texts.push(text);
    } catch {
      /* ignore a malformed frame */
    }
  }
  return [texts, rest];
}

/** POST /intelligence/chat/stream. `onText` gets every chunk; resolves when the server closes the stream. */
export async function streamChat(
  projectId: number,
  message: string,
  onText: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(apiUrl('/intelligence/chat/stream'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ message, projectId }),
      ...(signal ? { signal } : {}),
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') return;
    throw new ApiError(0, 'Cannot reach the server. Is the API gateway running?');
  }
  if (!res.ok) throw await toApiError(res);
  if (!res.body) throw new ApiError(0, 'The browser does not support streaming responses.');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const [texts, rest] = parseSseFrames(buffer);
      buffer = rest;
      for (const t of texts) onText(t);
    }
  } catch (e) {
    if ((e as Error).name !== 'AbortError') throw e;
    return;
  }
  const [texts] = parseSseFrames(buffer + '\n\n');
  for (const t of texts) onText(t);
}
