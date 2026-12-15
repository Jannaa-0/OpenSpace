# Fabriquer l'installeur Mac d'OpenSpace

Ce dossier vient du PC Windows (colis `openspace-sources-<version>.zip`).
Il contient le code, les tests, l'outil de fabrication et l'icône.
**Rien d'autre n'est nécessaire, et rien ne part sur GitHub.**

## 1. Prérequis sur le Mac
- **Node.js** (version LTS). Vérifier dans le Terminal : `node -v`
- Rien d'autre : l'outil de fabrication s'installe à l'étape 2.

## 2. Installer les outils (une seule fois)
```sh
cd openspace/app
npm ci
```
`npm ci` installe exactement les versions notées dans `package-lock.json`,
mais pour Mac : Electron pour Mac et electron-builder (environ 450 Mo).
Si `npm ci` refuse (fichier de versions venu de Windows), utiliser `npm install`.

## 3. Vérifier que tout marche
```sh
node --test
```
Attendu : tous les tests réussis, 0 échec.

## 4. Fabriquer l'installeur
```sh
npm run paquet
```
Résultat : `openspace/livrables/OpenSpace-<version>-mac.dmg`
(un seul fichier pour les Mac Intel ET les Mac Apple M1/M2/M3…).

## 5. Tester
1. Ouvrir le `.dmg`, glisser OpenSpace dans Applications.
2. Lancer OpenSpace depuis Applications (pas depuis le Terminal : c'est
   comme ça qu'un vrai utilisateur le lancera, sans le PATH du Terminal).
3. Vérifier : l'œuf éclot, Clawd parle, le bandeau « Claude Code n'est pas
   installé » n'apparaît PAS si Claude Code est installé, « Mes IA » liste
   ce qui est installé.

## ⚠️ Ce qu'il faut savoir
- L'appli est signée « ad hoc » (sans compte Apple Developer). Sur le Mac
  qui l'a fabriquée, elle s'ouvre normalement. Téléchargée depuis Internet,
  macOS la bloquera : clic droit → Ouvrir, ou Réglages système →
  Confidentialité et sécurité → « Ouvrir quand même ».
- Pour supprimer ce blocage, il faudra un compte Apple Developer (payant)
  et la « notarisation » d'Apple. À décider avant la publication.
- Sur Mac, les collègues « passerelle » utilisent Bash au lieu de PowerShell
  (géré automatiquement par `agents.js`).

## Notes de la première fabrication (2026-12-15)
- **Mettre les caches dans le projet** (sinon ils vont dans le dossier
  personnel) : avant `npm ci`, taper
  `export npm_config_cache="$(cd .. && pwd)/.cache-npm"`. Electron et les
  outils de fabrication vont tout seuls dans `openspace/.cache-construction`.
- **iCloud** : si le projet est dans un Documents synchronisé par iCloud,
  iCloud marque l'appli et la signature échoue (« detritus not allowed »).
  `npm run paquet` fabrique donc dans `livrables/fabrication-mac.nosync`
  (exclu d'iCloud), puis range le `.dmg` dans `livrables/`. Ce dossier
  (~500 Mo) peut être supprimé ensuite.
- Le `.dmg` universel pèse ~225 Mo (deux versions d'Electron dedans).
- `npm ci` peut ne pas installer le moteur Electron (npm 11) : sans gêne
  pour fabriquer, la fabrication télécharge le sien.

## 6. Ramener l'installeur
Copier `OpenSpace-<version>-mac.dmg` dans le dossier `livrables` du PC.
