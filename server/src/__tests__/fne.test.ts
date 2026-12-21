import { afterEach, beforeAll, beforeEach, expect, it, jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import supertest from 'supertest';

const company = 'company-test';
const saleId = 'fe394081-5c88-4df1-98b9-393482a6caa1';
const lineId = '85e04b41-f274-46b8-92be-9208e9791542';
const invoiceId = 'e2b2d8da-a532-4c08-9182-f5b428ca468d';
const secret = 'test-only-session-key';
const submission = {
  confirmed: true,
  template: 'B2C',
  clientCompanyName: 'Client fictif',
  clientPhone: '0700000000',
  clientEmail: 'test@example.test',
  items: [{ id: lineId, description: 'Article fictif' }],
};

let certificate: { status: string } | null;
let role: string;
let saleCompany: string;
let app: express.Express;
const database = {
  user: {
    findUnique: jest.fn(async () => ({
      role, companyId: company, tokenVersion: 0, status: 'ACTIVE',
      company: { isActive: true, isLocked: false, trialEndsAt: null },
    })),
  },
  saleInvoice: {
    findFirst: jest.fn(async ({ where }: { where: { id: string; companyId: string } }) => {
      if (where.id !== saleId || where.companyId !== saleCompany) return null;
      return {
        status: 'PAID', paymentMethod: 'BANK_TRANSFER', totalHT: 10000, totalVAT: 1800, totalTTC: 11800,
        items: [{ id: lineId, quantity: 2, unitPrice: 5000, vatRate: 18, totalLineTTC: 11800 }],
        fneCertification: certificate,
      };
    }),
  },
  fneCertification: {
    create: jest.fn(async ({ data }: { data: { status: string } }) => {
      if (certificate) throw new Prisma.PrismaClientKnownRequestError('Duplicate', { code: 'P2002', clientVersion: 'test' });
      certificate = { status: data.status };
      return certificate;
    }),
    updateMany: jest.fn(async ({ data }: { data: { status: string } }) => {
      if (certificate?.status !== 'REJECTED') return { count: 0 };
      certificate = { status: data.status };
      return { count: 1 };
    }),
    update: jest.fn(async ({ data }: { data: { status: string } }) => {
      certificate = data;
      return certificate;
    }),
  },
};

jest.unstable_mockModule('../utils/prisma.js', () => ({ default: database }));

const mockedFetch = () => jest.spyOn(globalThis, 'fetch');
const submit = (body: object = submission) => supertest(app)
  .post(`/fne/${saleId}/issue`)
  .set('Authorization', `Bearer ${jwt.sign({ id: 'test-user', tv: 0 }, secret)}`)
  .send(body);

beforeAll(async () => {
  const router = (await import('../routes/fne.routes.js')).default;
  app = express().use(express.json()).use('/fne', router);
});

const savedEnv = { ...process.env };
beforeEach(() => {
  role = 'COMPTABLE';
  saleCompany = company;
  certificate = null;
  process.env.JWT_SECRET = secret;
  process.env.FNE_ENABLED = 'true';
  process.env.FNE_API_BASE_URL = 'https://fne.example.test/ws';
  process.env.FNE_COMPANY_CONFIG = JSON.stringify({
    [company]: { ncc: '0000000A', apiKey: 'mock-key', establishment: 'Siège', pointOfSale: 'Caisse' },
  });
});
afterEach(() => {
  process.env = { ...savedEnv };
  jest.restoreAllMocks();
});

function successfulResponse() {
  return Response.json({
    ncc: '0000000A',
    reference: '0000000A26000000001',
    token: 'https://fne.example.test/fr/verification/test',
    balance_sticker: 12,
    invoice: { id: invoiceId },
  });
}

it('utilise les montants de la vente et ne transmet qu’une fois lors de demandes simultanées', async () => {
  const send = mockedFetch().mockImplementation(async () => successfulResponse());
  const responses = await Promise.all([submit(), submit()]);
  expect(responses.map(response => response.status).sort()).toEqual([201, 409]);
  expect(responses.find(response => response.status === 201)?.body).toMatchObject({
    status: 'ISSUED', reference: '0000000A26000000001',
  });
  expect(send).toHaveBeenCalledTimes(1);
  const [url, options] = send.mock.calls[0];
  expect(url).toBe('https://fne.example.test/ws/external/invoices/sign');
  expect(options?.redirect).toBe('error');
  expect(JSON.parse(String(options?.body))).toMatchObject({
    paymentMethod: 'transfer',
    invoiceType: 'sale',
    isRne: false,
    items: [{ taxes: ['TVA'], quantity: 2, amount: 5000 }],
  });
});

it('bloque un renvoi après une réponse incertaine', async () => {
  const send = mockedFetch().mockRejectedValue(new Error('timeout'));
  expect((await submit()).body).toMatchObject({ status: 'REVIEW_REQUIRED' });
  expect((await submit()).status).toBe(409);
  expect(send).toHaveBeenCalledTimes(1);
});

it('permet une correction après un refus explicite de la DGI', async () => {
  const send = mockedFetch()
    .mockResolvedValueOnce(Response.json({ statusCode: 400, message: 'Client invalide' }, { status: 400 }))
    .mockResolvedValueOnce(successfulResponse());
  expect((await submit()).body).toMatchObject({ status: 'REJECTED' });
  expect((await submit({ ...submission, clientEmail: 'corrige@example.test' })).status).toBe(201);
  expect(send).toHaveBeenCalledTimes(2);
});

it('exige le NCC pour B2B et refuse les champs de montant fournis par le client', async () => {
  const send = mockedFetch().mockImplementation(async () => successfulResponse());
  expect((await submit({ ...submission, template: 'B2B' })).status).toBe(400);
  expect((await submit({ ...submission, totalTTC: 10 })).status).toBe(400);
  expect(send).not.toHaveBeenCalled();
});

it('refuse une autre entreprise ou un rôle non autorisé', async () => {
  const send = mockedFetch().mockImplementation(async () => successfulResponse());
  saleCompany = 'other-company';
  expect((await submit()).status).toBe(404);
  role = 'HR_MANAGER';
  expect((await submit()).status).toBe(403);
  expect(send).not.toHaveBeenCalled();
});

it('exige une connexion DGI HTTPS et activée avant de transmettre', async () => {
  const send = mockedFetch().mockImplementation(async () => successfulResponse());
  process.env.FNE_API_BASE_URL = 'http://fne.example.test/ws';
  expect((await submit()).status).toBe(503);
  expect(send).not.toHaveBeenCalled();
});
