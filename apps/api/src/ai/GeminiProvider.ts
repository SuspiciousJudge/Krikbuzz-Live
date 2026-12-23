import { GoogleGenerativeAI } from '@google/generative-ai';
import { AIProvider, CommentaryInput, ModerationResult, MatchContext, InningsSummaryContext } from './AIProvider';
import { MockAIProvider } from './MockAIProvider';

export class GeminiProvider implements AIProvider {
  private genAI: GoogleGenerativeAI;
  private model: ReturnType<GoogleGenerativeAI['getGenerativeModel']>;
  private fallback = new MockAIProvider();

  constructor(apiKey: string) {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
  }

  async generateCommentary(input: CommentaryInput): Promise<string> {
    try {
      const prompt = `You are a cricket commentator. Generate ONE sentence of exciting ball-by-ball commentary based ONLY on this delivery data. Do NOT invent any statistics, scores, or facts not present here.

Ball data: ${JSON.stringify(input)}

Rules:
- ONE sentence only
- Based ONLY on the provided data
- No invented player statistics
- Must be factually consistent with the data`;

      const result = await this.model.generateContent(prompt);
      const text = result.response.text().trim();
      return text || this.fallback.generateCommentary(input);
    } catch (err) {
      console.error('[Gemini] Commentary error, using fallback:', err instanceof Error ? err.message : err);
      return this.fallback.generateCommentary(input);
    }
  }

  async moderateMessage(text: string): Promise<ModerationResult> {
    try {
      const prompt = `You are a content moderator. Analyze this chat message and respond with ONLY "ALLOW" or "BLOCK".

Block messages that contain: hate speech, abusive language, spam, explicit content, threats.
Allow normal cricket fan chat.

Message: "${text}"

Response (ALLOW or BLOCK only):`;

      const result = await this.model.generateContent(prompt);
      const response = result.response.text().trim().toUpperCase();
      return { allowed: response.includes('ALLOW') };
    } catch (err) {
      console.error('[Gemini] Moderation error, using fallback:', err instanceof Error ? err.message : err);
      return this.fallback.moderateMessage(text);
    }
  }

  async answerMatchQuestion(question: string, context: MatchContext): Promise<string> {
    try {
      const prompt = `You are a cricket match assistant. Answer the question using ONLY the provided match data.
If the data doesn't contain the information needed, say "I don't have enough information in the match data to answer that."
NEVER invent statistics, scores, player names, or facts not present in the context.

Match Context: ${JSON.stringify(context, null, 2)}

Question: ${question}

Answer (based ONLY on the provided context):`;

      const result = await this.model.generateContent(prompt);
      return result.response.text().trim();
    } catch (err) {
      console.error('[Gemini] Ask error, using fallback:', err instanceof Error ? err.message : err);
      return this.fallback.answerMatchQuestion(question, context);
    }
  }

  async generateInningsSummary(context: InningsSummaryContext): Promise<string> {
    try {
      const prompt = `You are a cricket summarizer. Write exactly 3 highlights for this completed innings. Use ONLY the data provided. No invented stats.

Innings data: ${JSON.stringify(context)}

Format: 3 bullet points (•), each one sentence. Focus on the most important moments: top scorer, best over, boundaries, wickets.`;

      const result = await this.model.generateContent(prompt);
      return result.response.text().trim();
    } catch (err) {
      console.error('[Gemini] Innings summary error, using fallback:', err instanceof Error ? err.message : err);
      return this.fallback.generateInningsSummary(context);
    }
  }
}
