import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import prisma from "../utils/prisma.js";

export interface AuthRequest extends Request {
  user?: {
    id: string;
    role: string;
    companyId?: string;
  };
}

const authenticateWith = (allowPersonal: boolean, billingOnly = false) => async (req: AuthRequest, res: Response, next: NextFunction) => {
  const token = req.cookies?.token || req.header("Authorization")?.replace("Bearer ", "");

  if (!token) {
    return res.status(401).json({ message: "Access denied. No token provided." });
  }

  try {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(500).json({ message: "Internal server error: Security configuration missing." });
    }

    let decoded: any;
    try {
      decoded = jwt.verify(token, jwtSecret);
    } catch {
      return res.status(401).json({ message: "Session invalide ou expirée." });
    }
    // Un jeton signé avec le même secret mais qui n'est pas un jeton de session (ex. inscription en attente)
    if (typeof decoded?.id !== "string" || decoded.purpose) {
      return res.status(401).json({ message: "Session invalide ou expirée." });
    }

    // Le jeton ne suffit pas : on relit le compte pour prendre en compte une suspension,
    // une déconnexion ou un changement de mot de passe survenus depuis son émission.
    const account = await prisma.user.findUnique({
      where: { id: decoded?.id },
      select: {
        role: true, companyId: true, status: true, tokenVersion: true,
        company: { select: { isActive: true, isLocked: true, trialEndsAt: true, subscriptionStatus: true, subscriptionEndsAt: true } },
      },
    });
    if (!account || account.status === "INACTIVE" || (decoded.tv ?? 0) !== account.tokenVersion) {
      return res.status(401).json({ message: "Session invalide ou expirée." });
    }
    req.user = { ...decoded, role: account.role, companyId: account.companyId ?? undefined };

    if (account.role === "PERSONAL") {
      if (!allowPersonal || account.companyId) return res.status(403).json({ message: "Cet espace est réservé aux comptes entreprise." });
      if (account.status !== "ACTIVE") return res.status(401).json({ message: "Session invalide ou expirée." });
      return next();
    }

    // Verrouillage entreprise (blocage total) : bypass SUPER_ADMIN
    if (account.role !== "SUPER_ADMIN") {
      if (!account.companyId) {
        return res.status(403).json({ message: "Entreprise non associée à ce compte." });
      }

      const company = account.company;

      // Blocage strict : Si l'entreprise est inactive, on refuse tout accès
      // Le statut et la déconnexion restent accessibles, sans ouvrir les données métier.
      if (!company) {
        return res.status(403).json({ message: "Entreprise non associée à ce compte." });
      }
      const sessionPath = req.originalUrl.split('?')[0].replace(/\/$/, '');
      const isSessionEndpoint = sessionPath === '/api/auth/me' || sessionPath === '/api/auth/logout';
      // Only explicitly mounted billing routes accept a restricted company session.
      const billingAdmin = billingOnly && account.role === "COMPANY_ADMIN";
      if (billingAdmin && ((company.isActive && !company.isLocked) ||
          (company.subscriptionStatus === "SUSPENDED" && company.isLocked))) return next();
      if (!company.isActive) {
        if (!isSessionEndpoint) {
          return res.status(403).json({ message: "Compte en attente d'activation. Veuillez finaliser votre paiement." });
        }
      }

      // Vérification essai expiré
      const isTrialExpired = company.trialEndsAt && new Date() > company.trialEndsAt;
      if (isTrialExpired && req.user.role !== "COMPANY_ADMIN" && !isSessionEndpoint) {
        return res.status(403).json({ 
          code: "TRIAL_EXPIRED",
          message: "La période d'essai de 7 jours est terminée. Veuillez contacter votre administrateur." 
        });
      }

      if (company.isLocked && !isSessionEndpoint) {
        return res.status(423).json({
          code: "COMPANY_LOCKED",
          message: "Accès suspendu : l'entreprise est verrouillée (abonnement / non-paiement).",
        });
      }
      if (!isSessionEndpoint && (["DISCOVERY", "PENDING", "SUSPENDED"].includes(company.subscriptionStatus)
          || (company.subscriptionEndsAt && company.subscriptionEndsAt <= new Date()))) {
        return res.status(402).json({ code: "SUBSCRIPTION_REQUIRED", message: "Activez votre abonnement pour utiliser cette fonctionnalité." });
      }
    }

    next();
  } catch (error) {
    // Les jetons invalides sont traités plus haut : ici, c'est une erreur serveur (base indisponible…).
    console.error("[auth] Vérification de session impossible :", error);
    res.status(503).json({ message: "Service momentanément indisponible. Réessayez." });
  }
};

export const authenticate = authenticateWith(false);
export const authenticateBilling = authenticateWith(false, true);
export const authenticateAccount = authenticateWith(true);

export const authorize = (roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Access denied." });
    }
    next();
  };
};

export const requirePermission = (permission: string) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    // SUPER_ADMIN and COMPANY_ADMIN bypass all permissions
    if (req.user.role === "SUPER_ADMIN" || req.user.role === "COMPANY_ADMIN") {
      return next();
    }

    try {
      const dbUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        include: { customRole: true }
      });

      if (!dbUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // If user has a custom role, check permissions
      if (dbUser.customRole && dbUser.customRole.permissions.includes(permission)) {
        return next();
      }

      // Fallback for basic roles if they don't have a custom role (legacy support)
      if (req.user.role === "COMMERCIAL" || req.user.role === "VENDEUR") {
        if (permission === "use_pos" || permission === "view_sales") {
          return next();
        }
      }

      return res.status(403).json({ message: "Access denied. Missing permission: " + permission });
    } catch (error) {
      return res.status(500).json({ message: "Error checking permissions" });
    }
  };
};
