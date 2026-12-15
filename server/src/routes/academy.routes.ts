import { Router } from "express";
import PDFDocument from "pdfkit";
import { z } from "zod";
import { catalogue, completion, enrollment, pilot, publishedCourse } from "../academy/courses.js";
import { certificateCode, certificatesOf, normalizeCertificateCode, verifyCertificate } from "../academy/certificates.js";
import { authenticateAccount, type AuthRequest } from "../middleware/auth.js";
import { frontendUrl } from "../utils/frontendUrl.js";
import prisma from "../utils/prisma.js";

const router = Router();
type Course = NonNullable<Awaited<ReturnType<typeof publishedCourse>>>;

router.get("/catalogue", async (_req, res) => res.json(await catalogue()));

// Vérification publique : un recruteur saisit le numéro imprimé sur le certificat.
router.get("/certificates/verify/:code", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const code = normalizeCertificateCode(String(req.params.code));
  const certificate = code ? await verifyCertificate(code) : null;
  if (!certificate) return res.status(404).json({ valid: false, message: "Aucun certificat ne correspond à ce numéro." });
  res.json({ valid: true, ...certificate });
});

router.get("/certificates", authenticateAccount, async (req: AuthRequest, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await certificatesOf(req.user!.id));
});

router.use(async (req, res, next) => {
  const id = z.string().min(1).max(100).safeParse(req.query.courseId ?? pilot.id);
  const course = id.success ? await publishedCourse(id.data) : null;
  if (!course) return res.status(404).json({ message: "Formation indisponible." });
  res.locals.course = course;
  next();
});

router.get("/", (_req, res) => {
  const { lessons, questions: _questions, ...summary } = res.locals.course as Course;
  res.json({ ...summary, lessons: lessons.map(({ id, title }) => ({ id, title })) });
});

router.use(authenticateAccount, (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

function learnerProgress(userId: string, courseId: string) {
  return prisma.academyProgress.findMany({ where: { userId, courseId } });
}

async function record(userId: string, courseId: string, activity: string) {
  await prisma.academyProgress.createMany({
    data: { userId, courseId, activity },
    skipDuplicates: true,
  });
}

router.get("/progress", async (req: AuthRequest, res) => {
  const course = res.locals.course as Course;
  const progress = await learnerProgress(req.user!.id, course.id);
  const enrolled = progress.some(({ activity }) => activity === enrollment);
  const passedAt = progress.find(({ activity }) => activity === completion)?.createdAt ?? null;
  res.json({
    enrolled,
    passedAt,
    completedLessons: course.lessons.filter(lesson => progress.some(row => row.activity === lesson.id)).map(lesson => lesson.id),
    lessons: enrolled ? course.lessons : [],
    questions: enrolled ? course.questions.map(({ prompt, options }) => ({ prompt, options })) : [],
  });
});

router.post("/enroll", async (req: AuthRequest, res) => {
  const course = res.locals.course as Course;
  await record(req.user!.id, course.id, enrollment);
  res.sendStatus(204);
});

router.put("/lessons/:lessonId", async (req: AuthRequest, res) => {
  const course = res.locals.course as Course;
  const userId = req.user!.id;
  if (!course.lessons.some(lesson => lesson.id === req.params.lessonId)) return res.sendStatus(404);
  const progress = await learnerProgress(userId, course.id);
  if (!progress.some(row => row.activity === enrollment)) {
    return res.status(409).json({ message: "Inscrivez-vous à la formation." });
  }
  await record(userId, course.id, String(req.params.lessonId));
  res.sendStatus(204);
});

router.post("/quiz", async (req: AuthRequest, res) => {
  const course = res.locals.course as Course;
  const quiz = course.questions;
  const input = z.object({ answers: z.array(z.number().int().min(0)).length(quiz.length) }).safeParse(req.body);
  if (!input.success || input.data.answers.some((answer, i) => answer >= quiz[i].options.length)) {
    return res.status(400).json({ message: "Répondez à toutes les questions." });
  }
  const userId = req.user!.id;
  const progress = await learnerProgress(userId, course.id);
  if (!course.lessons.every(lesson => progress.some(row => row.activity === lesson.id))) {
    return res.status(409).json({ message: "Terminez toutes les leçons avant de passer le quiz." });
  }
  const score = quiz.filter(({ answer }, i) => input.data.answers[i] === answer).length;
  const passed = score === quiz.length;
  if (passed) await record(userId, course.id, completion);
  res.json({ score, total: quiz.length, passed });
});

router.get("/certificate", async (req: AuthRequest, res) => {
  const course = res.locals.course as Course;
  const result = await prisma.academyProgress.findUnique({
    where: { userId_courseId_activity: { userId: req.user!.id, courseId: course.id, activity: completion } },
    include: { user: { select: { firstName: true, lastName: true } } },
  });
  if (!result) return res.status(404).json({ message: "Attestation disponible après réussite du quiz." });

  const code = certificateCode(req.user!.id, course.id, result.createdAt);
  const verifyUrl = `${frontendUrl()}/certificat/${code}`;
  const holder = `${result.user.firstName} ${result.user.lastName}`;
  const date = new Intl.DateTimeFormat("fr-CI", { dateStyle: "long", timeZone: "Africa/Abidjan" }).format(result.createdAt);

  const pdf = new PDFDocument({ size: "A4", layout: "landscape", margin: 0, info: { Title: `Certificat — ${course.title}`, Author: "Bamousso Académie" } });
  res.attachment(`certificat-bamousso-${code}.pdf`).type("application/pdf");
  pdf.pipe(res);
  const { width, height } = pdf.page;
  const brand = "#134e4a";
  const gold = "#b45309";
  const centered = (text: string, y: number, font: string, size: number, color: string) =>
    pdf.font(font).fontSize(size).fillColor(color).text(text, 120, y, { width: width - 240, align: "center", lineGap: 4 });

  // Cadre : bordure principale et filet doré
  pdf.lineWidth(6).strokeColor(brand).rect(24, 24, width - 48, height - 48).stroke();
  pdf.lineWidth(1.5).strokeColor(gold).rect(38, 38, width - 76, height - 76).stroke();

  centered("BAMOUSSO ACADÉMIE", 80, "Helvetica-Bold", 16, brand);
  centered("La mère des RH", 102, "Helvetica-Oblique", 11, gold);
  centered("Certificat de fin de formation", 150, "Helvetica-Bold", 34, "#111827");
  centered("Ce certificat est délivré à", 215, "Helvetica", 15, "#374151");
  centered(holder, 245, "Helvetica-Bold", 30, brand);
  pdf.lineWidth(1).strokeColor(gold).moveTo(width / 2 - 160, 288).lineTo(width / 2 + 160, 288).stroke();
  // Un titre long peut tenir sur plusieurs lignes : la date se place sous le paragraphe, où qu'il finisse.
  centered(`pour avoir suivi la formation « ${course.title} » et réussi le quiz final.`, 305, "Helvetica", 15, "#374151");
  centered(`Délivré le ${date}`, Math.max(pdf.y + 28, 375), "Helvetica-Bold", 13, "#111827");

  centered(`N° ${code}`, height - 130, "Helvetica-Bold", 12, brand);
  centered(`Authenticité vérifiable sur ${verifyUrl}`, height - 110, "Helvetica", 10, "#4b5563");
  pdf.end();
});

export default router;
