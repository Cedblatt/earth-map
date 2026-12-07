import { describe, expect, it } from 'vitest';
import { clampSolarTime, darkness, solarAltitude, solarHourAngle, solarPosition, terminator } from './astronomy';
const sun = (date: string) => solarPosition(Date.parse(date));
describe('Lokale Sonnenrechnung', () => {
  it('NOAA/Meeus reference 2003-10-17 19:30:30 UTC, Colorado', () => {
    const s = sun('2003-10-17T19:30:30Z');
    expect(s.declination).toBeCloseTo(-9.315, 1);
    expect(s.equationOfTime).toBeCloseTo(14.64, 1);
    // Published SPA topocentric zenith 50.1116°, small parallax/refraction omitted.
    expect(90 - solarAltitude(-105.1786, 39.742476, s)).toBeCloseTo(50.11, 1);
  });
  it.each(['2026-03-20T14:46:00Z', '2026-09-23T00:05:00Z'])('Äquinoktium %s', date => {
    expect(Math.abs(sun(date).declination)).toBeLessThan(.05);
  });
  it.each([['2026-06-21T08:24:00Z', 23.438], ['2026-12-21T20:50:00Z', -23.438]] as const)('Sonnenwende %s', (date, dec) => {
    expect(sun(date).declination).toBeCloseTo(dec, 1);
  });
  it.each(['1900-01-01T00:00:00Z', '2026-03-20T12:00:00Z', '2026-06-21T00:00:00Z', '2026-12-21T12:00:00Z', '2100-12-31T23:59:00Z'])('Terminator ist ein vollständiger 0°-Großkreis: %s', date => {
    const s = sun(date), points = terminator(s, 720);
    for (const p of points) expect(Math.abs(solarAltitude(p.lon, p.lat, s))).toBeLessThan(.00001);
    expect(points[0].lon).toBeCloseTo(points.at(-1)!.lon, 8);
  });
  it('Sonnenpunkt steht im Zenit und Gegenpunkt im Nadir', () => {
    const s = sun('2026-11-27T15:00:00Z');
    expect(solarAltitude(s.subsolarLon, s.subsolarLat, s)).toBeCloseTo(90, 5);
    expect(solarAltitude(s.subsolarLon + 180, -s.subsolarLat, s)).toBeCloseTo(-90, 5);
    expect(solarHourAngle(s.subsolarLon, s)).toBeCloseTo(0);
  });
  it('Arktis/Antarktis haben korrekten Polartag und Polarnacht', () => {
    for (const hour of [0, 6, 12, 18]) {
      const summer = sun(`2026-06-21T${String(hour).padStart(2, '0')}:00:00Z`);
      const winter = sun(`2026-12-21T${String(hour).padStart(2, '0')}:00:00Z`);
      for (const lon of [-180, -90, 0, 90, 180]) {
        expect(solarAltitude(lon, 80, summer)).toBeGreaterThan(0);
        expect(solarAltitude(lon, -80, summer)).toBeLessThan(0);
        expect(solarAltitude(lon, 80, winter)).toBeLessThan(0);
        expect(solarAltitude(lon, -80, winter)).toBeGreaterThan(0);
      }
    }
  });
  it('Datumsgrenze ist stetig und 12 Stunden verschieben die Nachtseite', () => {
    const a = sun('2026-03-20T00:00:00Z'), b = sun('2026-03-20T12:00:00Z');
    expect(solarAltitude(-180, 45, a)).toBeCloseTo(solarAltitude(180, 45, a), 10);
    expect(solarAltitude(0, 0, a)).toBeLessThan(-80);
    expect(solarAltitude(0, 0, b)).toBeGreaterThan(80);
  });
  it('Dämmerung ist stetig und monoton, Grenzen −6/−12/−18°', () => {
    expect(darkness(1, true)).toBe(0); expect(darkness(-6, true)).toBeCloseTo(.28);
    expect(darkness(-12, true)).toBeCloseTo(.62); expect(darkness(-18, true)).toBe(1);
    for (let a = -90; a < 90; a += .2) expect(darkness(a, true)).toBeGreaterThanOrEqual(darkness(a + .1, true));
    expect(darkness(1, false)).toBe(0); expect(darkness(-1, false)).toBe(1);
  });
  it('UTC, ungültige Daten und zeitliche Grenzen', () => {
    expect(sun('2026-01-01T12:00:00Z')).toEqual(sun('2026-01-01T13:00:00+01:00'));
    expect(() => solarPosition(NaN)).toThrow();
    expect(clampSolarTime(Date.UTC(1800, 0, 1))).toBe(Date.UTC(1900, 0, 1));
  });
});
