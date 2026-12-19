import { describe, expect, it } from 'vitest';
import { getAqiCategory, getAqiStyle } from '../aqi';

describe('AQI classification utilities', () => {
  it('maps AQI values to expected categories and styles', () => {
    expect(getAqiCategory(40)).toBe('Good');
    expect(getAqiStyle(40).shortLabel).toBe('Good');
    expect(getAqiStyle(95).shortLabel).toBe('Moderate');
    expect(getAqiStyle(130).shortLabel).toBe('Sensitive');
    expect(getAqiStyle(185).shortLabel).toBe('Unhealthy');
    expect(getAqiStyle(240).shortLabel).toBe('Very Unhealthy');
    expect(getAqiStyle(350).shortLabel).toBe('Hazardous');
  });
});
