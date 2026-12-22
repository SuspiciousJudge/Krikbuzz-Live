import { AIProvider } from './AIProvider';
import { MockAIProvider } from './MockAIProvider';
import { GeminiProvider } from './GeminiProvider';
import { config } from '../config';

let provider: AIProvider | null = null;

export function getAIProvider(): AIProvider {
  if (provider) return provider;

  if (config.aiProvider === 'gemini' && config.geminiApiKey) {
    provider = new GeminiProvider(config.geminiApiKey);
    console.log('[AI] Using Gemini provider');
  } else {
    provider = new MockAIProvider();
    console.log('[AI] Using Mock provider');
  }

  return provider;
}
