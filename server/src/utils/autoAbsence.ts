import prisma from './prisma.js';
import { logger } from './logger.js';

/**
 * Absences automatiques.
 *
 * Un salarié qui n'a pas pointé avant la fin de son horaire, un jour ouvré,
 * sans congé approuvé ce jour-là, est marqué ABSENT pour la journée.
 *
 * Garde-fous :
 * - seules les entreprises qui utilisent le pointage (au moins un pointage
 *   réel sur les 14 derniers jours) sont concernées, pour ne pas remplir
 *   d'absences les entreprises qui n'ont pas activé ce module ;
 * - les dirigeants (COMPANY_ADMIN, SUPER_ADMIN) ne sont pas suivis ;
 * - les horaires de nuit et flexibles sont ignorés (pas d'heure de fin fiable) ;
 * - un salarié créé le jour même n'est pas marqué ;
 * - samedi et dimanche ne sont pas comptés.
 *
 * Les heures sont en UTC, qui est l'heure légale de la Côte d'Ivoire.
 * L'opération est idempotente : un salarié déjà pointé ou déjà marqué absent
 * ce jour-là n'est pas touché.
 */

const EXEMPT_ROLES = ['SUPER_ADMIN', 'COMPANY_ADMIN'];
const SKIPPED_SCHEDULES = ['NIGHT', 'FLEXIBLE'];
export const DEFAULT_END_TIME = '17:00';
const DAY_MS = 24 * 60 * 60 * 1000;

export function shiftEnd(day: Date, hhmm?: string | null): Date | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || DEFAULT_END_TIME).trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  const end = new Date(day);
  end.setUTCHours(hours, minutes, 0, 0);
  return end;
}

async function companiesUsingAttendance(since: Date): Promise<string[]> {
  const rows = await prisma.user.findMany({
    where: {
      companyId: { not: null },
      attendances: { some: { checkIn: { not: null }, date: { gte: since } } },
    },
    select: { companyId: true },
    distinct: ['companyId'],
  });
  return rows.map((r) => r.companyId).filter((id): id is string => Boolean(id));
}

export async function markMissingAbsences(options: { companyId?: string; now?: Date } = {}): Promise<number> {
  const now = options.now ?? new Date();
  const weekday = now.getUTCDay();
  if (weekday === 0 || weekday === 6) return 0;

  const dayStart = new Date(now);
  dayStart.setUTCHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart.getTime() + DAY_MS);
  const activeSince = new Date(dayStart.getTime() - 14 * DAY_MS);

  const active = await companiesUsingAttendance(activeSince);
  const companyIds = options.companyId
    ? active.filter((id) => id === options.companyId)
    : active;

  let created = 0;
  for (const companyId of companyIds) {
    const candidates = await prisma.user.findMany({
      where: {
        companyId,
        status: 'ACTIVE',
        role: { notIn: EXEMPT_ROLES },
        createdAt: { lt: dayStart },
        attendances: { none: { date: { gte: dayStart, lt: dayEnd } } },
        leaveRequests: {
          none: { status: 'APPROVED', startDate: { lt: dayEnd }, endDate: { gte: dayStart } },
        },
      },
      select: { id: true, workSchedule: { select: { endTime: true, type: true } } },
    });

    const absentIds = candidates
      .filter((u) => !SKIPPED_SCHEDULES.includes(u.workSchedule?.type ?? ''))
      .filter((u) => {
        const end = shiftEnd(dayStart, u.workSchedule?.endTime);
        return end !== null && end.getTime() <= now.getTime();
      })
      .map((u) => u.id);

    if (absentIds.length === 0) continue;

    const result = await prisma.attendance.createMany({
      data: absentIds.map((employeeId) => ({ employeeId, date: dayStart, status: 'ABSENT' })),
    });
    created += result.count;
  }

  if (created > 0) logger.info(`Absences automatiques : ${created} salarié(s) marqué(s) absent(s).`);
  return created;
}
