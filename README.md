# Mouhamed VJ : API et espace artiste

Ce dépôt contient deux parties :

- **l’API** qui alimente le site vitrine (Express, TypeORM, PostgreSQL) ;
- **l’espace artiste** (dossier `admin/`), l’interface d’administration. Elle est servie par l’API elle-même, à l’adresse `/admin`.

## Ce que l’artiste gère depuis l’espace artiste

| Rubrique | Contenu |
| --- | --- |
| Titres | Fichier audio (MP3 de préférence), durée détectée automatiquement, paroles, clip YouTube, pochette des singles, brouillon ou en ligne |
| Albums | Pochette, présentation, date de sortie, ordre des titres, publication quand l’album est prêt |
| Biographie | Texte en français, anglais et wolof, photo, liens des réseaux sociaux |
| Galerie | Envoi de plusieurs photos à la fois, vidéos YouTube avec moment de départ |
| Concerts | Date, lieu, affiche, lien de billetterie ; un concert passe automatiquement en « Passé » le lendemain |
| Actualités | Articles publiés ou en brouillon |
| Mon compte | Nom, adresse de connexion, mot de passe, appareils connectés |

Tout ce qui est enregistré apparaît immédiatement sur le site vitrine.

## Démarrer en local

Prérequis : Node.js 20 et PostgreSQL.

```bash
cp .env.example .env        # puis renseigner DB_* et ADMIN_PASSWORD
npm install
npm install --prefix admin
npm run seed                # crée le compte administrateur (une seule fois)
npm run dev                 # API sur http://localhost:3000
npm run dev:admin           # espace artiste sur http://localhost:5174/admin/
```

À la première connexion, l’espace artiste demande de remplacer le mot de passe de `ADMIN_PASSWORD` par un mot de passe personnel.

Pour essayer la version de production : `npm run build` puis `npm start`, et ouvrir http://localhost:3000/admin. Avec `NODE_ENV=production`, les cookies de connexion ne sont envoyés qu’en HTTPS : c’est le cas sur Render. Pour tester cette configuration sur une adresse en `http://` autre que `localhost`, ajoutez temporairement `COOKIE_SECURE=false`.

## Mise en ligne sur Render

| Réglage | Valeur |
| --- | --- |
| Build Command | `npm install --include=dev && npm run build` |
| Start Command | `npm start` |

`npm run build` compile l’API **et** l’espace artiste. L’option `--include=dev` installe TypeScript et les outils de compilation même quand `NODE_ENV` vaut `production`. Variables d’environnement utiles :

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | Base PostgreSQL (fournie par Render) |
| `NODE_ENV` | `production` |
| `PUBLIC_SITE_URL` | Adresse du site vitrine, par défaut `https://vj-mouhamed.vercel.app` |
| `CORS_ORIGIN` | Autres adresses autorisées à lire l’API, séparées par des virgules |
| `TRUST_PROXY` | Nombre de proxys entre le visiteur et l’API, `1` par défaut (voir plus bas) |
| `UPLOAD_MAX_IMAGE_MB`, `UPLOAD_MAX_AUDIO_MB` | Taille maximale des envois (15 et 40 Mo par défaut) |
| `DB_SYNCHRONIZE` | `false` pour ne jamais modifier la structure de la base au démarrage |

Au premier démarrage, les nouvelles tables (sessions, appareils, fichiers envoyés) et les nouvelles colonnes sont créées automatiquement. Les données existantes ne sont pas modifiées.

**Adresse IP des visiteurs.** Render place un proxy devant l’API ; `TRUST_PROXY` indique combien il y en a, pour que l’API voie la véritable adresse IP des visiteurs (limitation des tentatives de connexion). Après la mise en ligne, connectez-vous puis ouvrez **Mon compte** : la liste des appareils connectés affiche l’adresse IP de chaque connexion. Si celle de votre appareil ne correspond pas à votre adresse publique (affichée par exemple sur https://ifconfig.me), essayez `TRUST_PROXY=2`, puis `3`.

**Pas de retour en arrière.** Une fois cette version démarrée sur la base de production, ne redéployez pas une version antérieure du backend (bouton *Rollback* de Render, ancien commit, environnement de prévisualisation branché sur la même base) : l’ancienne version supprimerait au démarrage les colonnes ajoutées (traductions de la biographie, ordre des titres, brouillons, pochettes des singles) et ne saurait pas lire les fichiers envoyés. Faites une sauvegarde de la base avant la mise en ligne.

L’espace artiste est ensuite disponible sur `https://<nom-du-service>.onrender.com/admin`. Le site vitrine (dépôt `VJ`) doit être redéployé pour afficher les fichiers envoyés depuis l’espace artiste.

## Comptes administrateur

- **Premier compte** : `npm run seed`, avec `ADMIN_EMAIL` et `ADMIN_PASSWORD` dans `.env`.
- **Mot de passe oublié ou nouveau compte** : `npm run admin:password` (ou `npm run admin:password -- adresse@exemple.com`). La commande enregistre un mot de passe provisoire et déconnecte tous les appareils. Transmettez-le à l’artiste : à sa prochaine connexion, il choisira son propre mot de passe avant d’accéder au reste de l’espace.
- Pour agir sur la base de production depuis votre ordinateur, placez la `DATABASE_URL` externe de Render dans `.env` avec `DB_SSL=true`, lancez la commande, puis retirez-la. `admin:password` ne modifie jamais la structure de la base ; si elle n’est pas encore à jour, la commande demande de démarrer d’abord le serveur dans cette version.

**Protection de la connexion.** Après cinq mots de passe erronés pour un même compte, ou vingt depuis un même réseau, les nouvelles tentatives sont refusées pendant quinze minutes. Un navigateur sur lequel le compte s’est déjà connecté n’est pas concerné : quelqu’un qui essaie des mots de passe ailleurs ne peut pas bloquer l’artiste sur son téléphone ou son ordinateur. Les réponses sont identiques pour une adresse e-mail inconnue, si bien qu’on ne peut pas deviner quels comptes existent.

## Fichiers envoyés

Les sons et les images sont enregistrés dans PostgreSQL (table `media_files`) : ils survivent aux redéploiements de Render, dont le disque est effacé à chaque redémarrage. Ils sont servis par `GET /media/:id`, avec mise en cache longue et lecture par plages pour l’audio.

- Les images sont converties en WebP (2000 px au plus) et débarrassées de leurs métadonnées, dont la position GPS des photos de téléphone.
- Le type de chaque fichier est vérifié à partir de son contenu ; les fichiers SVG, HTML ou exécutables sont refusés.
- Avant d’être enregistré dans une fiche, chaque fichier est vérifié : il doit exister et être du bon type (une image pour une pochette, un son pour un titre).
- Un fichier qui n’est plus utilisé est supprimé automatiquement. Un fichier envoyé depuis un formulaire jamais enregistré est conservé une semaine.

Surveillez la taille de la base : une base PostgreSQL gratuite de Render est limitée à 1 Go et expire 30 jours après sa création. Pour un site en production, une offre payante est nécessaire. Au-delà de quelques centaines de titres, un stockage objet (Cloudflare R2, S3) devient préférable.

## Sécurité

- Sessions côté serveur : cookie `HttpOnly`, `Secure`, `SameSite=Strict`, préfixe `__Host-` ; seul un hachage du jeton est stocké en base.
- Mots de passe hachés avec bcrypt (coût 12), 10 caractères minimum, mots trop courants refusés.
- Tentatives de connexion limitées par compte et par réseau, sans jamais bloquer les appareils déjà utilisés par l’artiste ; mot de passe provisoire à remplacer dès la première connexion.
- Changer de mot de passe ou « Déconnecter les autres » ferme toutes les autres sessions ; les essais de mot de passe depuis une session ouverte sont eux aussi limités.
- Protection CSRF : origine vérifiée et en-tête obligatoire sur toutes les modifications.
- Validation de chaque champ envoyé à l’API ; les liens doivent commencer par `https://`, les liens YouTube sont normalisés.
- En-têtes de sécurité (Helmet) et politique de sécurité du contenu stricte sur l’espace artiste, qui n’est pas indexé par les moteurs de recherche.
- Les brouillons (albums, titres, articles) ne sont jamais renvoyés par l’API publique.
