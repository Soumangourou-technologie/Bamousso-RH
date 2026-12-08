# Bamousso — audit des interfaces et des accès

Date : 8 décembre 2026. Base examinée : main, commit 3778525.
Référence visuelle consultée : https://www.soumangouroutechnologie.com/.
Audit précédent relu : Bamousso_Audit_Integral.pdf, 7 décembre 2026.

## Constats vérifiés avant correction

| Constat | Preuve | Correction |
| --- | --- | --- |
| Les titres « Particulier » et « Entreprise » ne sont pas des liens. Les boutons ouvrent seulement une inscription. | Navigation sur bamousso.com et lecture de Landing.tsx. Les deux formulaires sont accessibles publiquement. | Deux pages publiques /particulier et /entreprise présentent les services et distinguent découverte, création de compte et connexion. Les titres deviennent cliquables. |
| Accueil ivoire/vert, inscription entreprise gris/bleu sombre, espaces carrière blanc/teal et modules historiques brun/orange. | Captures de production et styles des composants. | En-tête, logo « La mère des RH », palette partagée, thèmes clair/sombre conservés entre les parcours. |
| Le choix du thème est forcé au sombre à la première migration. | ThemeContext.tsx, clé theme_v2_fix. | Respect du choix existant, clair par défaut, valeurs inconnues écartées. |
| La destination protégée est perdue lorsqu’un visiteur doit se connecter. | ProtectedRoute.tsx et Login.tsx. | Destination mémorisée, reprise uniquement pour un chemin local prévu, contrôles de rôle maintenus. |
| /dashboard ne contient pas de destination personnelle explicite. | DashboardRedirect.tsx. | Destination par rôle centralisée, y compris PERSONAL. |
| L’intercepteur 401 traite l’Académie et l’Annuaire publics comme des pages privées. | Liste publicPaths dans api.ts. | Les pages publiques restent consultables sans session. La destination est conservée pour les pages privées. |
| /auth/me peut être refusé à une entreprise verrouillée et empêcher la lecture de son statut. /auth/logout peut également être refusé. | Middleware authenticateWith. | Seuls les endpoints de statut et déconnexion sont exemptés des restrictions de l’entreprise ; les données métier restent protégées. |
| Une entreprise absente peut provoquer une exception lors de la lecture de trialEndsAt. | Middleware authenticateWith. | Réponse 403 explicite et arrêt avant lecture de l’objet absent. |
| La vérification initiale de session ne comporte pas de délai et peut restaurer un rôle obsolète depuis le cache. | AuthContext.tsx. | Délai de 15 secondes pour /auth/me ; aucune restauration d’identité à partir du cache en cas d’erreur réseau. |

## Vérification des API publiques existantes

Le 8 décembre, les lectures de /api/settings/public, /api/careers/jobs,
/api/academy/catalogue et /api/directory sur https://bamousso.com ont répondu HTTP 200.
/api/auth/me sans session répond 401, ce qui est attendu.
Ces lectures ne prouvent pas le fonctionnement des écritures ou des paiements.

## Périmètre de validation

Les tests ajoutés couvrent les redirections invité/entreprise/particulier,
le retour après connexion, les destinations externes refusées, les pages publiques,
la persistance du thème et les contrôles serveur de verrouillage et de rôle.
Compilation TypeScript, lint, tests client/serveur et builds sont exécutés avant publication de la branche.
Les tests d’accès utilisent des comptes simulés et les tests serveur une base simulée.

Le paiement demeure une condition de création du nouveau compte entreprise dans le code existant.
Il ne s’agit pas d’une erreur de navigation : aucune gratuité ni activation sans paiement n’a été ajoutée.
Aucune migration ou modification de données de production n’est nécessaire.

## Limites

Pas d’inscription réelle, paiement réel, téléchargement de CV privé ou consultation de dossiers RH de production.
Les modifications ne constituent pas un audit exhaustif de sécurité, de paie ou de paiement.
La vérification visuelle de l’aperçu et les éventuelles limites de déploiement sont rapportées séparément dans la livraison.
