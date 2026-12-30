/**
 * Point d'entrée principal de l'application Express.
 * Configure les middlewares, les routes et la politique de sécurité.
 */
import express from "express";
import path from "node:path";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import { apiLimiter, authLimiter } from "./middleware/rateLimit.js";
import errorHandler from "./middleware/errorHandler.js";



// Importation des routes
import authRoutes from "./routes/auth.routes.js";
import companyRoutes from "./routes/company.routes.js";
import userRoutes from "./routes/user.routes.js";
import leaveRoutes from "./routes/leave.routes.js";
import attendanceRoutes from "./routes/attendance.routes.js";
import documentRoutes from "./routes/document.routes.js";
import announcementRoutes from "./routes/announcement.routes.js";
import departmentRoutes from "./routes/department.routes.js";
import notificationRoutes from "./routes/notification.routes.js";

import refundRoutes from "./routes/refund.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import superAdminRoutes from "./routes/superadmin.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import cronRoutes from "./routes/cron.routes.js";
import salariesRoutes from "./routes/salaries.routes.js";
import suggestionsRoutes from "./routes/suggestions.routes.js";
import explanationRoutes from "./routes/explanation.routes.js";
import taskRoutes from "./routes/task.routes.js";
import messageRoutes from "./routes/message.routes.js";
import rolesRoutes from "./routes/roles.routes.js";
import conflictsRoutes from "./routes/conflicts.routes.js";
import clientRegistrationRoutes from "./routes/clientRegistration.routes.js";
import supportRoutes from "./routes/support.routes.js";
import missionsRoutes from "./routes/missions.routes.js";
import settingsRoutes from "./routes/settings.routes.js";
import workScheduleRoutes from "./routes/workSchedule.routes.js";
import payrollItemRoutes from "./routes/payrollItem.routes.js";
import accountingRoutes from "./routes/accounting.routes.js";
import fneRoutes from "./routes/fne.routes.js";
import metaPixelRoutes from "./routes/metaPixel.routes.js";
import directOrderRoutes from "./routes/directOrders.routes.js";
import supplierQuoteRoutes from "./routes/supplierQuotes.routes.js";
import directoryRoutes from "./routes/directory.routes.js";
import careersRoutes from "./routes/careers.routes.js";
import academyRoutes from "./routes/academy.routes.js";
import academyManagementRoutes from "./routes/academyManagement.routes.js";
import salesRoutes from "./routes/sales.routes.js";

// Chargement des variables d'environnement
dotenv.config();

const app = express();

// Nécessaire pour le rate limiting sur Vercel (détection correcte de l'IP derrière le proxy)
app.set('trust proxy', 1);

// --- Configuration des Middlewares ---

// Configuration de CORS : Autorise les requêtes provenant du frontend
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'https://bamoussorh.com',
  'https://www.bamoussorh.com',
  'https://bamousso.com',
  'https://www.bamousso.com',
  'https://bamousso-client.vercel.app',
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000'
].filter(Boolean) as string[];

export const isAllowedOrigin = (origin: string | undefined, isProduction = process.env.NODE_ENV === 'production') =>
  // Sans en-tête Origin : appli mobile native (CapacitorHttp), curl, serveur à serveur.
  !origin || allowedOrigins.includes(origin) || !isProduction;

app.use(cors({
  // Toute autre origine est refusée : comme le cookie de session est en SameSite=None,
  // l'accepter permettrait à un site tiers d'agir avec la session de l'utilisateur.
  origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
  credentials: true
}));

// Anti-CSRF : CORS n'empêche pas l'exécution des requêtes « simples » (ex. formulaire multipart).
// On refuse donc toute requête d'écriture venant d'une origine étrangère.
app.use((req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || isAllowedOrigin(req.headers.origin)) return next();
  res.status(403).json({ message: "Origine non autorisée.", code: "FORBIDDEN_ORIGIN" });
});

app.use(cookieParser());

// Sécurisation des headers HTTP avec Helmet
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));

// Journalisation des requêtes HTTP en mode développement
app.use(morgan("dev"));

// Analyse du corps des requêtes en format JSON
// On conserve le corps brut (rawBody) pour la vérification des signatures de Webhooks (GeniusPay)
app.use(express.json({
  verify: (req: any, res, buf) => {
    req.rawBody = buf;
  }
}));

// --- Gestion des fichiers statiques ---
// Note : Pour Vercel, les fichiers locaux ne persistent pas. 
// La migration vers Supabase Storage est privilégiée pour la production.
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// --- Définition des Routes API ---
app.use("/api/auth", authLimiter, authRoutes);           // Authentification (Login, Register) avec protection accrue
app.use("/api/companies", apiLimiter, companyRoutes);     // Gestion des entreprises
app.use("/api/employees", apiLimiter, userRoutes);         // Annuaire employés (CRUD)
app.use("/api/departments", apiLimiter, departmentRoutes);       // Départements
app.use("/api/notifications", apiLimiter, notificationRoutes); // Notifications et annonces

app.use("/api/leaves", apiLimiter, leaveRoutes);            // Gestion des congés
app.use("/api/attendances", apiLimiter, attendanceRoutes);  // Pointage
app.use("/api/documents", apiLimiter, documentRoutes);      // Fiches de paie / Contrats
app.use("/api/announcements", apiLimiter, announcementRoutes); // Communications internes
app.use("/api/refunds", apiLimiter, refundRoutes);
app.use("/api/payment", authLimiter, paymentRoutes);           // Paiements et Webhooks (limité car sensible)
app.use("/api/admin", apiLimiter, superAdminRoutes);               // SUPER_ADMIN & changement de mot de passe
app.use("/api/analytics", apiLimiter, analyticsRoutes);            // Analytics RH (Bamousso+)
app.use("/api/cron", apiLimiter, cronRoutes);                      // Tâches planifiées (Subscription check)
app.use("/api/salaries", apiLimiter, salariesRoutes);
app.use("/api/suggestions", apiLimiter, suggestionsRoutes);
app.use("/api/explanations", apiLimiter, explanationRoutes);
app.use("/api/tasks", apiLimiter, taskRoutes);
app.use("/api/messages", apiLimiter, messageRoutes);
app.use("/api/roles", apiLimiter, rolesRoutes);
app.use("/api/conflicts", apiLimiter, conflictsRoutes);
app.use("/api/client-registrations", apiLimiter, clientRegistrationRoutes);
app.use("/api/support", apiLimiter, supportRoutes);
app.use("/api/missions", apiLimiter, missionsRoutes);
app.use("/api/settings", apiLimiter, settingsRoutes);
app.use("/api/work-schedules", apiLimiter, workScheduleRoutes);
app.use("/api/payroll-items", apiLimiter, payrollItemRoutes);
app.use("/api/accounting/fne", apiLimiter, fneRoutes);
app.use("/api/accounting", apiLimiter, accountingRoutes);
app.use("/api/meta-pixel", apiLimiter, metaPixelRoutes);
app.use("/api/direct-orders", apiLimiter, directOrderRoutes);
app.use("/api/supplier-quotes", apiLimiter, supplierQuoteRoutes);
app.use("/api/directory", apiLimiter, directoryRoutes);
app.use("/api/careers", apiLimiter, careersRoutes);
app.use("/api/academy-management", apiLimiter, academyManagementRoutes);
app.use("/api/academy", apiLimiter, academyRoutes);
app.use("/api/sales", apiLimiter, salesRoutes);


// Route de test pour vérifier que l'API est en ligne
app.get("/", (req, res) => {
  res.json({ message: "API Bamousso is running" });
});

// Middleware global de gestion des erreurs (doit être après les routes)
app.use(errorHandler);

export default app;
