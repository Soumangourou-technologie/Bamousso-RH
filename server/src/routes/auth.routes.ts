/**
 * Définition des routes pour l'authentification.
 * Ces routes permettent aux utilisateurs de se connecter et de s'enregistrer.
 */
import { Router } from "express";
import {
  login,
  register,
  registerCompany,
  forgotPassword,
  resetPassword,
  getCurrentUser,
  logout,
  changeOwnPassword,
} from "../controllers/auth.controller.js";
import { authenticateAccount } from "../middleware/auth.js";

import { loginLimiter, strictLimiter } from "../middleware/rateLimit.js";

const router = Router();

// Route pour l'utilisateur actuel (rafraîchissement)
router.get("/me", authenticateAccount, getCurrentUser);

// Route pour l'inscription d'un nouvel utilisateur
router.post("/register", strictLimiter, register);

// Création entreprise + 1er admin (self-serve)
router.post("/register-company", strictLimiter, registerCompany);

// Route pour la connexion
router.post("/login", loginLimiter, login);

// Route pour la déconnexion
router.post("/logout", authenticateAccount, logout);

// Changer son propre mot de passe (ancien mot de passe exigé)
router.post("/change-password", strictLimiter, authenticateAccount, changeOwnPassword);

// Mot de passe oublié
router.post("/forgot-password", strictLimiter, forgotPassword);

// Reset mot de passe
router.post("/reset-password", strictLimiter, resetPassword);

export default router;
