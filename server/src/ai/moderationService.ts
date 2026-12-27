import { getAIProvider } from './aiRegistry.js';
import type { ModerationResult } from './types.js';

export async function moderateChatMessage(text: string): Promise<ModerationResult> {
  const provider = getAIProvider();
  return provider.moderateChat(text);
}
