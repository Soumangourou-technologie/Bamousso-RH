/**
 * Certificats de la Bamousso Académie : numéro, vérification publique, liste et PDF.
 * La base de données est simulée (aucune connexion réelle).
 */
import { describe, it, expect, jest, beforeAll, beforeEach } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';

process.env.JWT_SECRET = 'secret-de-test';
process.env.NODE_ENV = 'production';
process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';

const PILOT = 'prospection-commerciale-v1';
const passedAt = new Date('2026-12-01T10:00:00.000Z');

const learner = { id: 'u2', role: 'PERSONAL', companyId: null, status: 'ACTIVE', tokenVersion: 0, company: null, customRole: null, firstName: 'Awa', lastName: 'Koné' };
let progress: { userId: string; courseId: string; activity: string; createdAt: Date }[] = [];

const withUser = (row: typeof progress[number]) => ({ ...row, user: { firstName: learner.firstName, lastName: learner.lastName } });

const prismaMock = {
  user: {
    findUnique: jest.fn(async ({ where }: any) => (where.id === learner.id ? learner : null)),
  },
  academyCourse: {
    findUnique: jest.fn(async () => null),
    findFirst: jest.fn(async () => null),
    findMany: jest.fn(async () => []),
  },
  academyProgress: {
    findMany: jest.fn(async ({ where }: any) => progress
      .filter(row => (where.userId === undefined || row.userId === where.userId)
        && (where.courseId === undefined || row.courseId === where.courseId)
        && (where.activity === undefined || row.activity === where.activity))
      .map(withUser)),
    findUnique: jest.fn(async ({ where }: any) => {
      const key = where.userId_courseId_activity;
      const row = progress.find(r => r.userId === key.userId && r.courseId === key.courseId && r.activity === key.activity);
      return row ? withUser(row) : null;
    }),
  },
};

jest.unstable_mockModule('../utils/prisma.js', () => ({ default: prismaMock }));

let app: import('express').Express;
let certificateCode: typeof import('../academy/certificates.js').certificateCode;
let normalizeCertificateCode: typeof import('../academy/certificates.js').normalizeCertificateCode;

const session = () => `token=${jwt.sign({ id: learner.id, role: learner.role, companyId: null, permissions: [], tv: 0 }, 'secret-de-test')}`;

beforeAll(async () => {
  app = (await import('../app.js')).default;
  ({ certificateCode, normalizeCertificateCode } = await import('../academy/certificates.js'));
});

beforeEach(() => {
  progress = [
    { userId: 'u2', courseId: PILOT, activity: 'enrollment', createdAt: new Date('2026-11-30T09:00:00.000Z') },
    { userId: 'u2', courseId: PILOT, activity: 'quiz-passed', createdAt: passedAt },
  ];
});

describe('numéro de certificat', () => {
  it('est stable et au format BAM-XXXX-XXXX-XXXX', () => {
    const code = certificateCode('u2', PILOT, passedAt);
    expect(code).toMatch(/^BAM-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(certificateCode('u2', PILOT, new Date(passedAt))).toBe(code);
    expect(certificateCode('u3', PILOT, passedAt)).not.toBe(code);
  });

  it('accepte une saisie en minuscules, avec ou sans tirets', () => {
    const code = certificateCode('u2', PILOT, passedAt);
    expect(normalizeCertificateCode(code.toLowerCase())).toBe(code);
    expect(normalizeCertificateCode(code.replace(/-/g, ' '))).toBe(code);
    expect(normalizeCertificateCode('BAM-1234')).toBeNull();
  });
});

describe('vérification publique', () => {
  it('confirme un certificat authentique sans connexion', async () => {
    const code = certificateCode('u2', PILOT, passedAt);
    const res = await request(app).get(`/api/academy/certificates/verify/${code.toLowerCase()}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ valid: true, holder: 'Awa Koné', courseTitle: 'Prospection commerciale', code });
  });

  it('refuse un numéro inventé', async () => {
    const res = await request(app).get('/api/academy/certificates/verify/BAM-AAAA-BBBB-CCCC');
    expect(res.status).toBe(404);
    expect(res.body.valid).toBe(false);
  });

  it('refuse un numéro mal formé', async () => {
    const res = await request(app).get('/api/academy/certificates/verify/n-importe-quoi');
    expect(res.status).toBe(404);
  });
});

describe('mes certificats', () => {
  it('exige une connexion', async () => {
    const res = await request(app).get('/api/academy/certificates');
    expect(res.status).toBe(401);
  });

  it('liste uniquement les formations réussies', async () => {
    const res = await request(app).get('/api/academy/certificates').set('Cookie', session());
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{
      courseId: PILOT,
      courseTitle: 'Prospection commerciale',
      issuedAt: passedAt.toISOString(),
      code: certificateCode('u2', PILOT, passedAt),
    }]);
  });
});

describe('PDF du certificat', () => {
  it('se télécharge avec le numéro dans le nom du fichier', async () => {
    const res = await request(app).get('/api/academy/certificate').set('Cookie', session())
      .buffer(true).parse((r, done) => { const chunks: Buffer[] = []; r.on('data', c => chunks.push(c)); r.on('end', () => done(null, Buffer.concat(chunks))); });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain(certificateCode('u2', PILOT, passedAt));
    expect((res.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });

  it("n'est pas disponible avant la réussite du quiz", async () => {
    progress = progress.filter(row => row.activity !== 'quiz-passed');
    const res = await request(app).get('/api/academy/certificate').set('Cookie', session());
    expect(res.status).toBe(404);
  });
});
