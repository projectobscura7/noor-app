import { describe, expect, it } from 'vitest';
import {
  distanceToKaabaKm,
  headingFromAlpha,
  magneticDeclination,
  magneticToTrueHeading,
  normalizeDegrees,
  qiblaBearing,
  shortestAngleDelta,
  smoothHeading,
} from '@/lib/qibla';

describe('qiblaBearing', () => {
  it('matches known great-circle bearings to the Kaaba', () => {
    // Reference bearings from an online qibla calculator.
    expect(qiblaBearing(40.4093, 49.8671)).toBeCloseTo(207.18, 1); // Baku
    expect(qiblaBearing(51.5, -0.1)).toBeCloseTo(119.01, 1); // London
    expect(qiblaBearing(40.7128, -74.006)).toBeCloseTo(58.48, 1); // New York
  });

  it('is undefined-safe for malformed coordinates', () => {
    expect(qiblaBearing(Number.NaN, 0)).toBe(0);
    expect(qiblaBearing(0, Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('distanceToKaabaKm', () => {
  it('returns plausible great-circle distances', () => {
    expect(distanceToKaabaKm(40.4093, 49.8671)).toBeCloseTo(2314.4, 0);
    expect(distanceToKaabaKm(51.5, -0.1)).toBeCloseTo(4791.7, 0);
    expect(distanceToKaabaKm(Number.NaN, 0)).toBe(0);
  });
});

describe('angle helpers', () => {
  it('normalises angles into [0, 360)', () => {
    expect(normalizeDegrees(0)).toBe(0);
    expect(normalizeDegrees(-10)).toBe(350);
    expect(normalizeDegrees(370)).toBe(10);
    expect(normalizeDegrees(-730)).toBe(350);
  });

  it('takes the shortest signed turn across north', () => {
    expect(shortestAngleDelta(350, 10)).toBe(20);
    expect(shortestAngleDelta(10, 350)).toBe(-20);
    expect(shortestAngleDelta(0, 180)).toBe(180);
    expect(shortestAngleDelta(90, 90)).toBe(0);
  });

  it('converts the counter-clockwise device alpha to a compass heading', () => {
    expect(headingFromAlpha(0)).toBe(0);
    expect(headingFromAlpha(90)).toBe(270);
    expect(headingFromAlpha(270)).toBe(90);
    expect(headingFromAlpha(360)).toBe(0);
  });
});

describe('magneticDeclination', () => {
  const when = new Date('2026-12-03T00:00:00Z');

  it('returns the WMM2025 correction for known locations', () => {
    // NOAA WMM2025 reference values (degrees east of true north).
    expect(magneticDeclination(40.4093, 49.8671, when)).toBeCloseTo(6.52, 1); // Baku
    expect(magneticDeclination(51.5, -0.1, when)).toBeCloseTo(1.24, 1); // London
  });

  it('is zero for malformed coordinates', () => {
    expect(magneticDeclination(Number.NaN, 0, when)).toBe(0);
  });
});

describe('heading correction and smoothing', () => {
  it('turns a magnetic heading into a true-north heading', () => {
    expect(magneticToTrueHeading(180, 6.5)).toBeCloseTo(186.5);
    expect(magneticToTrueHeading(358, 4)).toBe(2);
    expect(magneticToTrueHeading(2, -4)).toBe(358);
  });

  it('smooths small jitter without wrapping the long way', () => {
    expect(smoothHeading(null, 350)).toBe(350);
    expect(smoothHeading(350, 10, 0.5)).toBe(0);
    expect(smoothHeading(10, 350, 0.5)).toBe(0);
  });

  it('follows real turns faster than sensor noise', () => {
    const smallStep = smoothHeading(0, 10, 0.2);
    const largeTurn = smoothHeading(0, 90, 0.2);
    expect(smallStep).toBeCloseTo(2);
    expect(largeTurn).toBeCloseTo(49.5);
  });
});
