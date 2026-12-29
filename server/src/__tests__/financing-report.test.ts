import { beforeAll, beforeEach, expect, it, jest } from '@jest/globals';
import express from 'express';
import jwt from 'jsonwebtoken';
import supertest from 'supertest';

const secret = 'test-only-session-key';
const company = 'company-test';
let role: string;
let permissions: string[];
let app: express.Express;

const database = {
  user: {
    findUnique: jest.fn(async () => ({
      role, companyId: company, tokenVersion: 0, status: 'ACTIVE', customRole: { permissions },
      company: { isActive: true, isLocked: false, trialEndsAt: null },
    })),
  },
  company: { findUnique: jest.fn((query: unknown) => (void query, { name: 'Entreprise de test' })) },
  saleInvoice: { findMany: jest.fn((query: unknown) => (void query, [] as unknown[])) },
  companyTransaction: { findMany: jest.fn((query: unknown) => (void query, [] as unknown[])) },
  $transaction: jest.fn(async (queries: unknown[]) => queries),
};

jest.unstable_mockModule('../utils/prisma.js', () => ({ default: database }));
jest.unstable_mockModule('@prisma/client', () => ({ PrismaClient: function PrismaClient() { return database; } }));

const load = (query: string) => supertest(app)
  .get(`/accounting/financing-report${query}`)
  .set('Authorization', `Bearer ${jwt.sign({ id: 'test-user', tv: 0 }, secret)}`);

beforeAll(async () => {
  process.env.JWT_SECRET = secret;
  const { default: routes } = await import('../routes/accounting.routes.js');
  app = express();
  app.use('/accounting', routes);
});

beforeEach(() => {
  jest.clearAllMocks();
  role = 'COMPTABLE';
  permissions = [];
});

it('limite le rapport à l’entreprise connectée et inclut toute la dernière journée', async () => {
  const response = await load('?start=2026-09-01&end=2026-11-30&companyId=autre-entreprise');
  expect(response.status).toBe(200);
  expect(response.body.companyName).toBe('Entreprise de test');
  const dates = { gte: new Date('2026-09-01T00:00:00Z'), lt: new Date('2026-12-01T00:00:00Z') };
  expect(database.saleInvoice.findMany.mock.calls[0][0]).toMatchObject({ where: { companyId: company, createdAt: dates } });
  expect(database.companyTransaction.findMany.mock.calls[0][0]).toMatchObject({ where: { companyId: company, date: dates } });
});

it('refuse un salarié sans droit sur la comptabilité', async () => {
  role = 'EMPLOYEE';
  expect((await load('?start=2026-09-01&end=2026-11-30')).status).toBe(403);
  expect(database.saleInvoice.findMany).not.toHaveBeenCalled();
});

it('accepte un rôle personnalisé qui peut voir la comptabilité', async () => {
  role = 'EMPLOYEE';
  permissions = ['view_accounting'];
  expect((await load('?start=2026-09-01&end=2026-11-30')).status).toBe(200);
});

it('refuse une période absente, invalide ou inversée', async () => {
  for (const query of ['', '?start=2026-02-30&end=2026-03-01', '?start=2026-11-30&end=2026-09-01']) {
    expect((await load(query)).status).toBe(400);
  }
});
