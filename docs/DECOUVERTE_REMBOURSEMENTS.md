# Inscription gratuite et premier abonnement Entreprise

## Mise en service

1. Sur une base de test à jour, appliquer la migration `server/prisma/migrations/20261230230000_refund_requests/migration.sql` avant la nouvelle API. Elle ajoute quatre colonnes facultatives à Payment et la table RefundRequest. Les paiements antérieurs restent intacts. Le serveur doit utiliser un rôle autorisé à accéder à cette table protégée par RLS. Aucun accès direct du navigateur à la table n’est nécessaire.
2. Régénérer Prisma et déployer le serveur et le client ensemble. L’ancien formulaire qui réclame un jeton avant paiement est remplacé. Les transactions déjà commencées conservent leur circuit de confirmation. Vérifier le domaine des cookies, l’URL publique de retour, les identifiants de test GeniusPay, le webhook et l’envoi des courriels.
3. Tester le retour d’un paiement et d’un remboursement dans l’environnement de test du prestataire. Contrôler la référence, la devise XOF, le montant total et le statut refunded. Confirmer les frais et les délais de chaque moyen de paiement avant d’annoncer la garantie. Vérifier les conditions commerciales, les coordonnées de l’entreprise et les mentions de la page de paiement.
4. Appliquer la même migration une fois sur la base cible, puis publier les deux composants. En cas de retour arrière, conserver la migration additive et les demandes reçues. Maintenir le blocage serveur de DISCOVERY même en cas de retour au client antérieur.

## Recette

- Créer une entreprise de huit personnes sur /register/entreprise. La formule conseillée est LOUBA. Se déconnecter et se reconnecter. Le compte doit retrouver ses exemples fictifs sans accès aux employés. Le compte personnel conserve les fonctionnalités gratuites existantes.
- Cliquer sur Ajouter un employé. Vérifier le prix, changer éventuellement de formule, puis annuler. Aucune capacité supplémentaire ne doit être ouverte. Répéter et confirmer la transaction. Vérifier le premier accès opérationnel.
- Dans /remboursement, vérifier le montant et la référence issus du paiement. Déposer un motif et un commentaire facultatif. Vérifier qu’une seule demande est possible pour ce paiement et que le refus indique sa raison.
- Dans /dashboard/super-admin/remboursements, examiner la demande. L’acceptation ne vire aucun fonds. Après vérification dans GeniusPay, effectuer une seule fois le remboursement intégral depuis le prestataire. Utiliser Vérifier auprès de GeniusPay si le webhook manque. Contrôler le statut REFUNDED et le retour en découverte sauf si une nouvelle période a été payée.
- La garantie en ligne concerne uniquement le premier abonnement mensuel Entreprise activé depuis la migration, pendant 14 jours. Les dossiers antérieurs sans date de confirmation ou sans cycle fiable nécessitent un examen manuel. Un supplément, un renouvellement ou une formule annuelle ne déclenchent pas une nouvelle garantie.
