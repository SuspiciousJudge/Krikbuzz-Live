import { AIProvider, CommentaryInput, ModerationResult, MatchContext, InningsSummaryContext } from './AIProvider';

const ABUSIVE_WORDS = ['spam', 'hate', 'abuse', 'idiot', 'stupid', 'damn', 'crap', 'shit', 'fuck', 'ass'];

export class MockAIProvider implements AIProvider {
  async generateCommentary(input: CommentaryInput): Promise<string> {
    const { runs, wicket, extraType, striker, bowler, overNumber, ballNumber, legalDelivery } = input;

    if (wicket) {
      return `WICKET! ${striker} is dismissed by ${bowler}! That's a huge breakthrough!`;
    }
    if (!legalDelivery && extraType === 'wide') {
      return `Wide ball from ${bowler}. An extra runs to the batting side.`;
    }
    if (!legalDelivery && extraType === 'no_ball') {
      return `No ball! Free hit coming up. ${bowler} overstepped.`;
    }
    if (runs === 6) {
      return `SIX! ${striker} launches it over the boundary! What a magnificent hit against ${bowler}!`;
    }
    if (runs === 4) {
      return `FOUR! ${striker} drives it through the gap. Great shot off ${bowler}!`;
    }
    if (runs === 3) {
      return `Three runs! ${striker} and the partner run well between the wickets.`;
    }
    if (runs === 2) {
      return `Two runs taken. ${striker} works it into the gap off ${bowler}.`;
    }
    if (runs === 1) {
      return `Single taken. ${striker} nudges it towards mid-on.`;
    }
    return `Dot ball! ${bowler} beats ${striker} with a good delivery. Over ${overNumber}.${ballNumber}.`;
  }

  async moderateMessage(text: string): Promise<ModerationResult> {
    const lower = text.toLowerCase();
    for (const word of ABUSIVE_WORDS) {
      if (lower.includes(word)) {
        return { allowed: false, reason: 'Contains inappropriate content' };
      }
    }
    return { allowed: true };
  }

  async answerMatchQuestion(question: string, context: MatchContext): Promise<string> {
    const q = question.toLowerCase();

    if (q.includes('top scorer') || q.includes('highest scorer') || q.includes('most runs')) {
      if (context.topScorer) {
        return `${context.topScorer.name} is the top scorer with ${context.topScorer.runs} runs.`;
      }
      return "I don't have enough match data to answer that.";
    }

    if (q.includes('wicket') && (q.includes('most') || q.includes('top') || q.includes('took'))) {
      if (context.topBowler) {
        return `${context.topBowler.name} has taken the most wickets (${context.topBowler.wickets}).`;
      }
      return "I don't have bowling data available yet.";
    }

    if (q.includes('current score') || q.includes('score') && q.includes('what')) {
      return `The current score is ${context.currentScore}/${context.currentWickets} in ${context.overs} overs.`;
    }

    if (q.includes('how many runs') || q.includes('total runs')) {
      return `${context.currentScore} runs have been scored so far.`;
    }

    if (q.includes('how many wickets') || q.includes('wickets fallen')) {
      return `${context.currentWickets} wickets have fallen.`;
    }

    if (q.includes('last over') || q.includes('previous over')) {
      if (context.lastOver) {
        return `The last completed over (over ${context.lastOver.overNumber + 1}) had ${context.lastOver.runs} runs and ${context.lastOver.wickets} wicket(s).`;
      }
      return "No completed overs yet.";
    }

    if (q.includes('overs bowled') || q.includes('how many overs')) {
      return `${context.overs} overs have been bowled.`;
    }

    if (q.includes('highest scoring over') || q.includes('best over')) {
      if (context.highestScoringOver) {
        return `Over ${context.highestScoringOver.overNumber + 1} was the highest scoring over with ${context.highestScoringOver.runs} runs.`;
      }
      return "Not enough data available.";
    }

    if (q.includes('last boundary') || q.includes('last four') || q.includes('last six')) {
      if (context.lastBoundary) {
        return `The last boundary was scored by ${context.lastBoundary.striker} (${context.lastBoundary.runs} runs) in over ${context.lastBoundary.overNumber + 1}.`;
      }
      return "No boundary has been scored yet.";
    }

    return "I don't have enough information in the match data to answer that.";
  }

  async generateInningsSummary(context: InningsSummaryContext): Promise<string> {
    const highlights = [
      `Innings ${context.innings} complete: ${context.totalRuns}/${context.totalWickets} in ${context.overs} overs.`,
      context.topScorer ? `🏏 ${context.topScorer.name} top-scored with ${context.topScorer.runs} runs.` : '🏏 A collective batting effort.',
      context.highestScoringOver ? `💥 Over ${context.highestScoringOver.overNumber + 1} was the best over with ${context.highestScoringOver.runs} runs.` : '💥 Runs spread evenly across the innings.',
    ];
    return highlights.join(' ');
  }
}
