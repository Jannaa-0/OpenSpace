# OpenSpace

Application de bureau (Electron) qui aide les débutants à mieux utiliser
Claude Code : construire une petite équipe d'agents utiles, économiser les
tokens, structurer sa réflexion. Clawd, le petit personnage, guide tout.

Elle pilote le programme officiel `claude` déjà installé sur le poste,
sans le modifier, et ne touche jamais à `~/.claude` : tout se passe dans
`Documents/OpenSpace`.

## Organisation
| Dossier | Contenu |
|---|---|
| `app/` | le code de l'appli, ses tests (`app/tests`) et ses outils de fabrication |
| `app/build/` | l'icône (Clawd) et le script qui la dessine |
| `.github/workflows/` | la fabrication automatique des installeurs |

## Travailler sur l'appli
```sh
cd app
npm ci          # une fois : installe Electron et l'outil de fabrication
node --test     # les tests
npm start       # lancer l'appli
npm run paquet  # fabriquer l'installeur du système sur lequel on est
```

## Obtenir les installeurs Windows et Mac
Un installeur Mac ne se fabrique que sur un Mac : c'est GitHub qui s'en charge.
1. Onglet **Actions** → **Installeurs** → **Run workflow**.
2. À la fin (~15 min), en bas de la page de l'exécution, section
   **Artifacts** : `OpenSpace-Windows` (`.exe`) et `OpenSpace-Mac` (`.dmg`).

Les installeurs ne sont pas signés : Windows affiche « Windows a protégé
votre ordinateur », macOS demande clic droit → Ouvrir. Détails Mac :
`LISEZMOI-MAC.md`.

## Licence
OpenSpace est un logiciel libre, sous licence **GNU GPL version 3 ou ultérieure**
(`GPL-3.0-or-later`) : texte complet dans [LICENSE](LICENSE).

En clair : tu peux utiliser, étudier, modifier et redistribuer l'appli. Si tu
distribues une version (modifiée ou non), tu dois la distribuer sous la même
licence, **avec son code source**.

Bibliothèques incluses : three.js (MIT, mention gardée dans
`app/vendor/three.min.js`) ; Electron et Chromium (leurs licences sont dans
l'appli installée).
