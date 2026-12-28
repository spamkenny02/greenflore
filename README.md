# Greenflore · Interventions

Application web de gestion pour **Greenflore**, société d'entretien de jardin : **fichier client**, **planning** exportable vers Google Agenda et **fiches d'intervention personnalisables**. TypeScript, Express + EJS, SQLite, configuration externalisée et déploiement Docker.

Le projet est un **squelette complet et fonctionnel** : authentification, CRUD, planning mensuel, export iCalendar, checklist, Docker et tests sont déjà en place. Il reste volontairement simple pour être étendu facilement.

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

---

## Fonctionnalités

- **Fichier client enrichi** : type particulier / entreprise / copropriété / institution, nom du client et nom utilisé par Greenflore, n° client, contrat (SAP, visites/an, temps estimé, montants HT), adresse du chantier, contact principal et **contacts multiples**. Recherche par nom, société, n° client, ville, e-mail ou téléphone. Les doublons peuvent être **fusionnés** ou **supprimés** par sélection depuis la liste, ou fusionnés depuis la fiche client.
- **Import / export XLSX** : import du dossier historique (CSV point-virgule ou XLSX), export complet réimportable, contacts inclus.
- **Planning** : agenda hebdomadaire façon calendrier (colonnes par jour, créneaux horaires, cartes positionnées selon l'heure, couleurs par intervenant, glisser-déposer et redimensionnement des cartes sur ordinateur), indisponibilités et déplacements professionnels, et vue mensuelle en liste, avec navigation semaine/mois.
- **Liste des interventions** : onglets **Programmées** / **Réalisées** / **Toutes**, filtrable par client ou recherche, en plus du planning mensuel/hebdomadaire.
- **Interventions** : planification pour un client, avec responsable issu des collaborateurs, objectif de travail, adresse cliquable vers le GPS, remarques et checklist. Chaque point de checklist se coche individuellement.
- **Fiche d'intervention numérique** : phase (premier passage / suite / fin), horaires d'arrivée et de départ au quart d'heure, intervenants, prestations détaillées, description, observations, signatures tactiles du responsable et du client, et impression papier.
- **Compte rendu enrichi** : photos jointes (JPEG/PNG/WebP), suivi **à facturer / payé par le client**, envoi de la fiche au client par e-mail (SMTP configurable).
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
sudo chown -R 1000:1000 data   # le conteneur tourne avec l'utilisateur node (UID 1000)

docker compose up -d --build
docker compose logs -f
```

> `config/app.yaml`, `.env`, `data/` et `node_modules/` sont volontairement **exclus du Git** : chaque installation garde ses propres secrets et sa propre base SQLite.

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

Le menu **Administration** édite la fiche d'intervention sans toucher au code :

- ajouter, renommer, réordonner ou supprimer les **cases du détail** ;
- créer des **rubriques personnalisées** et y ajouter des champs (case à cocher, texte court, texte long, nombre, date, heure) ;
- réordonner rubriques et champs, ou les supprimer ;
- réinitialiser la fiche par défaut.

Il gère aussi l'**équipe** :

- **collaborateurs** : prénom, nom, couleur (non modifiable par le collaborateur), actif/inactif ;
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
- une case **Envoi client** autorise en plus l'envoi de la fiche par e-mail.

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
  config.ts           chargement YAML + surcharges d'environnement
  context.ts          base, repositories, services
  db/database.ts      connexion SQLite et migrations
  repositories/       clients, contacts, interventions, audit
  services/           calendrier (ICS + liens Google), import/export XLSX
  util/               dates, checklist, texte, statuts, normalisation des données
  web/
    server.ts         Express, sessions, CSRF, sécurité
    auth.ts           connexion, hash scrypt, throttle
    forms.ts          lecture et validation des formulaires
    routes/           dashboard, clients, admin, planning
views/                templates EJS
public/               CSS, JavaScript, favicon
docs/                 analyse du dossier clients historique
test/                 tests node:test
scripts/              hash de mot de passe
config/               configuration externalisée
data/                 base SQLite (hors image)
```

---

## Développement et tests

```bash
npm run dev        # rechargement à chaud
npm run typecheck  # TypeScript strict (src + tests + scripts)
npm test           # tests node:test
npm run build      # compilation dans dist/
npm start          # exécution du build
```

Les tests couvrent la génération iCalendar (échappement, pliage UTF-8, fuseaux), les liens Google Agenda, la configuration de la fiche, la fusion de clients et le cycle de vie des données (client → intervention, checklist, cascade). Ils utilisent une base SQLite en mémoire.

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
| Les dates sont décalées | Vérifie `app.timezone` et le fuseau du navigateur pour les imports. |
| Google Agenda ne s'abonne pas à l'URL | L'URL doit être accessible depuis Internet ; sinon importe le fichier `.ics`. |
| Session expirée / CSRF refusé | Recharge la page après un redémarrage ou une reconnexion. |
| Port `3001` non écouté | `docker compose ps` doit montrer `0.0.0.0:3001->3001/tcp`. Sinon : `.env` avec `PORT=3001` et `BIND_IP=0.0.0.0`, `docker compose up -d --force-recreate`, puis `docker compose logs -f`. |
| Inaccessible depuis DuckDNS | DuckDNS ne fait que la résolution DNS : vérifie la redirection de port du routeur vers le NAS, le pare-feu du NAS, et l'absence de CGNAT chez le fournisseur d'accès. |
| Port ouvert en local mais pas d'Internet | Teste depuis un autre appareil du LAN, puis depuis l'extérieur. Si le WAN du routeur a une IP privée ou `100.64.x.x`, c'est du CGNAT : utilise plutôt un tunnel (Tailscale, Cloudflare Tunnel). |

Les logs sont disponibles dans la console, ou via `docker compose logs -f`.
