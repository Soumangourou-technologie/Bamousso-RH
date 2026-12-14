import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

/**
 * Middleware global de gestion des erreurs.
 * Capture toutes les erreurs non traitées et renvoie une réponse JSON standardisée.
 */
export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  // Données invalides (validation Zod) : erreur du client, pas du serveur
  if (err instanceof ZodError) {
    return res.status(400).json({
      message: err.issues[0]?.message || 'Données invalides.',
      code: 'VALIDATION_ERROR'
    });
  }

  const statusCode = err.status || err.statusCode || 500;
  
  // Log de l'erreur pour le serveur
  console.error('[Error] %s %s:', req.method, req.path, err);

  const response = {
    message: 'Une erreur interne est survenue.',
    code: 'INTERNAL_ERROR'
  };

  res.status(statusCode).json(response);
};
