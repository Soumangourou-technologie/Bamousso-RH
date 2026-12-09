/**
 * Tests de sécurité : connexion, session, CORS.
 * La base de données est simulée (aucune connexion réelle).
 */
import { describe, it, expect, jest, beforeAll, beforeEach } from '@jest/globals';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';

process.env.JWT_SECRET = 'secret-de-test';
process.env.NODE_ENV = 'production';
process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';

type FakeUser = Record<string, any>;
let users: FakeUser[] = [];

const byWhere = (where: any) => users.find(u =>
  (where.id === undefined || u.id === where.id) &&
  (where.email === undefined || (typeof where.email === 'string'
    ? u.email === where.email
    : u.email.toLowerCase() === where.email.equals.toLowerCase())));

const prismaMock = {
  user: {
    findUnique: jest.fn(async ({ where }: any) => byWhere(where) ?? null),
    findFirst: jest.fn(async ({ where }: any) => byWhere(where) ?? null),
    update: jest.fn(async ({ where, data }: any) => {
      const u = byWhere(where);
      if (!u) throw new Error('introuvable');
      for (const [k, v] of Object.entries(data)) {
        u[k] = (v as any)?.increment !== undefined ? u[k] + (v as any).increment : v;
      }
      return u;
    }),
  },
};

jest.unstable_mockModule('../utils/prisma.js', () => ({ default: prismaMock }));

let app: import('express').Express;
const ALLOWED = 'https://bamousso.com';
const EVIL = 'https://exemple-malveillant.test';

const sessionFor = (u: FakeUser, tv = u.tokenVersion) =>
  `token=${jwt.sign({ id: u.id, role: u.role, companyId: u.companyId, permissions: [], tv }, 'secret-de-test')}`;

beforeAll(async () => {
  app = (await import('../app.js')).default;
});

beforeEach(() => {
  const hash = bcrypt.hashSync('MotDePasse123', 4);
  const company = { id: 'c1', name: 'ACME', isActive: true, isLocked: false, trialEndsAt: null };
  users = [
    { id: 'u1', email: 'admin@acme.ci', password: hash, role: 'COMPANY_ADMIN', companyId: 'c1', status: 'ACTIVE', tokenVersion: 0, company, customRole: null, firstName: 'A', lastName: 'B' },
    { id: 'u2', email: 'parti@mail.ci', password: hash, role: 'PERSONAL', companyId: null, status: 'ACTIVE', tokenVersion: 0, company: null, customRole: null, firstName: 'C', lastName: 'D' },
    { id: 'u3', email: 'ancien@acme.ci', password: hash, role: 'EMPLOYEE', companyId: 'c1', status: 'INACTIVE', tokenVersion: 0, company, customRole: null, firstName: 'E', lastName: 'F' },
    { id: 'u4', email: 'attente@new.ci', password: hash, role: 'COMPANY_ADMIN', companyId: 'c2', status: 'ACTIVE', tokenVersion: 0, company: { ...company, id: 'c2', isActive: false }, customRole: null, firstName: 'G', lastName: 'H' },
    { id: 'u5', email: 'invite@acme.ci', password: hash, role: 'EMPLOYEE', companyId: 'c1', status: 'INVITED', tokenVersion: 0, company, customRole: null, firstName: 'I', lastName: 'J' },
  ];
});

const login = (email: string, password = 'MotDePasse123') =>
  request(app).post('/api/auth/login').set('X-Forwarded-For', `10.0.0.${Math.floor(Math.random() * 250)}`).send({ email, password });

describe('CORS et origine des requêtes (C1)', () => {
  it("ne renvoie pas d'autorisation CORS à une origine étrangère", async () => {
    const res = await request(app).get('/api/auth/me').set('Origin', EVIL);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('autorise le site officiel', async () => {
    const res = await request(app).get('/api/auth/me').set('Origin', ALLOWED);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
  });

  it("refuse une requête d'écriture venant d'une origine étrangère", async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', EVIL).send({ email: 'admin@acme.ci', password: 'MotDePasse123' });
    expect(res.status).toBe(403);
  });

  it('accepte une requête sans origine (application mobile, webhooks)', async () => {
    const res = await login('admin@acme.ci');
    expect(res.status).toBe(200);
  });
});

describe('Connexion', () => {
  it('connecte un administrateur entreprise et pose le cookie de session', async () => {
    const res = await login('admin@acme.ci');
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('COMPANY_ADMIN');
    expect(String(res.headers['set-cookie'])).toContain('token=');
  });

  it('connecte un particulier', async () => {
    const res = await login('parti@mail.ci');
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('PERSONAL');
  });

  it('accepte un e-mail saisi avec des majuscules et des espaces (M1)', async () => {
    const res = await login('  Admin@ACME.ci ');
    expect(res.status).toBe(200);
  });

  it('laisse se connecter un salarié invité', async () => {
    expect((await login('invite@acme.ci')).status).toBe(200);
  });

  it('refuse un mauvais mot de passe', async () => {
    const res = await login('admin@acme.ci', 'faux');
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Identifiants invalides');
  });

  it('répond pareil pour un e-mail inconnu', async () => {
    const res = await login('personne@nulle.part');
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Identifiants invalides');
  });

  it('répond 400 (et non 500) à un e-mail mal formé (M2)', async () => {
    const res = await login('pas-un-email');
    expect(res.status).toBe(400);
  });

  it("ne révèle pas l'existence d'un compte en attente sans le bon mot de passe (M3)", async () => {
    const res = await login('attente@new.ci', 'faux');
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Identifiants invalides');
  });

  it('refuse un salarié désactivé (E1)', async () => {
    const res = await login('ancien@acme.ci');
    expect(res.status).toBe(403);
    expect(res.headers['set-cookie']).toBeUndefined();
  });
});

describe('Session', () => {
  it('accepte une session valide', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', sessionFor(users[0]));
    expect(res.status).toBe(200);
  });

  it("coupe immédiatement la session d'un salarié désactivé (E1)", async () => {
    const cookie = sessionFor(users[0]);
    users[0].status = 'INACTIVE';
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(401);
  });

  it('invalide le jeton après déconnexion, même copié (E2)', async () => {
    const cookie = sessionFor(users[0]);
    const out = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    expect(out.status).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(401);
  });

  it("accepte les jetons émis avant la mise à jour (sans version)", async () => {
    const old = `token=${jwt.sign({ id: 'u1', role: 'COMPANY_ADMIN', companyId: 'c1' }, 'secret-de-test')}`;
    expect((await request(app).get('/api/auth/me').set('Cookie', old)).status).toBe(200);
  });

  it("refuse un jeton d'inscription utilisé comme session", async () => {
    const pending = `token=${jwt.sign({ purpose: 'company-registration', email: 'x@y.ci' }, 'secret-de-test')}`;
    expect((await request(app).get('/api/auth/me').set('Cookie', pending)).status).toBe(401);
  });

  it('refuse un jeton falsifié', async () => {
    const forged = `token=${jwt.sign({ id: 'u1', role: 'SUPER_ADMIN' }, 'autre-secret')}`;
    expect((await request(app).get('/api/auth/me').set('Cookie', forged)).status).toBe(401);
  });

  it("utilise le rôle en base, pas celui écrit dans le jeton", async () => {
    const cookie = `token=${jwt.sign({ id: 'u2', role: 'SUPER_ADMIN', tv: 0 }, 'secret-de-test')}`;
    const res = await request(app).get('/api/careers/company/jobs').set('Cookie', cookie);
    expect(res.status).toBe(403);
  });
});
