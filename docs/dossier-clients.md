# Analyse du dossier clients historique

Fichier étudié : `DOSSIER CLIENTS.csv` (export Greenflore).

## Format

- Encodage UTF-8 **avec BOM**, séparateur **point-virgule**.
- 21 colonnes, en-têtes en français, certains avec espaces parasites
  (`Date contrat initial `, `  Montant mensuelle HT `, ` Montant  Annuel HT  `).
- Champs entre guillemets avec **retours à la ligne** (noms de contacts, adresses).
- Dates au format `JJ/MM/AAAA`, montants au format français (`149,00 €`),
  durées en heures (`4h`, `1,5h`).

Colonnes : `N°`, `N° de contrat`, `Date contrat initial`, `Date dernier contrat`,
`SAP ou NON SAP`, `Nb/an`, `Temps estimé`, `Nom du client`,
`Nom utilisé par GREENFLORE`, `Montant mensuelle HT`, `Montant Annuel HT`,
`Date révison contrat`, `Adresse du chantier`, `Ville`, `Contact`,
`Type de contact`, `Adresse contact`, `Tél contact`, `Mail contact`,
`Date signature`, `Rem`.

## Ce que contient le fichier

- **23 blocs clients** : les numéros vont de 1 à 22, mais le **11 apparaît deux fois**
  (Mme FISCHER puis Mme CHAMORET, avec deux adresses différentes).
- **~28 contacts** : chaque client a un contact principal, et plusieurs lignes de
  continuation ajoutent des contacts secondaires (M GRAU, David LIPOVETSKY,
  Mme WYCISCK, Mme FRAISSE…).
- **7 lignes parasites** en fin de fichier, sans nom ni contact, seulement `- €`.
- Aucune entreprise dans cet échantillon : tous les clients sont des particuliers
  (`M`, `Mme`, `M et Mme`). Le champ `type` existe malgré tout pour l'avenir.

## Anomalies et choix de modélisation

| Constat | Conséquence |
| --- | --- |
| N° 11 dupliqué | `reference` n'est **pas unique** en base. |
| Lignes de continuation sans nom de client | Les contacts sont une entité séparée, rattachée au client précédent. |
| Plusieurs e-mails pour un même client | Un client a un contact principal + une table `client_contacts`. |
| `NR` dans les e-mails/téléphones | Normalisé en `NULL`. |
| Téléphone dans la colonne `Rem` | Conservé dans `remarks`, pas perdu. |
| `1,5h`, `4h`, `2h` | Stocké en minutes (`90`, `240`, `120`). |
| `149,00 €`, `1 192,00 €`, `- €` | Stocké en centimes (`14900`, `119200`, `NULL`). |
| `93370 MONTFERMEIL` | Découpé en `postal_code` + `city`. |
| `Date dernier contrat` toujours vide | Colonne nullable. |
| `SAP` / `Non SAP` / vide | Normalisé `SAP` / `NON SAP` / `NULL`. |
| VIGNAUD / VIGNEAU, BERTAN / BERTRAN | `name` = nom officiel, `display_name` = nom Greenflore. |
| Contacts multiples de types variés | `contact_role` libre (`Client`, `Épouse`, `Voisine`…). |
| `Adresse contact` = `Sur place`, `Ailleurs`, `En Suisse` | Champ relationnel, distinct de l'adresse du chantier. |
| Dates de contrat, montants, SAP, visites/an | Champs contractuels sur `clients`. |

## Correspondance CSV → base de données

| CSV | Base |
| --- | --- |
| `N°` | `clients.reference` |
| `N° de contrat` | `clients.contract_number` |
| `Date contrat initial` | `clients.contract_started_on` |
| `Date dernier contrat` | `clients.contract_last_on` |
| `SAP ou NON SAP` | `clients.sap_status` |
| `Nb/an` | `clients.visits_per_year` |
| `Temps estimé` | `clients.estimated_minutes` |
| `Nom du client` | `clients.name` |
| `Nom utilisé par GREENFLORE` | `clients.display_name` |
| `Montant mensuelle HT` | `clients.monthly_amount_cents` |
| `Montant Annuel HT` | `clients.annual_amount_cents` |
| `Date révison contrat` | `clients.contract_review_on` |
| `Adresse du chantier` | `clients.address` |
| `Ville` | `clients.postal_code` + `clients.city` |
| `Contact` / `Type de contact` / `Adresse contact` / `Tél contact` / `Mail contact` | Contact principal sur `clients`, puis `client_contacts` |
| `Date signature` | `clients.signed_on` |
| `Rem` | `clients.remarks` |
| *(nouveau)* | `clients.kind` : `particulier`, `entreprise`, `copropriete` ou `institution` |

## Import

L'import accepte :

- le **CSV d'origine** (point-virgule, BOM, champs multi-lignes) ;
- un **XLSX** avec les mêmes en-têtes ;
- le **format exporté par l'application** (feuilles `Clients` et `Contacts`).

Les en-têtes sont normalisés (accents, majuscules, espaces), les dates et montants
sont convertis, et les lignes de contact sans nom de client sont rattachées au
client précédent. L'import est **additif** : réimporter le même fichier crée des
doublons.
