# Greenflore · Interventions

Application web de gestion pour **Greenflore**, société d'entretien de jardin : **fichier client**, **planning** exportable vers Google Agenda et **fiches d'intervention personnalisables**. TypeScript, Express + EJS, SQLite, configuration externalisée et déploiement Docker.

Le projet est une **application complète et fonctionnelle** : authentification, fichier client avec import/export XLSX, agenda hebdomadaire et mensuel, fiches/compte-rendus d'intervention, photos, facturation, envoi d'e-mails, administration des équipes et véhicules, gestion fine des droits, Docker et tests.

> **Ce README est aussi le dossier de reprise** : la dernière section « [Reprise et reconstruction de A à Z](#reprise-et-reconstruction-de-a--z) » contient tout le contexte métier, les décisions, le schéma complet, les routes, les contraintes de déploiement et la checklist pour qu'un nouveau développeur ou un LLM recrée le projet de zéro.

---

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Stack technique](#stack-technique)
- [Démarrage rapide](#démarrage-rapide)
- [Configuration externalisée](#configuration-externalisée)
- [Données et sauvegardes](#données-et-sauvegardes)
- [Docker](#docker)
- [Export Google Agenda](#export-google-agenda)
- [Fichier client, import et export XLSX](#fichier-client-import-et-export-xlsx)
- [Fiche d'intervention](#fiche-dintervention)
- [Administration](#administration)
- [Workflow typique](#workflow-typique)
- [Structure du projet](#structure-du-projet)
- [Développement et tests](#développement-et-tests)
- [Mise en production](#mise-en-production)
- [Dépannage](#dépannage)
- [Reprise et reconstruction de A à Z](#reprise-et-reconstruction-de-a--z)

---

## Fonctionnalités

- **Fichier client enrichi** : sélection du type par **4 cartes illustrées** (Particulier, Copropriété, Entreprise, Institution, inspirées du formulaire Canva Greenflore) avec **champs adaptés à chaque type**. Pour **Particulier** : grand encart identité vert pâle (civilité M./Mme/M. et Mme devant Nom/Prénom, téléphone, e-mail, autre téléphone, mode de contact préféré, adresse avec autocomplétion nationale), sous-questionnaire **« Adresse du chantier »** avec contact sur place si l'intervention n'a pas lieu chez le client, type de logement (Maison, Appartement, Terrasse/Balcon, Patio, Autre), surface en m² (chiffres seuls), code d'accès/consignes, et sous-questionnaire **« Contrat d'entretien à l'année »** (n°, nb d'interventions/an, dates initiale et de révision, montants mensuel et annuel HT). Pour **Copropriété** : 4 encarts (**La copropriété**, **Adresse de la copropriété**, **Syndic**, **Conseil syndical**) avec contacts du conseil syndical ajoutables/retirables (jusqu'à 6, chacun : civilité, nom, prénom, fonction Président(e)/Membre, téléphone, adresse), date de la prochaine AG, et le même sous-questionnaire « Contrat d'entretien à l'année ». Pour **Entreprise** : encarts **Société** (raison sociale, nom commercial, SIREN, SIRET, TVA intracommunautaire, code NAF/APE, effectif, site internet, adresse du siège avec BAN), **Contact(s)** (contacts 1 → 6 ajoutables/retirables avec civilité, fonction Direction/Administratif/Comptabilité/Technique, nom, prénom, téléphone, adresse BAN), **Adresse du chantier** conditionnelle (avec contact sur place) et **Contrat d'entretien** conditionnel. Pour **Institution** : organisme, nature, service, SIRET/APE, référent, Chorus Pro… Pour les 4 types, l'encart **Identité commune** contient « N° de client » et « Nom utilisé par Greenflore » : c'est ce nom qui s'affiche dans les listes, le tableau de bord et le planning (repli sur le nom complet si vide). Les **champs obligatoires sont configurables par type dans Administration** et affichés en **orange** dans le formulaire. Recherche par nom, société, n° client, ville, e-mail ou téléphone. Les doublons peuvent être **fusionnés** ou **supprimés** par sélection depuis la liste, ou fusionnés depuis la fiche client.
- **Import / export XLSX** : import du dossier historique (CSV point-virgule ou XLSX), export complet réimportable, contacts inclus.
- **Planning** : agenda hebdomadaire façon calendrier (colonnes par jour, créneaux horaires, cartes positionnées selon l'heure, couleurs par intervenant, glisser-déposer et redimensionnement des cartes sur ordinateur), **clic/tap sur une plage vide** → petite fenêtre accolée avec « Modifier » (formulaire initial en fenêtre volante : client avec autocomplétion + création, responsable collaborateur ou nouvelle personne, intitulé par défaut « Intervention d'entretien », durée 15 mn → 2 h par défaut 1 h, date/heure au quart d'heure, objectif de travail) et « Bon d'intervention » (même formulaire complet de compte rendu que la fiche actuelle, en fenêtre volante), indisponibilités et déplacements professionnels, et vue mensuelle en liste, avec navigation semaine/mois.
- **Liste des interventions** : onglets **Programmées** / **Réalisées** / **Toutes**, filtrable par client ou recherche, en plus du planning mensuel/hebdomadaire.
- **Interventions** : planification pour un client, avec responsable issu des collaborateurs, objectif de travail, adresse cliquable vers le GPS, remarques et checklist. Chaque point de checklist se coche individuellement.
- **Fiche d'intervention numérique** : phase (premier passage / suite / fin), horaires d'arrivée et de départ au quart d'heure, intervenants, prestations détaillées, description, observations, signatures tactiles du responsable et du client, et impression papier.
- **Compte rendu enrichi** : photos jointes (JPEG/PNG/WebP), suivi **à facturer / payé par le client**, envoi de la fiche au client par e-mail (SMTP configurable).
- **Compte rendu de visite – Espaces verts** : assistant autonome en 4 étapes (**Visite → Diagnostic → Propositions → Compte rendu**), 4 types de visite (Résidence, Société, Particulier, **Institution**) avec bloc « Qui demande ce compte rendu ? » à choix multiples adapté au type et case **« Autre »** qui révèle un champ de précision, inspiré du modèle Canva Greenflore (`https://herbiergreenflore.my.canva.site/compte-rendu-de-visite-espaces-verts`) : thèmes de diagnostic avec état (Bon / Moyen / Dégradé / Critique), problèmes cochés par type d'espace, photos légendées, propositions priorisées, synthèse, suite à donner, aperçu imprimable/PDF et envoi au client. Choix d'un client existant facultatif. Enregistrement automatique sur le serveur, **menu visible uniquement pour les comptes autorisés par le droit dédié « Compte rendu »** (administrateurs toujours autorisés).
- **Administration** : éditeur interactif de la fiche d'intervention — ajout/suppression/réorganisation des cases du détail et des rubriques personnalisées (cases à cocher, textes, nombres, dates, heures) —, **dossier collaborateur** (identité, permis, fonction, responsable, droits, couleur, actif) et **parc de véhicules** (type, modèle, immatriculation).
- **Auto-complétion client** : en saisissant quelques lettres, on sélectionne le client et son adresse d'intervention se préremplit.
- **Statuts** : planifiée, terminée, annulée. Les interventions en retard sont mises en avant sur le tableau de bord.
- **Export Google Agenda** :
  - fichier `.ics` du mois ou de tout le planning ;
  - `.ics` par intervention ;
  - bouton « Ajouter à Google Agenda » prérempli pour chaque rendez-vous ;
  - abonnement possible via une URL de flux protégée par jeton (`/planning/feed/<token>`) dans Google Agenda.
- **Sécurité** : authentification multi-utilisateurs, rôles **administrateur / éditeur / lecteur**, droit d'envoi au client, sessions signées, jetons CSRF, limitation des tentatives de connexion, en-têtes Helmet, hash scrypt des mots de passe.
- **Journal d'activité** : les créations, modifications et suppressions sont tracées et visibles sur le tableau de bord.

---

## Stack technique

- **Node.js 24 + TypeScript** (ESM)
- **Express 5 + EJS** (rendu serveur, aucun build front-end)
- **SQLite** via `node:sqlite` (aucune compilation native)
- **Luxon** pour les dates et fuseaux horaires
- **Zod** pour la validation
- **YAML** pour la configuration
- **ExcelJS** pour l'import/export XLSX, **Multer** pour l'upload
- **Docker / Docker Compose**
- **Mobile & tablette** : interface responsive (barre de navigation à icônes + libellés, cibles tactiles ≥ 40 px, formulaires en colonne unique sur téléphone, modales plein écran, agenda semaine figé avec défilement tactile, `manifest.webmanifest` pour l'ajout à l'écran d'accueil)

---

## Démarrage rapide

Prérequis : **Node.js 24** et npm.

```bash
cd 5customs-field
npm install
cp config/app.example.yaml config/app.yaml
cp .env.example .env
npm run dev
```

L'application est disponible sur **http://localhost:3001**.

1. Connecte-toi avec `auth.username` / `auth.password` de `config/app.yaml` (`admin` / `change-me` par défaut). Ce compte administrateur est créé au **premier démarrage** ; ensuite, les utilisateurs et leurs droits se gèrent dans **Administration**.
2. Crée un ou deux clients depuis **Clients → Nouveau client**.
3. Planifie une intervention depuis **Interventions**, puis personnalise la fiche dans **Administration** si besoin.
4. Exporte le planning en `.ics` et importe-le dans Google Agenda.

> Sans fichier `config/app.yaml`, l'application refuse de démarrer avec un message explicite. C'est volontaire : aucune configuration par défaut n'est chargée en silence.

---

## Configuration externalisée

Tout est piloté par **`config/app.yaml`**, monté dans le conteneur et jamais copié dans l'image. Un fichier d'exemple complet vit dans [`config/app.example.yaml`](config/app.example.yaml).

```yaml
app:
  name: "Greenflore"
  timezone: "Europe/Paris"
  baseUrl: "http://localhost:3001"

server:
  host: "0.0.0.0"
  port: 3001

database:
  path: "./data/5customs-field.sqlite"

auth:
  username: "admin"
  password: "change-me"
  passwordHash: ""
  sessionSecret: "dev-secret-a-remplacer-32-caracteres-minimum"

calendar:
  uidDomain: "greenflore.local"
  defaultDurationMin: 60
  # Flux ICS public pour l'abonnement Google Agenda (vide = désactivé) :
  #   openssl rand -hex 24
  feedToken: ""

# Coordonnées affichées sur les fiches d'intervention.
company:
  address: "8 bis avenue Maurice"
  postalCode: "93250"
  city: "VILLEMOMBLE"
  phone: "01 70 95 54 50"
  email: "contact@greenflore.fr"
  website: "www.greenflore.fr"

# Envoi des fiches au client (facultatif).
mail:
  enabled: false
  host: "smtp.example.com"
  port: 587
  secure: false
  user: ""
  password: ""
  from: "Greenflore <contact@greenflore.fr>"
```

### Variables d'environnement (surcharges)

Les variables suivantes sont optionnelles et **surchargent** le fichier YAML. Elles sont utiles pour Docker ou les secrets.

| Variable | Rôle |
| --- | --- |
| `APP_CONFIG_PATH` | Chemin du fichier YAML (défaut `./config/app.yaml`). |
| `NODE_ENV` | `development`, `test` ou `production`. |
| `PORT`, `HOST` | Écoute HTTP. |
| `BIND_IP` | Avec Docker Compose : IP de l'hôte sur laquelle publier le port (`0.0.0.0` par défaut, ou l'IP LAN fixe du NAS). |
| `BASE_URL` | URL publique utilisée dans les liens Google Agenda / ICS. |
| `DATABASE_PATH` | Chemin du fichier SQLite (`:memory:` accepté pour les tests). |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_PASSWORD_HASH` | Identifiants administrateur. |
| `SESSION_SECRET` | Secret de signature des cookies. |
| `APP_NAME`, `APP_TIMEZONE` | Personnalisation de l'affichage. |
| `CALENDAR_FEED_TOKEN` | Jeton du flux ICS public (surcharge `calendar.feedToken`). |
| `TRUST_PROXY` | `1` derrière un reverse proxy HTTPS. |

### Hash de mot de passe

```bash
npm run hash-password -- "mon-mot-de-passe-robuste"
```

Copie la ligne `passwordHash` produite dans `config/app.yaml`, puis vide `password`. Le hash est prioritaire.

### Secret de session

```bash
openssl rand -hex 32
```

En production, un secret d'au moins 32 caractères est **obligatoire**, ainsi qu'un mot de passe ou un hash.

---

## Données et sauvegardes

La base SQLite contient clients, contacts, interventions et réglages. Elle vit **hors de l'image Docker**, dans `./data` sur l'hôte (bind mount) :

```text
data/
├── 5customs-field.sqlite
├── uploads/            photos des comptes rendus
└── imports/            fichiers XLSX en attente de confirmation
```

Une sauvegarde est une simple copie de fichier, idéalement application arrêtée (mode WAL) :

```bash
docker compose stop field
cp data/5customs-field.sqlite "data/backup-$(date +%F).sqlite"
docker compose start field
```

**La base est aussi versionnée dans Git** (`data/5customs-field.sqlite`, snapshot cohérent) pour pouvoir reproduire l'installation ailleurs. Elle contient les données réelles (clients, contacts, interventions, collaborateurs, journal) : le dépôt étant **privé**, ne le rends pas public. `config/app.yaml`, `.env`, les fichiers `*-wal`/`*-shm`, `data/uploads/` (photos) et `data/imports/` restent **exclus du Git**.

Pour mettre à jour le snapshot versionné (application arrêtée, afin de consolider le WAL sans risque de corruption) :

```bash
docker compose stop field
npm run backup-db          # PRAGMA wal_checkpoint(TRUNCATE) + VACUUM INTO + vérification d'intégrité
git add data/5customs-field.sqlite
git commit -m "Sauvegarde de la base"
git push
docker compose start field
```

Le schéma est versionné par migrations (`PRAGMA user_version`) et s'applique automatiquement au démarrage.

---

## Docker

Pour reproduire l'application sur une autre machine depuis le dépôt Git :

```bash
git clone https://github.com/spamkenny02/greenflore.git
cd greenflore
cp config/app.example.yaml config/app.yaml   # puis adapte les secrets
cp .env.example .env
mkdir -p data
sudo chown -R 1000:1000 data   # obligatoire : le conteneur tourne avec l'utilisateur node (UID 1000)
# data/5customs-field.sqlite est déjà présent dans le clone (snapshot versionné)
# ⚠️ un git clone / pull en root rend la base propriété de root → chown indispensable avant `docker compose up`

docker compose up -d --build
docker compose logs -f
```

> `config/app.yaml`, `.env`, `node_modules/`, `data/uploads/`, `data/imports/` et les fichiers WAL/SHM sont **exclus du Git** : chaque installation garde ses propres secrets, photos et fichiers temporaires. La base `data/5customs-field.sqlite`, elle, est incluse comme snapshot ; copie `data/uploads/` séparément s'il y a des photos.

Le `docker-compose.yml` fourni :

- monte `./config` en **lecture seule** dans `/app/config` ;
- monte `./data` en écriture dans `/app/data` ;
- expose le port défini par `PORT` (défaut `3001`) ;
- redémarre automatiquement le conteneur ;
- dispose d'un `HEALTHCHECK` sur `/health`.

Pour un déploiement derrière un reverse proxy HTTPS (Caddy, Nginx, Traefik), renseigne :

```yaml
app:
  baseUrl: "https://field.example.com"
```

et ajoute `TRUST_PROXY=1` dans `.env`. Le cookie de session passe alors en `Secure`.

### Accès depuis un nom DuckDNS

DuckDNS ne fait que résoudre le nom vers ton IP publique : il n'ouvre aucun port. Pour joindre l'application sur `http://mon-nom.duckdns.org:3001` :

1. redirige le port **3001** du routeur vers l'IP LAN du NAS (`192.168.x.x:3001`) ;
2. autorise 3001 dans le pare-feu du NAS — sur OMV : **Network → Firewall**, règle `Input` / `TCP` / port 3001 / action `Accept`, puis **Apply changes** ;
3. garde `BIND_IP=0.0.0.0` dans `.env` (ou l'IP LAN fixe du NAS) ;
4. vérifie que le record DuckDNS pointe vers l'IP publique actuelle.

Teste d'abord depuis une autre machine du réseau local (`http://<ip-nas>:3001/health`), puis depuis l'extérieur. En HTTPS, place un reverse proxy (Caddy, Nginx, Traefik) devant l'application et mets `app.baseUrl` à l'URL DuckDNS.

---

## Export Google Agenda

Trois méthodes, sans OAuth :

1. **Import ponctuel** : dans le planning, clique sur **Exporter le mois (.ics)**, puis dans Google Agenda : *Paramètres → Importer et exporter → Importer*.
2. **Abonnement par URL** : renseigne d'abord un jeton dans la configuration :
   ```yaml
   calendar:
     feedToken: "une-valeur-longue-et-aléatoire"   # openssl rand -hex 24
   ```
   Puis dans Google Agenda, *Autres agendas → Ajouter un calendrier par URL*, et colle l'adresse publique :
   ```text
   https://field.example.com/planning/feed/<feedToken>
   ```
   Google rafraîchit périodiquement le flux. L'application doit être joignable depuis Internet. Sans jeton, cette route renvoie 404 et seul l'import de fichier reste possible.
3. **Événement unique** : le bouton calendrier de chaque ligne (ou de la fiche intervention) ouvre Google Agenda avec le titre, la date, la durée, l'adresse et la checklist déjà remplis.

Les fichiers `.ics` sont générés en UTC, avec un UID stable par intervention : réimporter un fichier met à jour les événements existants au lieu de les dupliquer.

---

## Fichier client, import et export XLSX

Le modèle client reprend le dossier historique Greenflore :

- **Identité** : type (`particulier` / `entreprise`), nom du client, nom utilisé par Greenflore, société, n° client.
- **Contrat** : n° de contrat, SAP / non SAP, visites par an, temps estimé, montants mensuel et annuel HT, dates de contrat, de révision et de signature.
- **Chantier & contact** : adresse, code postal, ville, contact principal (nom, rôle, adresse relationnelle, téléphone, e-mail) et contacts supplémentaires.

Les montants sont stockés en **centimes**, les durées en **minutes** et les dates en ISO (`AAAA-MM-JJ`), pour éviter les erreurs d'arrondi et de fuseau.

### Importer

Depuis **Clients → Importer** :

- fichiers `.xlsx`, `.xlsm` ou `.csv` (10 Mo max) ;
- pour un classeur XLSX, l'onglet à importer est choisi juste après l'envoi ;
- en-têtes du dossier historique **ou** du classeur exporté par l'application ;
- le CSV point-virgule d'origine est accepté tel quel (BOM, champs multi-lignes) ;
- les lignes de continuation (contact sans nom de client) sont rattachées au client précédent ;
- les feuilles `Clients` et `Contacts` d'un export sont reconnues.

L'import est **additif** : réimporter le même fichier crée des doublons. Les avertissements détaillés (dates invalides, contacts orphelins…) partent dans les logs du serveur.

Si un doublon apparaît malgré tout, sélectionne 2 clients ou plus dans la liste puis choisis celui à conserver dans la barre **Fusionner des doublons** (ou utilise **Fusionner un doublon** depuis une fiche client) : les contacts et interventions sont déplacés, les champs manquants complétés, puis les doublons sont supprimés.

### Exporter

**Clients → Exporter XLSX** génère un classeur avec :

- la feuille `Clients` : une ligne par client, contact principal inclus ;
- la feuille `Contacts` : contacts supplémentaires.

Ce même classeur peut être réimporté.

La confirmation d'import propose deux modes : **Ajouter** aux clients existants, ou **Remplacer tout le fichier client** (suppression préalable des clients, contacts et interventions liés, confirmée par une case à cocher et réalisée dans la même transaction que l'import). La barre de sélection de la liste des clients permet aussi de **supprimer les clients cochés**.

L'analyse complète du fichier d'origine (anomalies, correspondance des colonnes) est dans [`docs/dossier-clients.md`](docs/dossier-clients.md).

---

## Fiche d'intervention

Chaque intervention reprend la fiche papier Greenflore :

- phase **Prem / Suite / Fin**, date, heures d'arrivée et de départ, intervenants ;
- prestations (tonte, taille de haie, nettoyage de massif…) et points libres ;
- description de l'intervention et observations ;
- « Fait à », date, nom du responsable ;
- signatures tactiles du responsable et du client ;
- bouton **Imprimer** : la navigation disparaît à l'impression.

L'adresse d'intervention se préremplit quand on choisit un client dans l'auto-complétion. Le formulaire et la fiche sont lisibles sur smartphone (une seule colonne sous 640 px).

---

## Administration

Le menu **Collaborateurs** (visible uniquement pour les administrateurs, `/admin/employees`) liste l'équipe avec un accès direct à la **fiche de chaque collaborateur** et à ses **droits** (permis, e-mails pro/perso, responsable, compte lié, programmation, bon, envoi client, conduite). Le menu **Administration** édite la fiche d'intervention sans toucher au code :

- ajouter, renommer, réordonner ou supprimer les **cases du détail** ;
- créer des **rubriques personnalisées** et y ajouter des champs (case à cocher, texte court, texte long, nombre, date, heure) ;
- réordonner rubriques et champs, ou les supprimer ;
- réinitialiser la fiche par défaut.

Il gère aussi l'**équipe** :

- **collaborateurs** : **couleur parmi 20 teintes** présentées sous forme de ronds colorés dans l'encart « Identité » (migration 016), **photo de vignette** (depuis l'ordinateur, la photothèque du téléphone ou l'appareil photo via `capture="environment"` ; téléversement immédiat après sélection, JPEG/PNG/WebP 8 Mo max, stockée dans `data/uploads`), prénom, nom, couleur (non modifiable par le collaborateur), actif/inactif ;
- **permis** : catégories (B, B1, B96, BE, C, C1, CE, C1E, D, DE, D1, D1E), numéro, autorisation de conduire ;
- **e-mails** professionnel et personnel, avec envoi d'un message depuis la boîte SMTP configurée ;
- **fonction** : administrateur, conducteur de travaux, chef d'équipe, ouvrier, apprenti, autre (précisée) ;
- **responsable hiérarchique** ;
- **droits d'intervention** : programmer, remplir un bon, envoyer au client ;
- **véhicules** : type (VL, fourgonnette, fourgon, benne, PL), modèle, immatriculation, actif/inactif.

Le planning permet aussi d'ajouter des **indisponibilités** et des **déplacements professionnels** (formation, fournitures…) avec un collaborateur, une plage horaire, un motif (maladie, absence, vacances…) et des notes. Ils apparaissent en bandes colorées dans l'agenda semaine ; un clic sur une plage ouvre une fenêtre d'actions (modifier / supprimer).

Les **vacances** se posent par plage de dates pour un collaborateur. Elles bloquent visuellement l'agenda et empêchent la planification d'une intervention sur ce créneau (le formulaire refuse avec le motif du blocage). Si des interventions existent déjà sur la période, un avertissement est affiché.

Enfin, la section **Utilisateurs & droits** contrôle les accès :

- **Administrateur** : accès complet, y compris Administration ;
- **Éditeur** : peut consulter et modifier clients/interventions, sans accéder à l'Administration ;
- **Lecteur** : consultation seule ;
- une case **Envoi client** autorise en plus l'envoi de la fiche par e-mail ;
- une case **Compte rendu** donne accès au menu « Compte rendu » (assistant de visite des espaces verts), indépendamment du rôle.
- la fiche collaborateur permet d'activer **« Dupliquer les évènements dans Google Agenda »** et de **choisir l'agenda Google de destination** (saisie libre ou agendas déclarés dans `calendar.googleCalendars`) ; un bouton « Ajouter l'abonnement dans Google Agenda » abonne cet agenda au flux ICS personnel `/planning/feed/employee/:id/:feedToken`, synchronisant en continu les évènements du collaborateur avec la plateforme (nécessite `calendar.feedToken`).
- la section **Champs obligatoires · Formulaire client** permet de cocher, pour chaque type de client, les champs exigés à la saisie (affichés en orange et validés côté serveur).
- la fiche collaborateur permet de choisir si le collaborateur apparaît dans la rubrique **« Intervenants »** des bons d'intervention (`show_on_report`) ; dans ce cas seul le **prénom** est affiché, avec la **première lettre du nom** en cas de doublon de prénom (ex. `Marie D.`, `Marie P.`), et la case **« Autre »** reste toujours disponible.

Un collaborateur peut être **relié à un compte de connexion** depuis sa fiche. Les actions sur le planning (indisponibilités, vacances) sont alors limitées à lui-même et à son équipe (lui et ses responsables directs ou indirects) ; un administrateur garde accès à tous. Le droit « envoi client » du collaborateur s'ajoute à celui du compte.

Les valeurs saisies dans ces champs sont enregistrées avec chaque intervention et réaffichées sur la fiche imprimable. La configuration est stockée en base (`app_settings`, `employees`) : elle survit aux redéploiements.

---

## Workflow typique

```text
Client ──► Intervention ──► Planning mensuel ──► Export .ics ──► Google Agenda
              │
              ├─► Fiche papier / impression
              ├─► Checklist cochable
              └─► Statut : planifiée → terminée / annulée
```

1. **Client** : coordonnées, contrat et contacts.
2. **Intervention** : on choisit le client, la date et les prestations.
3. **Fiche** : on complète les horaires, le détail, les observations et les signatures.
4. **Planning** : on suit le mois, on exporte, on coche sur place.

La fiche affichée et le formulaire sont générés à partir de la configuration éditée dans **Administration** : les cases du détail et les rubriques personnalisées s'appliquent immédiatement.

---

## Structure du projet

```text
src/
  index.ts            point d'entrée : chargement config, contexte, démarrage HTTP
  config.ts           chargement YAML + surcharges d'environnement, validation Zod
  context.ts          fabrique de la base, des repositories et des services
  types.ts            types métier (Client, Intervention, Employee, Vehicle, PlanningBlock…)
  validation.ts       schémas Zod de toutes les entrées
  errors.ts           AppError et conversion des messages
  logger.ts           journalisation horodatée
  db/database.ts      connexion SQLite (WAL) et migrations 001 → 018
  repositories/
    client-repository.ts, client-contact-repository.ts, intervention-repository.ts,
    intervention-photo-repository.ts, employee-repository.ts, vehicle-repository.ts,
    planning-block-repository.ts, visit-report-repository.ts,
    user-repository.ts, audit-repository.ts
  services/
    calendar-service.ts       génération ICS + liens Google Agenda
    client-xlsx.ts            import/export ExcelJS
    import-staging.ts         fichiers en attente de confirmation
    client-contact-service.ts gestion des contacts
    client-merge-service.ts   fusion de clients / doublons
    sheet-config-service.ts   éditeur de la fiche (app_settings)
    client-fields-service.ts  champs obligatoires par type de client (app_settings)
    planning-service.ts       layout de la semaine, colonnes, teintes collaborateurs
    photo-storage.ts          enregistrement des photos sur disque
    mail-service.ts           envoi SMTP (nodemailer)
  util/               dates (Luxon), checklist, client-kind, custom-fields, data,
                      passwords (scrypt), status, text, work-types
  web/
    server.ts         Express 5, Helmet, sessions, CSRF, middleware de droits
    auth.ts           SessionUser, can, canManageEmployee, throttle, flash
    csrf.ts           jeton CSRF
    locals.ts         variables EJS + helper canManageEmployee
    params.ts         parsing des identifiants et paramètres
    forms.ts          parsing/validation de tous les formulaires
    routes/
      auth.ts         /login, /logout
      dashboard.ts    / (tableau de bord)
      clients.ts      CRUD clients/contacts, import, export, fusion, suppression groupée
      planning.ts     agenda semaine/mois, interventions, blocs, vacances, photos, facturation, envoi
      admin.ts        utilisateurs, collaborateurs, e-mail collaborateur, véhicules, éditeur de fiche
      reports.ts      comptes rendus de visite (assistant 4 étapes, photos, SMTP)
      feed.ts         /planning/feed/:token (flux ICS public)
views/                templates EJS (partials/, dashboard, login, error, clients/, interventions/, planning/, admin/, reports/)
public/               css/app.css, js/app.js, js/reports.js, favicon.svg
docs/                 dossier-clients.md (analyse du CSV historique)
test/                 12 fichiers node:test (base en mémoire)
scripts/              check-node.mjs, hash-password.ts, backup-db.mjs
config/               app.example.yaml (+ app.yaml local, non versionné)
data/                 5customs-field.sqlite, uploads/, imports/ (non versionné)
```

---

## Développement et tests

```bash
npm run dev        # rechargement à chaud
npm run typecheck  # TypeScript strict (src + tests + scripts)
npm test           # tests node:test
npm run build      # compilation dans dist/
npm start          # exécution du build
npm run backup-db  # snapshot SQLite cohérent pour Git (application arrêtée)
```

Les tests couvrent la génération iCalendar (échappement, pliage UTF-8, fuseaux), les liens Google Agenda, la configuration de la fiche, la fusion de clients, les droits (dont `can_write_report` et la hiérarchie `canManageEmployee`), les comptes rendus de visite (migration 013, état JSON, photos) et le cycle de vie des données (client → intervention, checklist, cascade). Ils utilisent une base SQLite en mémoire.

---

## Mise en production

Checklist :

- [ ] `NODE_ENV=production`
- [ ] `auth.passwordHash` défini et `auth.password` vidé
- [ ] `auth.sessionSecret` aléatoire de 32+ caractères
- [ ] `app.baseUrl` en HTTPS et `TRUST_PROXY=1` derrière un proxy
- [ ] `config/app.yaml` et `data/` sauvegardés
- [ ] Dossier `data` appartenant à l'UID 1000
- [ ] Reverse proxy avec certificat TLS

---

## Dépannage

| Symptôme | Piste |
| --- | --- |
| `Fichier de configuration introuvable` | Copie `config/app.example.yaml` vers `config/app.yaml`. |
| `ERR_UNKNOWN_BUILTIN_MODULE: node:sqlite` | Node trop ancien. `node:sqlite` exige Node ≥ 22.5 (sans flag depuis 23.4 ; recommandé : 24). Vérifie `node --version`, puis installe Node 24 (`nvm install 24`) ou utilise Docker. Sur Node 22.5+ : `NODE_OPTIONS=--experimental-sqlite npm run dev`. |
| `auth.sessionSecret est obligatoire` | Génère un secret : `openssl rand -hex 32`. |
| Connexion impossible | Vérifie `auth.username` et le couple `password` / `passwordHash`. |
| `SQLITE_CANTOPEN` dans Docker | `sudo chown -R 1000:1000 data`. |
| `attempt to write a readonly database` / `SQLITE_READONLY` au démarrage | Le snapshot `data/5customs-field.sqlite` issu du Git (ou généré en `root`) n'est pas writable par l'UID 1000 du conteneur. Correction : `sudo chown -R 1000:1000 data && sudo chmod 644 data/5customs-field.sqlite`, puis `docker compose restart field`. `npm run backup-db` conserve désormais la propriété `1000:1000`. |
| Les dates sont décalées | Vérifie `app.timezone` et le fuseau du navigateur pour les imports. |
| Google Agenda ne s'abonne pas à l'URL | L'URL doit être accessible depuis Internet ; sinon importe le fichier `.ics`. |
| Session expirée / CSRF refusé | Recharge la page après un redémarrage ou une reconnexion. |
| Port `3001` non écouté | `docker compose ps` doit montrer `0.0.0.0:3001->3001/tcp`. Sinon : `.env` avec `PORT=3001` et `BIND_IP=0.0.0.0`, `docker compose up -d --force-recreate`, puis `docker compose logs -f`. |
| Inaccessible depuis DuckDNS | DuckDNS ne fait que la résolution DNS : vérifie la redirection de port du routeur vers le NAS, le pare-feu du NAS, et l'absence de CGNAT chez le fournisseur d'accès. |
| Port ouvert en local mais pas d'Internet | Teste depuis un autre appareil du LAN, puis depuis l'extérieur. Si le WAN du routeur a une IP privée ou `100.64.x.x`, c'est du CGNAT : utilise plutôt un tunnel (Tailscale, Cloudflare Tunnel). |

Les logs sont disponibles dans la console, ou via `docker compose logs -f`.

---

# Reprise et reconstruction de A à Z

Cette section est destinée à un nouveau développeur ou à un LLM reprenant le projet : elle rassemble l'intention métier, les choix déjà arbitrés, l'état exact du code, les pièges rencontrés et la marche à suivre pour reconstruire ou redéployer l'ensemble.

## 1. Contexte métier et décisions arbitrées

**Entreprise** : Greenflore, entretien d'espaces verts — 8 bis avenue Maurice, 93250 Villemomble, `01 70 95 54 50`, `contact@greenflore.fr`, `www.greenflore.fr`.

**Besoin global** : remplacer le suivi papier/Excel par une application web unique :

1. fichier client issu du `DOSSIER CLIENTS.csv` historique (contrats, montants HT, contacts multiples) ;
2. planning façon Google Agenda, coloré par collaborateur, avec export/abonnement Google Agenda ;
3. fiches d'intervention et comptes rendus (« bons ») avec photos, horaires, intervenants, facturation et envoi au client ;
4. dossier collaborateurs (permis, fonction, responsable, e-mails pro/perso, droits) et parc de véhicules ;
5. comptes utilisateurs et droits d'accès.

**Choix validés avec l'utilisateur** :

| Sujet | Décision |
| --- | --- |
| Modèle de droits | **« Rôles + droit d'envoi (Recommandé) »** : rôles `admin`, `editor`, `viewer` + case `can_send_client_email` + case dédiée `can_write_report` (« Compte rendu »). |
| Menu « Compte rendu » | Droit **dédié sur le compte utilisateur** (`users.can_write_report`, pas lié au rôle ; `admin` toujours autorisé), **autonome avec choix facultatif d'un client existant**. Modèle visuel : `https://herbiergreenflore.my.canva.site/compte-rendu-de-visite-espaces-verts` (assistant 4 étapes, palette olive `#294100` / jaune pâle `#faee9c` / vert pâle `#edf0e2`, logo greenflore). Types : Résidence, Société, Particulier, **Institution** ; « Qui demande ce compte rendu ? » = choix multiples adaptés au type + « Autre » avec champ de précision. |
| Formulaire client | Séparation visuelle par **4 cartes de type** (icônes + descriptions) inspirée de `https://herbiergreenflore.my.canva.site/formulaire-nouveau-client` ; les champs spécifiques au type sont enregistrés en JSON dans `clients.extra` (migration 014) sans modifier les colonnes historiques ni l'import/export. |
| Édition de la fiche | « Fiches modèles » **supprimées** ; à la place un **éditeur interactif** dans Administration (cases du détail + rubriques/champs personnalisés), sauvegardé dans `app_settings`. La table `intervention_templates` reste en base pour compatibilité mais n'est plus exposée dans l'UI. |
| Premier compte | `admin` / `change-me` issu de `config/app.yaml`, créé **uniquement au premier démarrage** si la table `users` est vide ; ensuite géré dans Administration via `npm run hash-password`. |
| Collaborateur ↔ compte | **Un collaborateur = un compte** (index unique `idx_employees_user` sur `employees.user_id`). Les actions planning (indisponibilités, vacances) sont autorisées pour **lui-même** et ses **responsables directs ou indirects** ; `admin` peut tout faire. Le droit « envoi client » du collaborateur s'ajoute à celui du compte. |
| Horaires | Créneaux au **quart d'heure** (`00/15/30/45`), agenda semaine **06:00 → 21:00**, arrivée/départ du bon au quart d'heure. |
| Intervenants du bon | Liste de collaborateurs + case **« Autre »** avec texte libre (stagiaires, intérimaires). |
| Photos | JPEG / PNG / WebP uniquement, stockées dans `data/uploads`. |
| Facturation | Boutons **« à facturer »** (`to_invoice`) et **« payé par le client »** (`paid`), plus état `none`. |
| Envoi client | Uniquement si `mail.enabled: true` avec SMTP renseigné **et** utilisateur autorisé (`requireSendPermission`). Désactivé par défaut. |

**Parcours métier attendu** : créer une fiche (planification) → le responsable réalisateur remplit le bon d'intervention (horaires, intervenants, prestations, photos, signatures) → transmission pour facturation/paiement → envoi facultatif au client par e-mail si autorisé.

## 2. Contraintes techniques et environnement réel

- **Node.js 24 obligatoire** : l'application utilise `node:sqlite` (`DatabaseSync`). Node 20 (NAS OMV : `v20.19.2`) échoue avec `Error [ERR_UNKNOWN_BUILTIN_MODULE]: No such built-in module: node:sqlite`. Node 22.5+ nécessite `NODE_OPTIONS=--experimental-sqlite` ; **Docker utilise `node:24-alpine`** et `scripts/check-node.mjs` vérifie la version avant `dev`/`start`.
- **Port 3001**, écoute `0.0.0.0` par défaut. Dans la copie NAS de `docker-compose.yml`, le mapping est `"${BIND_IP:-192.168.1.88}:${PORT:-3001}:${PORT:-3001}"` ; en test local, `BIND_IP=0.0.0.0`.
- **UID 1000** : le conteneur tourne avec l'utilisateur `node`, donc `data/` doit appartenir à `1000:1000` sur l'hôte.
- **Chemin NAS utilisé par l'utilisateur** : `/srv/dev-disk-by-uuid-2880cb7e-dec3-4da1-8fcc-8535e2e3b602/docker/data/5customs-field` (base + `uploads/` + `imports/`). Avant toute mise à jour : sauvegarder `data/5customs-field.sqlite`, `data/uploads`, `data/imports` et `config/app.yaml`.
- **Accès externe** : DuckDNS ne fait que résoudre le DNS ; il faut redirection de port sur le routeur + règle firewall OMV (Input / TCP / 3001 / Accept) et vérifier l'absence de CGNAT (IP WAN `100.64.x.x` → tunnel Tailscale/Cloudflare). Un `netstat -ant | grep 3001` montrant `0.0.0.0:3001 LISTEN` ne prouve pas l'accès depuis Internet.

## 3. Schéma SQLite et migrations (`src/db/database.ts`, `PRAGMA user_version`)

`openDatabase()` active `foreign_keys = ON`, `busy_timeout = 5000`, `journal_mode = WAL`, `synchronous = NORMAL`, puis applique séquentiellement `MIGRATIONS[user_version ..]` dans une transaction. Le marqueur `--@foreign_keys_off` désactive temporairement les FK **avant** la transaction pour la migration 009.

| # | Contenu |
| --- | --- |
| 001 | `clients` (base), `intervention_templates`, `interventions` (base), `audit_log` |
| 002 | `clients` enrichi (contrat, montants, SAP, visites, code postal/ville, contact principal), table `client_contacts` |
| 003 | `interventions` : `phase`, `arrival_time`, `departure_time`, `workers`, `description`, `observations`, `done_at`, `done_on`, `responsible_name`, `responsible_signature`, `client_signature` |
| 004 | `intervention_templates.observations` |
| 005 | `app_settings` (clé/valeur JSON) et `interventions.custom_fields` |
| 006 | `employees` (nom, `tone` 0–5, `active`) |
| 007 | `interventions.assigned_employee_id`, `objective`, `billing_status` (`none`/`to_invoice`/`paid`), `sent_at` ; table `intervention_photos` |
| 008 | `users` (username, `password_hash`, `role` `admin`/`editor`/`viewer`, `can_send_client_email`, `active`) |
| 009 | Reconstruction de `clients` : `kind` étendu à `particulier`, `entreprise`, `copropriete`, `institution` (SQLite ne modifie pas un `CHECK`) |
| 010 | `employees` complet (`first_name`, `last_name`, `license_categories` JSON, `license_number`, `function` `administrateur`/`conducteur_travaux`/`chef_equipe`/`ouvrier`/`apprenti`/`autre`, `function_other`, `manager_id`, `can_schedule`, `can_fill_report`, `can_send_client_email`, `can_drive`) ; tables `vehicles` (`VL`, `fourgonnette`, `fourgon`, `benne`, `PL`) et `planning_blocks` (`indisponibilite`, `deplacement`, `formation`, `fournitures`, `autre`) |
| 011 | `employees.email_pro`, `employees.email_personal`, `planning_blocks.reason` (maladie, absence, vacances, autre) |
| 012 | `employees.user_id` → `users(id)` `ON DELETE SET NULL`, index unique partiel `idx_employees_user` |
| 013 | `users.can_write_report` ; tables `visit_reports` (`client_id`, `state` JSON, `created_by`, timestamps) et `visit_report_photos` (`zone_id`, `filename`, `caption`, cascade) |
| 014 | `clients.extra` (JSON des champs spécifiques au type de client du formulaire Canva) |
| 015 | `employees.photo` (nom du fichier de vignette dans `data/uploads`) |
| 016 | Reconstruction de `employees` : `tone` étendu à `0..19` (20 couleurs, sélecteur en ronds colorés) |
| 017 | `employees.show_on_report` (affichage du collaborateur dans les intervenants des bons) |
| 018 | `employees.google_calendar_id`, `employees.google_calendar_sync` (duplication/synchronisation Google Agenda par collaborateur) |

**Conventions de stockage** : montants en **centimes**, durées en **minutes**, dates en ISO `AAAA-MM-JJ`, instants en ISO UTC (`DateTime.toUTC().toISO()`), horaires locaux `HH:mm` au quart d'heure, signatures en data URLs, coordonnées JSON dans `app_settings` et `custom_fields`. `reference` (n° client) n'est **pas unique** (le CSV historique contient deux n° 11).

## 4. Architecture, middleware et inventory des routes

`src/index.ts` → `loadConfig()` → `createContext()` → `startWebServer()`. `createWebApp()` (`src/web/server.ts`) applique dans l'ordre : Helmet (CSP stricte, HSTS si HTTPS), `express.static(public)`, `express.urlencoded`, `express.json` (2 Mo, état JSON des comptes rendus), `cookie-session` (`5cf.sid`, 8 h, HttpOnly, SameSite=Lax, Secure en production HTTPS), `createLocalsMiddleware`, `csrfMiddleware`, `/health`, `authRouter`, `feedRouter` (avant auth), `createRequireAuth` (recharge l'utilisateur et ses droits à chaque requête), blocage global des méthodes non-GET pour `viewer`, puis `dashboardRouter`, `planningRouter`, `clientsRouter`, `adminRouter`, 404 et gestionnaire d'erreurs.

**Sécurité** : mots de passe scrypt (`src/util/passwords.ts`), CSRF sur tous les POST, `LoginThrottle` (5 échecs / 15 min par IP), `safeNextPath` contre les redirections ouvertes, `requireAdmin` sur `/admin*`, `requireSendPermission` sur l'envoi client.

**Permissions effectives** :

- `admin` : tout, y compris Administration et Compte rendu ;
- `editor` : lecture + écriture sur clients/interventions/planning, pas d'Administration, envoi client si `can_send_client_email`, accès au menu « Compte rendu » uniquement si `can_write_report` ;
- `viewer` : GET/HEAD seulement ;
- `canManageEmployee(user, employeeId, employees)` (`src/web/auth.ts`) : `admin` → tout ; sinon `employeeId === user.employeeId` ou `user.employeeId` présent dans la chaîne `manager_id` ascendante de l'employé cible (with cycle guard). Appliqué à la création, modification, suppression des `planning_blocks` et des vacances, et au filtrage des sélecteurs dans `views/planning/week.ejs`.

**Routes** :

- `auth.ts` : `GET/POST /login`, `POST /logout`
- `reports.ts` (middleware `can(user, 'write_report')` sur toutes les routes) : `GET /reports`, `POST /reports`, `GET/POST /reports/:id`, `POST /reports/:id/delete`, `POST /reports/:id/photos`, `GET /reports/:id/photos/:photoId`, `POST /reports/:id/photos/:photoId/(caption|delete)`, `POST /reports/:id/mail`
- `feed.ts` : `GET /planning/feed/:token` (flux ICS public, 404 si `calendar.feedToken` vide)
- `dashboard.ts` : `GET /`
- `clients.ts` : `GET /clients`, `/new`, `/:id`, `/:id/edit`, `GET /clients/export.xlsx`, `GET/POST /clients/import`, `GET /clients/import/:token`, `POST /clients/import/:token(/cancel)`, `POST /clients`, `/clients/:id`, `/clients/:id/contacts`, `/clients/:id/contacts/:contactId/(primary|delete)`, `/clients/merge`, `/clients/delete-selection`, `/clients/:id/merge`, `/clients/:id/delete`
- `planning.ts` : `GET /planning`, `GET /planning.ics`, `POST /planning/blocks`, `/planning/blocks/:id`, `/planning/blocks/:id/delete`, `/planning/vacations`, `GET /interventions`, `/interventions/new`, `/interventions/:id`, `/interventions/:id/edit`, `/interventions/:id/export.ics`, `POST /interventions`, `/interventions/:id`, `/interventions/:id/(status|move|resize|billing|send|delete|checklist)`, `POST /interventions/:id/photos` (multer), `GET /interventions/:id/photos/:photoId`, `POST /interventions/:id/photos/:photoId/delete`
- `admin.ts` : `GET/POST /admin`, `POST /admin/reset`, `POST /admin/client-required-fields`, `POST /admin/users`, `/admin/users/:id(/delete)`, `GET /admin/employees` (page dédiée « Collaborateurs »), `GET /admin/employees/new`, `/admin/employees/:id/edit`, `POST /admin/employees`, `/admin/employees/:id(/delete|/mail|/photo|/photo/delete)`, `POST /admin/vehicles`, `/admin/vehicles/:id(/delete)` ; plus `employeePhotoRouter` (`GET /employees/:id/photo`, accessible à tout utilisateur connecté)

## 5. Détails d'implémentation à ne pas perdre

**Agenda semaine (`views/planning/week.ejs`, `public/js/app.js`, `src/services/planning-service.ts`, `src/web/routes/planning.ts`)** :

- grille 06:00–21:00, lignes toutes les 15 min, une colonne par jour, cartes colorées selon la teinte 0–5 de l'employé (`toneForEmployee`) ;
- drag & drop (déplacement) + poignée inférieure `data-resize` (redimensionnement) sur desktop, arrondis au quart d'heure, persistés via `POST /interventions/:id/move` et `/resize` ;
- bouton `⋯` (`data-slot-actions`) sur chaque intervention et chaque blocage : ouvre `<dialog data-slot-dialog>` avec **✎ Modifier** (fiche intervention ou formulaire de blocage intégré) et **🗑 Supprimer** (confirmation). `setupSlotDialog()` dans `app.js` ;
- `planning_blocks` : bandes visuelles avec motif (`reason`), collaborateur, notes ; formulaire de blocage + formulaire « Poser des vacances » (`dateRangeBounds` en UTC, fin de journée incluse) ;
- **blocage physique** : `scheduleConflicts()` appelle `planningBlocks.findConflicts()` pour le responsable et les intervenants reconnus (correspondance insensible à la casse sur `employees.name`) à la création **et** à la modification d'une intervention ; en cas de conflit, le formulaire est refusé (422) avec `Créneau bloqué : <collaborateur> (<titre>)`. La pose de vacances avertit si des interventions existent déjà mais ne les supprime pas.

**Saisie automatique d'adresse (partagée par tout le site)** : `public/js/address-ban.js` équipe **tous les champs d'adresse** (autocomplétion classique à la saisie, via `search_french_address()`, jamais de complétion de mémoire) (fichier client, interventions, comptes rendus de visite) et utilise **uniquement l'API Adresse officielle de la Base Adresse Nationale** (`https://api-adresse.data.gouv.fr/search/?limit=5&autocomplete=1&q=…`, gratuite, sans clé) — jamais de devinette. Déclenchement à **3 caractères** avec **debounce de 300 ms** ; résultat unique avec `score > 0,8` validé automatiquement ; sinon liste numérotée des 3 à 5 meilleures correspondances à choisir ; si rien n'est trouvé, demande de préciser le code postal ou la commune. Une fois validée, l'adresse est affichée sous forme structurée : **Adresse complète** (n° + voie), **Code postal**, **Ville en majuscules**, **Code INSEE** (`citycode`) ; les coordonnées GPS (`geometry.coordinates`) et le code INSEE sont aussi enregistrés dans `clients.extra` (`geo_<champ>`) avec lien OpenStreetMap sur la fiche client.

**Fichier client** : modèle détaillé dans `docs/dossier-clients.md` (mapping complet du CSV historique : 21 colonnes, BOM, `;`, champs multi-lignes, `JJ/MM/AAAA`, `149,00 €`, `1,5h`, n° 11 dupliqué, lignes de continuation = contacts secondaires). Import CSV/XLSX avec choix de feuille (`import-sheet.ejs`) et étape de confirmation (`import/:token`) en mode **Ajouter** ou **Remplacer tout** ; export XLSX réimportable (feuilles `Clients` + `Contacts`) ; fusion par sélection ou depuis une fiche ; suppression groupée ; autocomplétion client préremplissant l'adresse.

**Éditeur de fiche** : `sheet-config-service.ts` stocke `SheetConfig` (`workTypes: string[]`, `sections: SheetSection[]` avec champs `checkbox|text|textarea|number|date|time`) dans `app_settings` ; formulaire et fiche imprimable sont générés depuis cette config ; les valeurs saisies sont conservées par intervention dans `custom_fields` ; bouton de réinitialisation.

**E-mails** : `mail-service.ts` (nodemailer) désactivé tant que `mail.enabled` est `false` ; trois usages : envoi de la fiche au client (droit `send_client_email`), envoi à un collaborateur sur ses adresses `email_pro` / `email_personal` (`POST /admin/employees/:id/mail`, destinataire strictement limité aux adresses enregistrées), et envoi du compte rendu de visite (`POST /reports/:id/mail`, si SMTP + droit `send_client_email` ; sinon `mailto:` et copie de texte côté client).

**Compte rendu de visite** (`src/web/routes/reports.ts`, `src/repositories/visit-report-repository.ts`, `views/reports/`, `public/js/reports.js`, styles `.rw-*` dans `public/css/app.css`) : assistant 4 étapes (`1 · Visite`, `2 · Diagnostic`, `3 · Propositions`, `4 · Compte rendu`) avec sauvegarde automatique `POST /reports/:id` (JSON `_csrf` + `client_id` + `state` validé par `visitReportStateSchema`), photos stockées dans `data/uploads` et référencées par `visit_report_photos` (source de vérité ; jointes aux zones à l'affichage), aperçu imprimable/PDF (`@media print`), et palette Canva Greenflore. Le JSON initial est injecté dans `views/reports/wizard.ejs` avec `<` échappé en `\\u003c`.

## 6. Configuration, Docker et déploiement reproductible

`config/app.example.yaml` et `.env.example` sont les seuls fichiers de config versionnés. `src/config.ts` charge le YAML (`APP_CONFIG_PATH`, défaut `./config/app.yaml`), applique les surcharges d'environnement et **refuse de démarrer** sans fichier YAML. En `NODE_ENV=production`, `sessionSecret` (≥ 32 caractères, pas la valeur d'exemple) et `password`/`passwordHash` (pas `change-me`) sont obligatoires ; `calendar.feedToken` ≥ 16 caractères si renseigné.

`Dockerfile` : 2 étapes `node:24-alpine` (build `npm ci && npm run build && npm prune --omit=dev` ; runtime `tini`, `USER node`, `COPY` de `dist`, `views`, `public`, `config/app.example.yaml`, `HEALTHCHECK /health`, `EXPOSE 3000`, `VOLUME /app/data`). `.dockerignore` exclut `node_modules`, `dist`, `data`, `config/app.yaml`, `.env`, `.git`, `*.log`, `test`. `.gitignore` exclut `node_modules/`, `dist/`, `config/app.yaml`, `.env`, `*.log`, `.DS_Store`, `data/*` **sauf** `data/5customs-field.sqlite` (snapshot versionné via `npm run backup-db`, script `scripts/backup-db.mjs` : `wal_checkpoint(TRUNCATE)` + `VACUUM INTO` + `integrity_check` + remplacement atomique).

**Reproduction depuis le Git sur une machine neuve** :

```bash
git clone https://github.com/spamkenny02/greenflore.git
cd greenflore
cp config/app.example.yaml config/app.yaml
openssl rand -hex 32                       # → auth.sessionSecret
npm run hash-password -- "mot-de-passe"    # → auth.passwordHash, puis vider auth.password
cp .env.example .env                       # PORT=3001, BIND_IP=0.0.0.0, NODE_ENV=production
mkdir -p data && sudo chown -R 1000:1000 data
docker compose up -d --build
docker compose logs -f
curl http://127.0.0.1:3001/health
```

**Migration d'une installation existante** : arrêter (`docker compose stop field`), sauvegarder `data/` + `config/app.yaml`, `docker compose up -d --build` (les migrations 001→018 s'appliquent au démarrage), vérifier les logs et `/health`. Pour restaurer sur une autre machine, le clone apporte déjà `data/5customs-field.sqlite` ; copier en plus `data/uploads/` (photos), `data/imports/` si besoin et `config/app.yaml` (jamais versionné). Pour publier une nouvelle version de la base : `docker compose stop field`, `npm run backup-db`, `git add data/5customs-field.sqlite && git commit && git push`, `docker compose start field`.

## 7. Vérification et recette

```bash
npm run typecheck   # tsc -p tsconfig.check.json --noEmit (src + test + scripts)
npm test            # node --test --import tsx test/*.test.ts → 33 tests, base :memory:
npm run build       # tsc -p tsconfig.json → dist/
```

Tests existants : `calendar`, `contact-service`, `forms`, `merge`, `migration`, `planning`, `repositories`, `reports` (migration 013, état JSON, photos), `sheet-config`, `staging`, `users` (rôles + `can_write_report` + hiérarchie `canManageEmployee`), `xlsx` (aller-retour export/import).

Recette web minimale après démarrage sur un port de test (`PORT=3111 DATABASE_PATH=/tmp/... node dist/index.js`) :

1. `GET /login` → extraire `_csrf`, `POST /login` (`admin` / `change-me`) ;
2. créer un collaborateur avec `email_pro` / `email_personal`, vérifier leur affichage dans `/admin/employees/:id/edit` ;
3. créer un client puis une intervention à 09:00 sur ce collaborateur ;
4. poser des vacances sur la même date via `POST /planning/vacations`, puis retenter une intervention à 10:00 → **422** avec `Créneau bloqué` ;
5. vérifier dans `/planning?week=...` la présence de `data-slot-dialog`, `data-slot-actions` et du libellé des vacances ; modifier le blocage via `POST /planning/blocks/:id` ;
6. créer un compte `editor`, le relier au collaborateur (`user_id`), se connecter avec lui : il ne doit voir que lui-même et son équipe ; un blocage sur un collaborateur extérieur est refusé ;
7. arrêter le serveur et nettoyer la base de test.

## 8. Dépôt Git et OpenCode

- **Dépôt** : `https://github.com/spamkenny02/greenflore.git` (privé), branche `main`, commits `43db883` (code, 94 fichiers) et `012d0fe` (README de reprise) ; la base `data/5customs-field.sqlite` est également versionnée comme snapshot cohérent (données réelles → dépôt **privé obligatoire**, ne jamais rendre public ; `config/app.yaml` et `.env` ne sont pas versionnés).
- **Plugin Git OpenCode** : `@azatakmyradov/opencode-git-plugin` v0.2.0 installé globalement dans `/root/.config/opencode/opencode.json` (`opencode plugin add ...`, puis `opencode service restart`). Fournit `/commit`, `/new-branch`, `/pr` et des hooks de sécurité Git (interdiction de `--no-verify`, éditeurs non interactifs). OpenCode V2 a déjà le support Git natif (`opencode.vcs.git` : statut, diff, worktrees, snapshots `/undo`).
- **Authentification Git** : `credential.helper` local au dépôt pointant vers `/root/.config/opencode/opencode/.git-credentials` (mode 600, hors dépôt, dans la config montée du NAS). Le fine-grained PAT GitHub doit avoir **Contents : Read and write** sur `spamkenny02/greenflore` ; avec `Contents : Read` seul, `git push` échoue en `403 Write access to repository not granted`. **Le token communiqué dans la conversation doit être révoqué** et remplacé si de nouveaux push sont nécessaires.
- Pour un nouveau contributeur : `git clone`, puis `git config credential.helper store` ou `gh auth login`.

## 9. Limites connues et chantier restant

1. **Droits collaborateurs non encore appliqués aux actions métier** : `employees.can_schedule`, `can_fill_report`, `can_send_client_email` (ce dernier est fusionné dans la session) et `can_drive` sont stockés et affichés, mais `can_schedule`, `can_fill_report` et `can_drive` ne sont pas encore contrôlés dans les routes du planning, des fiches ou des formulaires. Le filtrage réellement appliqué aujourd'hui est le couple **rôle utilisateur + `canManageEmployee`** (responsable ou lui-même).
2. **Véhicules** : CRUD complet mais aucune affectation d'un véhicule à une intervention ni vérification du permis / de `can_drive`.
3. **Vocabulaire** : « fiche d'intervention » (planification) et « bon d'intervention / compte rendu » (réalisation) partagent la même table `interventions` et la même page ; une clarification des libellés reste possible.
4. **SMTP** : désactivé par défaut (`mail.enabled: false`) ; l'envoi au client et l'envoi de mail collaborateur nécessitent une boîte SMTP renseignée.
5. **Faux positif de test** : le message flash « ENCORE LÀ (anormal) » lors d'une suppression de blocage provenait du message affiché après redirection, pas d'une ligne restante en base (`SELECT` direct confirmant `planning_blocks` vide).
6. **Tables historiques** : `intervention_templates` subsiste en base (migration 001/004) mais l'interface « Fiches modèles » a été retirée ; ne pas la réintroduire sans accord.

## 10. Checklist pour reconstruire de zéro (LLM)

1. Créer `package.json` ESM (`type: module`, `engines.node >= 24`) avec Express 5, EJS, `node:sqlite`, Luxon, Zod, YAML, ExcelJS, Multer, Nodemailer, Helmet, cookie-session, tsx/TypeScript ; `Dockerfile` `node:24-alpine`, `docker-compose.yml` port 3001, `config/app.example.yaml`, `.env.example`, `.gitignore`, `.dockerignore`.
2. Écrire `src/config.ts` (YAML + env + gardes production) et `src/db/database.ts` (migrations 001–012 ci-dessus, WAL, `PRAGMA user_version`, gestion `--@foreign_keys_off`).
3. Écrire `src/types.ts`, `src/validation.ts`, `src/util/*`, les repositories, puis les services (ICS + Google Agenda, import/export XLSX, fusion, éditeur de fiche, planning, photos, mail).
4. Écrire `src/web/auth.ts` (rôles, `canManageEmployee`, CSRF, throttle), `server.ts` (middleware dans l'ordre ci-dessus), `forms.ts`, `locals.ts` et les 6 routeurs.
5. Écrire les vues EJS (`partials/head|foot`, `dashboard`, `login`, `error`, `clients/*`, `interventions/*`, `planning/*`, `admin/*`) et `public/css/app.css` + `public/js/app.js` (thème vert clair, responsive < 640 px, agenda semaine drag/resize + `<dialog>` d'actions, signatures tactiles, autocomplétion).
6. Écrire les 12 fichiers de tests `node:test` sur base `:memory:` ; valider `npm run typecheck`, `npm test` (33 tests), `npm run build` puis la recette web du §7.
7. Initialiser le Git, vérifier qu'aucun secret n'est indexé (`config/app.yaml`, `.env`, WAL/SHM, `uploads/`, `imports/`), inclure le snapshot `data/5customs-field.sqlite` généré par `npm run backup-db`, pousser sur `main`, et documenter tout écart par rapport à cette checklist dans ce README.
