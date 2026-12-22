import { MockAIProvider } from '../../apps/api/src/ai/MockAIProvider';

const ai = new MockAIProvider();

describe('MockAIProvider.generateCommentary', () => {
  it('generates wicket commentary correctly', async () => {
    const result = await ai.generateCommentary({
      runs: 0, wicket: true, extraType: null,
      striker: 'Rahul', nonStriker: 'Virat', bowler: 'Starc',
      overNumber: 2, ballNumber: 3, legalDelivery: true,
    });
    expect(result).toMatch(/wicket/i);
    // Must not claim wicket when it's not a wicket
  });

  it('does not claim wicket for a 4', async () => {
    const result = await ai.generateCommentary({
      runs: 4, wicket: false, extraType: null,
      striker: 'Rohit', nonStriker: 'Gill', bowler: 'Cummins',
      overNumber: 5, ballNumber: 2, legalDelivery: true,
    });
    expect(result).not.toMatch(/wicket/i);
    expect(result).toMatch(/four/i);
  });

  it('generates dot ball commentary', async () => {
    const result = await ai.generateCommentary({
      runs: 0, wicket: false, extraType: null,
      striker: 'Kohli', nonStriker: 'Sharma', bowler: 'Hazlewood',
      overNumber: 1, ballNumber: 1, legalDelivery: true,
    });
    expect(result).toBeTruthy();
    expect(typeof result).toBe('string');
  });
});

describe('MockAIProvider.moderateMessage', () => {
  it('allows normal cricket chat', async () => {
    const result = await ai.moderateMessage('What a great match!');
    expect(result.allowed).toBe(true);
  });

  it('blocks abusive content', async () => {
    const result = await ai.moderateMessage('you stupid idiot');
    expect(result.allowed).toBe(false);
  });
});

describe('MockAIProvider.answerMatchQuestion', () => {
  const context = {
    matchId: 'demo',
    matchName: 'India vs Australia',
    status: 'LIVE',
    currentScore: 142,
    currentWickets: 4,
    overs: 18.2,
    topScorer: { name: 'Rahul', runs: 37 },
    topBowler: { name: 'Starc', wickets: 2 },
    lastOver: { overNumber: 17, runs: 8, wickets: 0 },
    lastBoundary: { striker: 'Kohli', runs: 4, overNumber: 17 },
    highestScoringOver: { overNumber: 5, runs: 18 },
    recentBalls: [],
  };

  it('answers top scorer question with grounded data', async () => {
    const answer = await ai.answerMatchQuestion('Who is the top scorer?', context);
    expect(answer).toMatch(/Rahul/);
    expect(answer).toMatch(/37/);
  });

  it('refuses to answer questions outside match context', async () => {
    const answer = await ai.answerMatchQuestion("What is Rahul's IPL career average?", context);
    expect(answer).toMatch(/don't have/i);
  });

  it('answers current score question', async () => {
    const answer = await ai.answerMatchQuestion('What is the current score?', context);
    expect(answer).toMatch(/142/);
  });
});
