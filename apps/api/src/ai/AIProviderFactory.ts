import { AIProvider } from './AIProvider';
import { MockAIProvider } from './MockAIProvider';
import { GeminiProvider } from './GeminiProvider';
import { GroqProvider } from './GroqProvider';
import { config } from '../config';

let provider: AIProvider | null = null;

export function getAIProvider(): AIProvider {
  if (provider) return provider;

  if (config.aiProvider === 'groq' && config.groqApiKey) {
    provider = new GroqProvider(config.groqApiKey);
    console.log('[AI] Using Groq provider (llama-3.3-70b-versatile)');
  } else if (config.aiProvider === 'gemini' && config.geminiApiKey) {
    provider = new GeminiProvider(config.geminiApiKey);
    console.log('[AI] Using Gemini provider');
  } else {
    provider = new MockAIProvider();
    console.log('[AI] Using Mock provider (set AI_PROVIDER + API key to enable real AI)');
  }

  return provider;
}
