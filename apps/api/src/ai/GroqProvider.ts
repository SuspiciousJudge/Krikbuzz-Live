import { AIProvider, CommentaryInput, ModerationResult, MatchContext, InningsSummaryContext } from './AIProvider';
import { MockAIProvider } from './MockAIProvider';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'llama-3.3-70b-versatile'; // fast, free, great quality

export class GroqProvider implements AIProvider {
  private apiKey: string;
  private fallback = new MockAIProvider();

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  private async chat(systemPrompt: string, userPrompt: string, maxTokens = 150): Promise<string> {
    const res = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        max_tokens: maxTokens,
        temperature: 0.7,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Groq API error ${res.status}: ${err}`);
    }

    const data = await res.json() as { choices: { message: { content: string } }[] };
    return data.choices[0]?.message?.content?.trim() ?? '';
  }

  async generateCommentary(input: CommentaryInput): Promise<string> {
    try {
      const system = `You are an energetic cricket TV commentator. Generate EXACTLY ONE sentence of commentary.
Rules:
- Use ONLY the data provided — never invent player statistics or scores
- Keep it under 20 words
- Be vivid and exciting for boundaries/wickets, matter-of-fact for dots`;

      const user = `Delivery: over ${input.overNumber}.${input.ballNumber}, ${input.striker} vs ${input.bowler}.
Result: ${input.wicket ? 'WICKET - ' + (input.wicketType ?? 'dismissed') : input.extraType ? input.extraType + ' (' + input.runs + ' run)' : input.runs + ' run(s)'}.
One-sentence commentary:`;

      const result = await this.chat(system, user, 60);
      return result || this.fallback.generateCommentary(input);
    } catch (err) {
      console.error('[Groq] Commentary error:', err instanceof Error ? err.message : err);
      return this.fallback.generateCommentary(input);
    }
  }

  async moderateMessage(text: string): Promise<ModerationResult> {
    try {
      const system = `You are a content moderator. Reply with ONLY the word ALLOW or BLOCK.
BLOCK: hate speech, abuse, threats, explicit content, spam.
ALLOW: normal cricket fan chat, mild excitement, team support.`;

      const result = await this.chat(system, `Message: "${text}"`, 5);
      return { allowed: result.toUpperCase().includes('ALLOW') };
    } catch (err) {
      console.error('[Groq] Moderation error:', err instanceof Error ? err.message : err);
      return this.fallback.moderateMessage(text);
    }
  }

  async answerMatchQuestion(question: string, context: MatchContext): Promise<string> {
    try {
      const system = `You are Krikbuzz, a friendly cricket match assistant. Keep answers short (1-3 sentences).
- For greetings or off-topic messages, respond warmly and invite a match question.
- For match questions, answer using ONLY the provided match data.
- If match data lacks the specific detail, say what you do know, then admit the gap.
- NEVER invent or guess player statistics, scores, or facts not in the data.`;

      const user = `Match data: ${JSON.stringify(context, null, 2)}

Question: ${question}`;

      const result = await this.chat(system, user, 200);
      return result || this.fallback.answerMatchQuestion(question, context);
    } catch (err) {
      console.error('[Groq] Ask error:', err instanceof Error ? err.message : err);
      return this.fallback.answerMatchQuestion(question, context);
    }
  }

  async generateInningsSummary(context: InningsSummaryContext): Promise<string> {
    try {
      const system = `You are a cricket summarizer. Write exactly 3 bullet point highlights for a completed innings.
Use ONLY the provided data — no invented statistics.
Format: 3 lines starting with • (bullet), one sentence each.`;

      const user = `Innings ${context.innings} data:
- Score: ${context.totalRuns}/${context.totalWickets} in ${context.overs} overs
- Top scorer: ${context.topScorer ? context.topScorer.name + ' (' + context.topScorer.runs + ' runs)' : 'N/A'}
- Top bowler: ${context.topBowler ? context.topBowler.name + ' (' + context.topBowler.wickets + ' wickets)' : 'N/A'}
- Best over: ${context.highestScoringOver ? 'Over ' + (context.highestScoringOver.overNumber + 1) + ' (' + context.highestScoringOver.runs + ' runs)' : 'N/A'}
- Boundaries: ${context.boundaries.fours} fours, ${context.boundaries.sixes} sixes

3 bullet highlights:`;

      const result = await this.chat(system, user, 150);
      return result || this.fallback.generateInningsSummary(context);
    } catch (err) {
      console.error('[Groq] Innings summary error:', err instanceof Error ? err.message : err);
      return this.fallback.generateInningsSummary(context);
    }
  }
}
