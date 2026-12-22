import {
  calculateOvers,
  calculateRunRate,
  getBucket,
  calculatePoints,
  getAdjacentBuckets,
} from '../../packages/shared/constants';

describe('calculateOvers', () => {
  it('returns 0.0 for 0 legal balls', () => {
    expect(calculateOvers(0)).toBe(0);
  });
  it('returns 1.0 for 6 legal balls', () => {
    expect(calculateOvers(6)).toBe(1.0);
  });
  it('returns 4.3 for 27 legal balls', () => {
    expect(calculateOvers(27)).toBe(4.3);
  });
  it('returns 10.0 for 60 legal balls', () => {
    expect(calculateOvers(60)).toBe(10.0);
  });
});

describe('calculateRunRate', () => {
  it('returns 0 for 0 legal balls', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
  });
  it('calculates correctly for 42 runs in 6 overs', () => {
    expect(calculateRunRate(42, 36)).toBe(7);
  });
  it('never divides by zero', () => {
    expect(() => calculateRunRate(10, 0)).not.toThrow();
    expect(calculateRunRate(10, 0)).toBe(0);
  });
});

describe('getBucket', () => {
  it('returns 0-5 for 0', () => expect(getBucket(0)).toBe('0-5'));
  it('returns 0-5 for 5', () => expect(getBucket(5)).toBe('0-5'));
  it('returns 6-10 for 6', () => expect(getBucket(6)).toBe('6-10'));
  it('returns 6-10 for 10', () => expect(getBucket(10)).toBe('6-10'));
  it('returns 11+ for 11', () => expect(getBucket(11)).toBe('11+'));
  it('returns 11+ for 20', () => expect(getBucket(20)).toBe('11+'));
});

describe('getAdjacentBuckets', () => {
  it('0-5 is adjacent to 6-10', () => {
    expect(getAdjacentBuckets('0-5')).toContain('6-10');
  });
  it('0-5 is NOT adjacent to 11+', () => {
    expect(getAdjacentBuckets('0-5')).not.toContain('11+');
  });
  it('6-10 is adjacent to both', () => {
    const adj = getAdjacentBuckets('6-10');
    expect(adj).toContain('0-5');
    expect(adj).toContain('11+');
  });
});

describe('calculatePoints', () => {
  it('Case 1: predict 0-5, actual 4 → 10pts', () => {
    expect(calculatePoints('0-5', '0-5')).toBe(10);
  });
  it('Case 2: predict 0-5, actual 8 → 3pts', () => {
    expect(calculatePoints('0-5', '6-10')).toBe(3);
  });
  it('Case 3: predict 0-5, actual 13 → 0pts', () => {
    expect(calculatePoints('0-5', '11+')).toBe(0);
  });
  it('predict 6-10, actual 11+ → 3pts', () => {
    expect(calculatePoints('6-10', '11+')).toBe(3);
  });
  it('predict 11+, actual 11+ → 10pts', () => {
    expect(calculatePoints('11+', '11+')).toBe(10);
  });
});
