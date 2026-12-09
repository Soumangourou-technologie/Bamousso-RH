# Bamousso RH : rapport de tests avant mise en service

**Date** : 9 décembre 2026
**Branche testée** : `release/mise-en-ligne` (commit `8509ea0`)
**Site testé** : https://bamousso.com (production, en lecture seule)
**Périmètre demandé** : connexions, interface « Particulier » (compte personnel), interface « Entreprise »

---

## 1. Synthèse

| Domaine | Résultat |
|---|---|
| Compilation serveur et client (TypeScript) | ✅ OK, aucune erreur |
| Build de production du client | ✅ OK (avertissement : bundle principal de 3 Mo) |
| Tests automatisés existants | ⚠️ 3 tests au total, tous passent. Aucun ne couvre la connexion ni les espaces |
| Pages publiques en ligne | ✅ Toutes répondent (200) |
| Connexion : sécurité | ❌ **1 faille critique** et 3 anomalies |
| Espace Particulier | ⚠️ Fonctionnel d'après le code, 1 anomalie |
| Espace Entreprise | ⚠️ Fonctionnel d'après le code, 1 anomalie |

**Avis** : je ne recommande pas la mise en service avant la correction du point **C1**. Les points E1 à E3 devraient aussi être corrigés avant l'ouverture.

---

## 1 bis. Corrections apportées (9 décembre 2026, non encore déployées)

| Point | Correction | Fichiers |
|---|---|---|
| C1 | CORS limité aux domaines officiels. Les requêtes d'écriture venant d'une autre origine sont refusées (anti-CSRF). L'application mobile et les webhooks, qui n'envoient pas d'en-tête Origin, restent acceptés. | `server/src/app.ts` |
| E1 | Un compte `INACTIVE` ne peut plus se connecter, et sa session est coupée à la requête suivante. Les comptes `INVITED` ne sont pas touchés. | `auth.controller.ts`, `middleware/auth.ts` |
| E2 | Les jetons portent une version (`tokenVersion`). La déconnexion, la réinitialisation du mot de passe et le changement de mot de passe par un admin invalident les jetons existants. Les jetons émis avant la mise à jour restent valables. | idem + `user.controller.ts`, `schema.prisma` |
| E3 | `.env.example` pointe vers `bamousso.com`. **La variable `FRONTEND_URL` reste à vérifier sur Vercel.** | `.env.example` |
| M1 | E-mails mis en minuscules à l'inscription. Connexion et « mot de passe oublié » insensibles à la casse, y compris pour les comptes existants. | `auth.controller.ts` |
| M2 | Données invalides : réponse 400, plus de 500. | `middleware/error.ts`, `auth.controller.ts` |
| M3 | Le mot de passe est vérifié avant tout message sur l'état du compte. Le temps de réponse est identique pour un e-mail inconnu. | `auth.controller.ts` |
| M4 | 8 caractères minimum partout (Particulier, Entreprise, réinitialisation). | `auth.controller.ts`, `ResetPassword.tsx` |
| M5 | Connexion limitée à 10 échecs par tranche de 15 min et par IP. Les réussites ne comptent pas. | `rateLimit.ts`, `auth.routes.ts` |
| F2 | L'écran de connexion n'affiche plus le code HTTP. | `Login.tsx` |
| F3 | Une entreprise supprimée ne fait plus planter `/auth/me`. | `middleware/auth.ts` |

**Effets visibles pour les utilisateurs**
- Se déconnecter ferme la session sur **tous** les appareils de l'utilisateur.
- Le rôle est désormais relu en base à chaque requête : un changement de rôle s'applique tout de suite.

**Tests ajoutés** : `server/src/__tests__/auth.security.test.ts`, 20 tests (CORS, connexion par rôle, salarié désactivé, déconnexion, jetons falsifiés…). 22/22 au vert.

> ⚠️ **Ordre de déploiement obligatoire** : exécuter `server/prisma/sql/add-token-version.sql` sur la base de production **avant** de déployer ce code. Sans la colonne `tokenVersion`, toutes les connexions échouent.

---

## 2. Anomalies constatées

### 🔴 Critique

**C1. CORS : n'importe quel site peut agir avec la session d'un utilisateur connecté** (vérifié en production)
- Le serveur accepte toutes les origines (`server/src/app.ts`, l.80-90 : la branche « fallback permissif » renvoie `true` pour toute origine), avec `credentials: true`, et le cookie de session est en `SameSite=None`.
- Test réalisé : une requête envoyée depuis `https://exemple-malveillant.test` a reçu en réponse `Access-Control-Allow-Origin: https://exemple-malveillant.test` et `Access-Control-Allow-Credentials: true`.
- Conséquence : si un utilisateur connecté visite une page piégée, cette page peut lire ses données (salariés, paies, CV…) et agir en son nom.
- Correction : refuser les origines hors de la liste `allowedOrigins` (`callback(null, false)`).

### 🟠 Élevé

**E1. Un salarié désactivé peut toujours se connecter et utiliser l'application**
- Quand on désactive un salarié, son statut passe à `INACTIVE` (`user.controller.ts` l.356). Mais `login` (`auth.controller.ts`) ne vérifie pas ce statut, et le middleware `authenticate` ne le vérifie pas non plus pour les comptes entreprise.
- Conséquence : un salarié licencié garde l'accès complet.
- Correction : refuser la connexion si `status !== "ACTIVE"`, et vérifier ce statut dans le middleware (comme c'est déjà fait pour les comptes `PERSONAL`).

**E2. La déconnexion n'invalide pas le jeton**
- `logout` efface seulement le cookie. Un jeton copié reste valable 24 h. Avec E1, une session ouverte continue de fonctionner après une désactivation.

**E3. Le lien « mot de passe oublié » risque de pointer vers un domaine mort**
- `.env.example` indique `FRONTEND_URL="https://bamoussorh.com"`, mais **bamoussorh.com ne répond pas** (aucune résolution DNS). Les e-mails de réinitialisation utilisent `FRONTEND_URL`.
- À vérifier : la valeur de `FRONTEND_URL` dans les variables Vercel de production. Elle doit être `https://bamousso.com`.

### 🟡 Moyen

**M1. Adresses e-mail sensibles à la casse**
- `Jean@x.com` et `jean@x.com` sont traités comme deux comptes différents. Un utilisateur qui saisit une majuscule (fréquent sur mobile) reçoit « Identifiants invalides ». Il faut mettre l'e-mail en minuscules à l'inscription et à la connexion.

**M2. Connexion avec un e-mail mal formé : erreur 500** (vérifié en production)
- L'API répond `500 « Une erreur interne est survenue »` au lieu de `400`. Cause : `loginSchema.parse` lève une `ZodError` que le gestionnaire d'erreurs ne reconnaît pas.

**M3. Le message d'erreur de connexion révèle si un compte existe**
- Pour une entreprise inactive, la réponse « Compte en attente d'activation » arrive **avant** la vérification du mot de passe. On peut donc vérifier si un e-mail est inscrit sans connaître le mot de passe.

**M4. Règles de mot de passe incohérentes**
- 8 caractères minimum pour un compte Particulier, 6 pour un compte Entreprise et pour la réinitialisation.

**M5. Limite de tentatives de connexion trop large**
- 100 tentatives par tranche de 15 min et par IP. Le code indique « Augmenté pour les tests » (`rateLimit.ts`). Il faut revenir à une valeur de production, par exemple 10.

### 🔵 Faible

- **F1. Application mobile** : elle appelle `https://www.bamousso.com` (`client/src/utils/api.ts`), qui redirige (308) vers `https://bamousso.com`. Pointer directement sur `bamousso.com` pour éviter des soucis de cookies et de CORS.
- **F2. Affichage de l'erreur de connexion** : l'écran affiche « 400 - Identifiants invalides ». Le code HTTP n'a rien à faire devant l'utilisateur.
- **F3. Middleware** : si l'entreprise d'un compte a été supprimée, l'appel à `/auth/me` plante (`company` vaut null) et renvoie « Invalid token ».
- **F4. En-têtes de sécurité** : le site (front) n'envoie ni `Content-Security-Policy` ni `X-Frame-Options`. Il est donc possible de l'intégrer dans un cadre (risque de clickjacking).
- **F5. Performance** : le bundle JS fait 3 Mo (865 Ko compressés). `/api/careers/jobs` a mis 5,5 s à répondre (démarrage à froid probable).

---

## 3. Contrôles réalisés

### Code et build
- `tsc --noEmit` sur le serveur et le client : OK
- `vite build` : OK
- Tests serveur (jest) : 2/2 · tests client (vitest) : 1/1

### Site en production (sans connexion)
| URL | Résultat |
|---|---|
| `/`, `/login`, `/register`, `/register/personnel`, `/register/entreprise`, `/forgot-password` | 200 |
| `/espace-personnel`, `/espace-entreprise` | 200 (SPA, redirection vers /login côté navigateur) |
| `/api/auth/me` sans session | 401 ✅ |
| `/api/careers/jobs` (offres publiques) | 200 |
| `www.bamousso.com` | Redirection 308 vers `bamousso.com` |
| `bamoussorh.com` | ❌ ne répond pas |

### Revue du code
- **Connexion** : `auth.controller.ts`, `middleware/auth.ts`, `Login.tsx`, `ProtectedRoute.tsx`
- **Particulier** : inscription `/register/personnel`, espace `/espace-personnel`, API `/api/careers/me` (profil, dépôt et suppression du CV en PDF ≤ 2 Mo)
- **Entreprise** : inscription `/register/entreprise` (paiement préalable), espace `/espace-entreprise`, API `/api/careers/company` (offres, candidats)
- Le cloisonnement est correct : un compte Particulier ne peut pas accéder aux routes Entreprise (403 côté serveur, redirection côté client), et inversement. Une entreprise ne voit que ses propres offres et uniquement les CV que les candidats ont rendus visibles.

---

## 4. Ce qui n'a pas pu être testé, à faire manuellement

Je ne me suis **pas connecté** à la production : cela demande des comptes de test et la saisie de mots de passe, que je ne fais pas sur un site en production. Il n'existe pas non plus de base de test locale (pas de `.env`). La recette manuelle ci-dessous reste à faire, de préférence sur un environnement de préproduction :

**Connexion**
- [ ] Connexion valide pour chaque rôle (Super admin, Admin entreprise, RH, Employé, Commercial, Livreur, Particulier) et redirection vers le bon espace
- [ ] Mauvais mot de passe, e-mail inconnu, e-mail en majuscules
- [ ] Mot de passe oublié : réception de l'e-mail, lien valide (domaine !), nouveau mot de passe accepté, ancien lien refusé
- [ ] Déconnexion, puis bouton « retour » du navigateur
- [ ] Entreprise verrouillée ou en attente de paiement : redirection vers `/locked`
- [ ] Connexion depuis l'application mobile (Android et iOS)

**Particulier**
- [ ] Création de compte, puis connexion
- [ ] Enregistrement du profil (métier, ville), dépôt d'un CV PDF, refus d'un fichier non PDF ou de plus de 2 Mo
- [ ] Téléchargement et suppression du CV, case « visible par les recruteurs »
- [ ] Accès refusé à `/espace-entreprise` et `/dashboard`

**Entreprise**
- [ ] Inscription, paiement, activation, première connexion
- [ ] Publication puis retrait d'une offre, visible ensuite sur `/emploi`
- [ ] Recherche de candidats, téléchargement de CV (seulement les profils visibles)
- [ ] Accès refusé à `/espace-personnel`
