import crypto from "crypto";
import prisma from "../utils/prisma.js";
import { courseInput, completion, pilot } from "./courses.js";

/**
 * Certificats de la Bamousso Académie.
 *
 * Un certificat est la réussite au quiz final d'une formation (ligne AcademyProgress « quiz-passed »).
 * Son numéro est dérivé de données qui ne changent jamais (compte, formation, date de réussite) :
 * pas de table supplémentaire, et le numéro reste le même à chaque téléchargement.
 */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O ni 1/I, pour éviter les erreurs de saisie

export function certificateCode(userId: string, courseId: string, issuedAt: Date) {
  const digest = crypto.createHash("sha256").update(`${userId}:${courseId}:${issuedAt.toISOString()}`).digest();
  const chars = Array.from(digest.subarray(0, 12), byte => ALPHABET[byte % ALPHABET.length]).join("");
  return `BAM-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/** Met un numéro saisi à la main au format officiel (majuscules, tirets), ou renvoie null. */
export function normalizeCertificateCode(input: string) {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^BAM/, "");
  if (raw.length !== 12 || [...raw].some(char => !ALPHABET.includes(char))) return null;
  return `BAM-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

/** Titre d'une formation, même si elle a été dépubliée depuis la réussite. */
export async function courseTitle(courseId: string) {
  if (courseId === pilot.id) return pilot.title;
  const item = await prisma.academyCourse.findUnique({ where: { id: courseId } });
  const parsed = item ? courseInput.safeParse(item.content) : null;
  return parsed?.success ? parsed.data.title : "Formation Bamousso Académie";
}

export async function certificatesOf(userId: string) {
  const rows = await prisma.academyProgress.findMany({
    where: { userId, activity: completion },
    orderBy: { createdAt: "desc" },
  });
  return Promise.all(rows.map(async row => ({
    courseId: row.courseId,
    courseTitle: await courseTitle(row.courseId),
    issuedAt: row.createdAt,
    code: certificateCode(row.userId, row.courseId, row.createdAt),
  })));
}

export async function verifyCertificate(code: string) {
  const rows = await prisma.academyProgress.findMany({
    where: { activity: completion },
    select: { userId: true, courseId: true, createdAt: true, user: { select: { firstName: true, lastName: true } } },
  });
  const match = rows.find(row => certificateCode(row.userId, row.courseId, row.createdAt) === code);
  if (!match) return null;
  return {
    holder: `${match.user.firstName} ${match.user.lastName}`,
    courseTitle: await courseTitle(match.courseId),
    issuedAt: match.createdAt,
    code,
  };
}
