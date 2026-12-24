import { afterEach, describe, expect, it, jest } from '@jest/globals';

const findUsers = jest.fn<(args: any) => Promise<unknown>>();
const createMany = jest.fn<(args: any) => Promise<{ count: number }>>();
jest.unstable_mockModule('../utils/prisma.js', () => ({
  default: { user: { findMany: findUsers }, attendance: { createMany } },
}));
jest.unstable_mockModule('../utils/logger.js', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.unstable_mockModule('../utils/mailer.js', () => ({ resend: {} }));

const { markMissingAbsences, shiftEnd } = await import('../utils/autoAbsence.js');
const { isCronAuthorized } = await import('../controllers/cron.controller.js');

const previousSecret = process.env.CRON_SECRET;
afterEach(() => {
  jest.clearAllMocks();
  if (previousSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = previousSecret;
});

describe('shiftEnd', () => {
  it('place la fin de journée à l’heure donnée, ou 17:00 par défaut', () => {
    const day = new Date('2026-12-23T00:00:00Z');
    expect(shiftEnd(day, '18:30')?.toISOString()).toBe('2026-12-23T18:30:00.000Z');
    expect(shiftEnd(day, null)?.toISOString()).toBe('2026-12-23T17:00:00.000Z');
    expect(shiftEnd(day, '25:00')).toBeNull();
    expect(shiftEnd(day, 'midi')).toBeNull();
  });
});

describe('markMissingAbsences', () => {
  it('ne fait rien le week-end', async () => {
    expect(await markMissingAbsences({ now: new Date('2026-12-26T20:00:00Z') })).toBe(0);
    expect(findUsers).not.toHaveBeenCalled();
  });

  it('marque absents seulement ceux dont l’horaire est terminé', async () => {
    findUsers
      .mockResolvedValueOnce([{ companyId: 'c1' }]) // entreprises qui pointent
      .mockResolvedValueOnce([
        { id: 'fini', workSchedule: { endTime: '16:00', type: 'STANDARD' } },
        { id: 'pas-fini', workSchedule: { endTime: '20:00', type: 'STANDARD' } },
        { id: 'defaut', workSchedule: null },
        { id: 'nuit', workSchedule: { endTime: '06:00', type: 'NIGHT' } },
      ]);
    createMany.mockResolvedValue({ count: 2 });

    const created = await markMissingAbsences({ companyId: 'c1', now: new Date('2026-12-23T17:30:00Z') });

    expect(created).toBe(2);
    const data = createMany.mock.calls[0][0].data as Array<{ employeeId: string; status: string }>;
    expect(data.map((d) => d.employeeId).sort()).toEqual(['defaut', 'fini']);
    expect(data.every((d) => d.status === 'ABSENT')).toBe(true);
  });

  it('ignore une entreprise qui n’utilise pas le pointage', async () => {
    findUsers.mockResolvedValueOnce([{ companyId: 'autre' }]);
    expect(await markMissingAbsences({ companyId: 'c1', now: new Date('2026-12-23T20:00:00Z') })).toBe(0);
    expect(createMany).not.toHaveBeenCalled();
  });
});

describe('isCronAuthorized', () => {
  const req = (headers: Record<string, string> = {}, query: Record<string, string> = {}) => ({ headers, query }) as any;

  it('refuse tout quand CRON_SECRET n’est pas configuré', () => {
    delete process.env.CRON_SECRET;
    expect(isCronAuthorized(req())).toBe(false);
    expect(isCronAuthorized(req({ authorization: 'Bearer undefined' }))).toBe(false);
  });

  it('accepte le secret de Vercel Cron et refuse un mauvais secret', () => {
    process.env.CRON_SECRET = 'secret-de-test';
    expect(isCronAuthorized(req({ authorization: 'Bearer secret-de-test' }))).toBe(true);
    expect(isCronAuthorized(req({ 'x-cron-auth': 'secret-de-test' }))).toBe(true);
    expect(isCronAuthorized(req({ authorization: 'Bearer autre' }))).toBe(false);
    expect(isCronAuthorized(req())).toBe(false);
  });
});
