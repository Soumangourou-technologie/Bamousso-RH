# Raccordement FNE de Bamousso

Dans **Comptabilité → FNE**, les administrateurs d’entreprise et les comptables peuvent préparer une facture pour une vente encaissée. Le module prend en charge les ventes en FCFA aux particuliers (B2C) et aux entreprises ou professionnels avec NCC (B2B). Les lignes sont reprises depuis la vente. À 0 % de TVA, le comptable choisit explicitement le régime d’exonération applicable.

## Mise en service

1. Appliquer `server/prisma/sql/add-fne-certifications.sql` dans la base Bamousso avant de déployer l’application. Le changement crée une table et conserve les factures de vente existantes. Le serveur accède à la table, dont les accès directs via Supabase sont désactivés par le RLS. Une vente ayant fait l’objet d’une transmission reste liée à son historique fiscal.
2. Suivre la [procédure de raccordement DGI](https://www.fne.dgi.gouv.ci/documents/FNE-procedureapi.pdf). Utiliser des données synthétiques et des identifiants de test pour préparer les spécimens. La DGI valide le raccordement et transmet l’adresse de production.
3. Dans les variables serveur de production, renseigner `FNE_API_BASE_URL` avec la base HTTPS fournie par la DGI (préfixe API inclus, sans `/external/invoices/sign`). Configurer `FNE_COMPANY_CONFIG` avec un objet JSON dont chaque clé est l’identifiant interne d’une entreprise autorisée. Pour chacune, renseigner `apiKey`, `ncc` (de l’entreprise), `establishment` et `pointOfSale` (libellés enregistrés auprès de la DGI). Exemple fictif de structure :

   ```json
   {
     "identifiant-interne-entreprise": {
       "apiKey": "valeur-a-renseigner-dans-les-secrets-serveur",
       "ncc": "0000000A",
       "establishment": "Nom de l’établissement",
       "pointOfSale": "Nom du point de vente"
     }
   }
   ```
4. Activer `FNE_ENABLED=true` après validation de la DGI et redéployer. Les autres entreprises conservent l’accès à la préparation sans émission. La clé se conserve dans les variables serveur.

## Suivi

- Le parcours demande une confirmation avant chaque transmission. Il conserve le numéro et le lien de vérification retournés par la DGI. Pour récupérer le document fiscal, utiliser le portail DGI. Le PDF de vente Bamousso reste un document interne.
- Un refus explicite de la DGI permet de corriger et de soumettre à nouveau. Une réponse incomplète, un délai expiré ou un envoi interrompu exigent un rapprochement dans le portail DGI. Comparer l’heure, le client et les lignes transmis avant toute intervention. Une demande déjà enregistrée reste bloquée tant que son résultat est incertain.
- Ce parcours couvre les factures de vente B2B/B2C encaissées à partir du module de ventes. Les avoirs, reçus, bordereaux d’achat et autres types de factures se traitent dans le portail DGI.
