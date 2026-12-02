import { toMajorUnits, toMinorUnits } from './money.js';

describe('money', () => {
  it('converts naira to kobo exactly', () => {
    expect(toMinorUnits(20_000)).toBe(2_000_000);
    expect(toMinorUnits(0.1)).toBe(10);
    expect(toMinorUnits(1.15)).toBe(115);
    expect(toMinorUnits(19.99)).toBe(1999);
  });

  it('converts kobo back to naira', () => {
    expect(toMajorUnits(2_000_050)).toBe(20_000.5);
  });

  it('refuses amounts too large to represent exactly', () => {
    expect(() => toMinorUnits(Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
  });
});
