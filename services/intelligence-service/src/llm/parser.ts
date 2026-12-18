import { ChatEventStatus, ChatEventType } from '@lovable/common';

export interface ParsedChatEvent {
  type: ChatEventType;
  status: ChatEventStatus;
  content: string;
  sequenceOrder: number;
  /** only FILE_EDIT */
  filePath: string | null;
  /** only TOOL_LOG: the raw `args` attribute */
  metadata: string | null;
}

/**
 * Port of LlmResponseParser. Group 2 = tag name, group 3 = attribute string, group 4 = content.
 * `\2` back-reference + the `i` flag mirror Pattern.CASE_INSENSITIVE; `[\s\S]` mirrors DOTALL.
 */
const GENERIC_TAG = /(<(message|file|tool)([^>]*)>)([\s\S]*?)(<\/\2>)/gi;
const ATTRIBUTE = /(path|args)="([^"]+)"/g;

export function extractAttributes(attributeString: string | undefined): Map<string, string> {
  const attrs = new Map<string, string>();
  if (!attributeString) return attrs;
  for (const m of attributeString.matchAll(ATTRIBUTE)) attrs.set(m[1]!, m[2]!); // last one wins, like HashMap.put
  return attrs;
}

/** Events get sequenceOrder 1..n; order 0 is reserved for the THOUGHT event added by the caller. */
export function parseChatEvents(fullResponse: string): ParsedChatEvent[] {
  const events: ParsedChatEvent[] = [];
  let order = 1;
  for (const m of fullResponse.matchAll(GENERIC_TAG)) {
    const tag = m[2]!.toLowerCase();
    const attrs = extractAttributes(m[3]);
    const base = { content: (m[4] ?? '').trim(), sequenceOrder: order++, filePath: null, metadata: null };
    switch (tag) {
      case 'message':
        events.push({ ...base, type: ChatEventType.MESSAGE, status: ChatEventStatus.CONFIRMED });
        break;
      case 'file':
        events.push({
          ...base,
          type: ChatEventType.FILE_EDIT,
          status: ChatEventStatus.PENDING,
          filePath: attrs.get('path') ?? null,
        });
        break;
      case 'tool':
        events.push({
          ...base,
          type: ChatEventType.TOOL_LOG,
          status: ChatEventStatus.CONFIRMED,
          metadata: attrs.get('args') ?? null,
        });
        break;
    }
  }
  return events;
}
