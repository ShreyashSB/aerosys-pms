import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRIES, findCity, suggestCity } from './places.js';
import { ProjectLocationSchema } from './projects.dto.js';

describe('places', () => {
  it('is an exact copy of the web app list', () => {
    const api = readFileSync(fileURLToPath(new URL('./places.ts', import.meta.url)), 'utf8');
    const web = readFileSync(fileURLToPath(new URL('../../../web/src/domain/places.ts', import.meta.url)), 'utf8');
    expect(api).toBe(web);
  });

  it('has no duplicate states or cities and every city sits inside India', () => {
    for (const c of COUNTRIES) {
      expect(new Set(c.states.map((s) => s.name)).size).toBe(c.states.length);
      for (const s of c.states) {
        expect(new Set(s.cities.map((x) => x.name)).size).toBe(s.cities.length);
        for (const city of s.cities) {
          expect(city.lat).toBeGreaterThan(6);
          expect(city.lat).toBeLessThan(37);
          expect(city.lng).toBeGreaterThan(68);
          expect(city.lng).toBeLessThan(98);
        }
      }
    }
  });

  it.each([
    ['Hinjewadi Phase 2, Pune', 'Pune'],
    ['Mahape, Navi Mumbai', 'Navi Mumbai'],
    ['Jalna Road, Aurangabad', 'Chhatrapati Sambhajinagar'],
    ['Whitefield, Bangalore', 'Bengaluru'],
    ['Talegaon MIDC', 'Talegaon Dabhade'],
    ['Gurgaon Sector 44', 'Gurugram'],
  ])('suggests a city for "%s"', (text, city) => {
    expect(suggestCity(text)?.city).toBe(city);
  });

  it('suggests nothing for text without a known place', () => {
    expect(suggestCity('Plant 2')).toBeNull();
    expect(suggestCity('')).toBeNull();
  });

  it('accepts only listed places', () => {
    expect(findCity('India', 'Maharashtra', 'Pune')).toBeDefined();
    expect(ProjectLocationSchema.safeParse({ state: 'Maharashtra', city: 'Pune' }).success).toBe(true);
    expect(ProjectLocationSchema.safeParse({ state: 'Karnataka', city: 'Pune' }).success).toBe(false);
    expect(ProjectLocationSchema.safeParse({ state: 'Maharashtra', city: 'Atlantis' }).success).toBe(false);
    expect(ProjectLocationSchema.safeParse({ country: 'Mars', state: 'Maharashtra', city: 'Pune' }).success).toBe(false);
  });
});
