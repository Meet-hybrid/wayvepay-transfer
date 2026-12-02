const MINOR_UNITS_PER_MAJOR = 100;

export function toMinorUnits(amount: number): number {
  const minor = Math.round(amount * MINOR_UNITS_PER_MAJOR);
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError(`Amount ${amount} cannot be represented exactly`);
  }
  return minor;
}

export function toMajorUnits(minor: number): number {
  return minor / MINOR_UNITS_PER_MAJOR;
}
