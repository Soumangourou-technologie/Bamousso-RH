-- À exécuter sur la base de production AVANT de déployer la version qui contient `tokenVersion`
-- (sinon Prisma ne trouve pas la colonne et toutes les requêtes sur "User" échouent).
-- Sans risque : ajout d'une colonne avec valeur par défaut, idempotent.
ALTER TABLE "public"."User" ADD COLUMN IF NOT EXISTS "tokenVersion" INTEGER NOT NULL DEFAULT 0;
