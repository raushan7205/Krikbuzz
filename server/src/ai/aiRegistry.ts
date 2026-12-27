import { GeminiAIProvider } from './providers/geminiProvider.js';
import type { AIProvider } from './types.js';

let activeProvider: AIProvider = new GeminiAIProvider();

export function getAIProvider(): AIProvider {
  return activeProvider;
}

export function setAIProvider(provider: AIProvider): void {
  activeProvider = provider;
}
