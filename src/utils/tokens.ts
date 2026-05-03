export interface TokenCountResult {
  count: number;
  exceeds: boolean;
  limit: number;
}

export function estimateTokens(text: string): number {
  let tokens = 0;
  let i = 0;

  while (i < text.length) {
    const charCode = text.charCodeAt(i);
    if (charCode < 0x80) {
      tokens += charCode <= 0x7f && /[a-zA-Z0-9]/.test(text[i]) ? 0.25 : 0.5;
    } else if (charCode < 0x800) {
      tokens += 1;
    } else {
      tokens += 1.5;
    }
    i++;
  }

  return Math.ceil(tokens);
}

export function countMessages(messages: Array<{ role: string; content: string }>): number {
  let total = 0;
  for (const msg of messages) {
    total += estimateTokens(msg.content);
  }
  return total;
}

export function trimMessagesToLimit(
  messages: Array<{ role: string; content: string }>,
  maxTokens: number
): Array<{ role: string; content: string }> {
  const result = [...messages];

  while (result.length > 0 && countMessages(result) > maxTokens) {
    if (result.length <= 1) break;

    const systemIndex = result.findIndex(m => m.role === 'system');
    if (systemIndex > 0) {
      result.splice(systemIndex, 1);
      continue;
    }

    const firstUserIndex = result.findIndex(m => m.role === 'user');
    if (firstUserIndex > 0) {
      result.splice(firstUserIndex, 1);
      continue;
    }

    const firstAssistantIndex = result.findIndex(m => m.role === 'assistant');
    if (firstAssistantIndex > 0) {
      result.splice(firstAssistantIndex, 1);
      continue;
    }

    result.shift();
  }

  return result;
}

export function shouldTrimMessages(
  messages: Array<{ role: string; content: string }>,
  maxTokens: number
): TokenCountResult {
  const count = countMessages(messages);
  return {
    count,
    exceeds: count > maxTokens,
    limit: maxTokens,
  };
}
