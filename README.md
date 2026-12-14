# Foulée — carnet sportif

Application web progressive (PWA), en français, conçue pour être utilisée depuis un iPhone et installée sur l’écran d’accueil.

## Utilisation et publication

Ouvrir `index.html` dans un navigateur pour un aperçu. L’installation PWA et le mode hors ligne nécessitent une adresse HTTPS.

Le dépôt utilise un workflow GitHub Actions pour publier automatiquement les fichiers statiques de l’application sur GitHub Pages à chaque mise à jour de la branche `main`.

1. Dans le dépôt, choisissez **Settings → Pages → Build and deployment → Source: GitHub Actions** si ce n’est pas déjà configuré.
2. Après le déploiement, ouvre l’adresse HTTPS affichée dans l’onglet **Actions** ou **Settings → Pages** dans Safari sur l’iPhone.
3. Touchez **Partager → Sur l’écran d’accueil → Ajouter**.
4. Dans l’application, ouvrez **Plus → Choisir un fichier** et importez `foulee_sauvegarde.json`.

Le dépôt GitHub doit être public avec l’offre GitHub Free pour utiliser Pages gratuitement. Le workflow ne publie que les fichiers nécessaires au site. `foulee_sauvegarde.json` est ignoré par Git et n’est jamais déployé. GitHub Pages est une offre gratuite, mais aucune plateforme ne peut garantir un hébergement « à vie » sans changement de conditions. Le site est statique et peut être hébergé sur un autre service HTTPS si besoin.

## Activer le coach IA OpenAI

Le coach est facultatif. Il nécessite un compte OpenAI avec l’accès API activé (l’usage de l’API peut être facturé) et un compte Cloudflare pour le Worker proxy. La clé OpenAI reste un secret dans Cloudflare; elle n’est jamais mise dans les fichiers du site.

1. Après avoir déployé le site sur GitHub Pages, ouvrez `worker/wrangler.toml` et remplacez `APP_ORIGIN` par l’origine du site, sans chemin. Exemple : `https://mon-compte.github.io` (pas `https://mon-compte.github.io/mon-depot`).
2. Dans un terminal avec Node.js, placez-vous dans le dossier `worker`, puis lancez `npx wrangler login`.
3. Créez un code privé long avec `openssl rand -hex 32`. Gardez-le confidentiel : vous le saisirez dans le Worker et dans l’application.
4. Configurez les secrets et publiez le Worker :

   ```sh
   npx wrangler secret put OPENAI_API_KEY
   npx wrangler secret put COACH_ACCESS_TOKEN
   npx wrangler deploy
   ```

   Collez la clé OpenAI à la première invite, puis le code privé généré à la seconde. La configuration `OPENAI_MODEL` utilise `gpt-4o-mini` par défaut.
5. Copiez l’adresse `*.workers.dev` affichée par Wrangler. Dans l’application, ouvrez **Plus → Coach IA OpenAI**, saisissez l’adresse du Worker et le même code privé. Choisissez vos jours disponibles et votre objectif, puis enregistrez.
6. Sur l’accueil, touchez **Préparer mon programme**. L’appel au coach se fait seulement à votre demande.

Cloudflare Workers offre un quota gratuit soumis à ses limites et conditions; OpenAI facture séparément l’usage de son API. L’adresse du Worker est protégée par une vérification d’origine et un code privé, mais surveillez l’utilisation et les limites de facturation de votre compte OpenAI.

## Données et confidentialité

Les courses et séances de musculation sont conservées dans le stockage local du navigateur de l’appareil (`localStorage`). Le carnet n’a ni compte ni synchronisation entre appareils. Les données ne sont pas incluses dans le dépôt. Quand vous demandez un programme au coach, seuls les résumés des courses des quatre dernières semaines (dates, type, distance, durée, allure, effort perçu), le nombre de séances de musculation récentes, vos jours disponibles et votre objectif sont transmis à votre Worker puis à OpenAI. Les commentaires, calories et fréquence cardiaque ne sont pas envoyés. Le code privé du Worker reste dans le stockage local de votre navigateur et n’est pas inclus dans l’export JSON. Utilisez **Exporter en JSON** régulièrement et avant de changer d’appareil ou de navigateur.

L’import accepte directement l’export JSON de l’ancienne application lorsqu’il contient `runs`. Les séances déjà présentes ne sont pas dupliquées. Les données de musculation restent disponibles dans le nouvel export JSON de Foulée.

## Fonctionnalités

- Courses classiques et fractionnées, avec allure, distance, durée, calories, fréquence cardiaque, cadence, effort perçu et commentaires.
- Historique filtrable, statistiques hebdomadaires, mensuelles et annuelles, courbe de distance.
- Séances de musculation : groupes musculaires, exercices, séries, répétitions, charges, temps de repos, durée et effort.
- Suppression d’une course avec confirmation avant action.
- Conseils de course OpenAI à la demande, pour la semaine en cours et la suivante, via un Worker Cloudflare sécurisé.
- Installation sur l’écran d’accueil et mise en cache pour un usage hors ligne après le premier chargement.
