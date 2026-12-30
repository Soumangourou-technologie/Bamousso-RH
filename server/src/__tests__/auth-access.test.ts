import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

// Le middleware relit le compte (et son entreprise) en une seule requête user.findUnique
const findCompany = jest.fn<() => Promise<unknown>>();
const findAccount = jest.fn<() => Promise<unknown>>();
jest.unstable_mockModule('../utils/prisma.js', () => ({ default: { company: { findUnique: findCompany }, user: { findUnique: findAccount } } }));
const { authenticate, authenticateAccount } = await import('../middleware/auth.js');
const testSecret = 'local-test-secret-not-for-production';
const previousSecret = process.env.JWT_SECRET;
afterEach(() => { jest.clearAllMocks(); if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });

async function request(path: string, company: unknown, personal = false, allowPersonal = false) {
  process.env.JWT_SECRET = testSecret;
  findAccount.mockResolvedValue(personal
    ? { role: 'PERSONAL', companyId: null, status: 'ACTIVE', tokenVersion: 0, company: null }
    : { role: 'COMPANY_ADMIN', companyId: 'company', status: 'ACTIVE', tokenVersion: 0, company });
  const token = jwt.sign(personal ? { id: 'candidate', role: 'PERSONAL' } : { id: 'admin', role: 'COMPANY_ADMIN', companyId: 'company' }, testSecret);
  const req = { cookies: { token }, path: path.replace('/api/auth', ''), originalUrl: path, header: () => undefined };
  const json = jest.fn();
  const status = jest.fn();
  const res = { status, json, sendStatus: jest.fn() };
  status.mockReturnValue(res);
  const next = jest.fn();
  await (allowPersonal ? authenticateAccount : authenticate)(req as never, res as unknown as Response, next as NextFunction);
  return { status, json, next };
}

describe('Statut de session et isolation des espaces', () => {
  it('permet de lire son statut lorsque l’entreprise est verrouillée', async () => {
    const result = await request('/api/auth/me', { isActive: true, isLocked: true });
    expect(result.next).toHaveBeenCalledTimes(1);
  });
  it('permet la déconnexion d’une entreprise verrouillée', async () => {
    const result = await request('/api/auth/logout', { isActive: true, isLocked: true });
    expect(result.next).toHaveBeenCalledTimes(1);
  });
  it('ne confond pas une route métier /me avec le statut de session', async () => {
    const result = await request('/api/careers/me', { isActive: true, isLocked: true });
    expect(result.status).toHaveBeenCalledWith(423);
    expect(result.next).not.toHaveBeenCalled();
  });
  it('continue de refuser les données métier à une entreprise verrouillée', async () => {
    const result = await request('/api/employees', { isActive: true, isLocked: true });
    expect(result.status).toHaveBeenCalledWith(423);
    expect(result.next).not.toHaveBeenCalled();
  });
  it('permet le statut mais refuse les données lorsque le paiement est en attente', async () => {
    expect((await request('/api/auth/me', { isActive: false })).next).toHaveBeenCalled();
    expect((await request('/api/employees', { isActive: false })).status).toHaveBeenCalledWith(403);
  });
  it('traite une entreprise absente sans exception ni accès', async () => {
    const result = await request('/api/auth/me', null);
    expect(result.status).toHaveBeenCalledWith(403);
    expect(result.next).not.toHaveBeenCalled();
  });
  it('interdit les routes entreprise à un particulier', async () => {
    const result = await request('/api/employees', null, true);
    expect(result.status).toHaveBeenCalledWith(403);
    expect(result.next).not.toHaveBeenCalled();
  });
  it('permet le parcours candidat sur une route personnelle autorisée', async () => {
    const result = await request('/api/careers/me', null, true, true);
    expect(result.next).toHaveBeenCalledTimes(1);
    expect(findCompany).not.toHaveBeenCalled();
  });
});

describe('Compte découverte', () => {
  const company = { isActive: true, isLocked: false, subscriptionStatus: 'DISCOVERY' };
  it.each(['/api/auth/me', '/api/auth/logout'])('conserve la session sur %s', async path => {
    expect((await request(path, company)).next).toHaveBeenCalled();
  });
  it.each(['/api/employees', '/api/attendances', '/api/accounting', '/api/sales'])('bloque %s sans paiement', async path => {
    const result = await request(path, company);
    expect(result.status).toHaveBeenCalledWith(402);
    expect(result.next).not.toHaveBeenCalled();
  });
  it('bloque un abonnement arrivé à échéance avant le passage du cron', async () => {
    const result = await request('/api/employees', { ...company, subscriptionStatus: 'ACTIVE', subscriptionEndsAt: new Date(0) });
    expect(result.status).toHaveBeenCalledWith(402);
  });
});
