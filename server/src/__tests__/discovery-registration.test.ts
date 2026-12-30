import { beforeAll, describe, expect, it, jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';

process.env.JWT_SECRET = 'discovery-registration-test';
const company = {
  findFirst: jest.fn(async () => null),
  create: jest.fn(async ({ data }: any) => ({ id: 'company1', ...data })),
  update: jest.fn(async (_args: unknown) => ({})),
};
const user = {
  findUnique: jest.fn(async () => null),
  findFirst: jest.fn(async () => null),
  create: jest.fn(async ({ data }: any) => ({ id: 'admin1', email: data.email, companyId: data.companyId, role: data.role, tokenVersion: 0 })),
};
const transaction = jest.fn(async (callback: any) => callback({ company, user }));
jest.unstable_mockModule('../utils/prisma.js', () => ({ default: { user, company, $transaction: transaction } }));
const app = express();
beforeAll(async () => {
  const { registerCompany, register } = await import('../controllers/auth.controller.js');
  app.use(express.json());
  app.post('/company', registerCompany);
  app.post('/personal', register);
});
const form = { companyName: 'Restaurant', firstName: 'Awa', lastName: 'Test', phone: '0102030405',
  email: 'admin@example.org', password: 'SamplePass12', employeeCount: 8 };

describe('Création et connexion sans passage en caisse', () => {
  it('déduit la formule de l’effectif sans accorder de droits payants', async () => {
    const res = await request(app).post('/company').send({ ...form, plan: 'KORO', subscriptionStatus: 'ACTIVE' }).expect(201);
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly');
    expect(res.body.company).toMatchObject({ plan: 'LOUBA', subscriptionStatus: 'DISCOVERY', trialEndsAt: null, subscriptionEndsAt: null });
    expect(res.body.user.role).toBe('COMPANY_ADMIN');
    expect(res.body.pendingRegistrationToken).toBeUndefined();
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(company.update).toHaveBeenCalledWith({ where: { id: 'company1' }, data: { managerId: 'admin1' } });
  });
  it('refuse les effectifs non valides', async () => {
    await request(app).post('/company').send({ ...form, employeeCount: -1 }).expect(400);
    await request(app).post('/company').send({ ...form, employeeCount: 1.5 }).expect(400);
  });
  it('ouvre immédiatement une session personnelle', async () => {
    const res = await request(app).post('/personal').send(form).expect(201);
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly');
    expect(res.body.user.role).toBe('PERSONAL');
    expect(res.body.company).toBeNull();
  });
});
