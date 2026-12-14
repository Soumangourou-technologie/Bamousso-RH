import { afterEach, describe, expect, it } from '@jest/globals';
import { frontendUrl } from '../utils/frontendUrl.js';

const original = process.env.FRONTEND_URL;
afterEach(() => { if (original === undefined) delete process.env.FRONTEND_URL; else process.env.FRONTEND_URL = original; });

describe('Adresse publique du site', () => {
  it('utilise bamousso.com si FRONTEND_URL est absente', () => {
    delete process.env.FRONTEND_URL;
    expect(frontendUrl()).toBe('https://bamousso.com');
  });
  it('utilise bamousso.com si FRONTEND_URL est vide', () => {
    process.env.FRONTEND_URL = '  ';
    expect(frontendUrl()).toBe('https://bamousso.com');
  });
  it('respecte FRONTEND_URL et retire la barre finale', () => {
    process.env.FRONTEND_URL = 'https://exemple.bamousso.com/';
    expect(frontendUrl()).toBe('https://exemple.bamousso.com');
  });
});
