# OpenSpace

**Ton bureau d'IA, en petit.** OpenSpace est une appli gratuite pour
apprendre à travailler avec des IA :
- tu y montes une petite **équipe de collègues** ;
- tu leur confies des tâches ;
- tu vois **ce que chaque tâche a coûté**.

Clawd, le petit personnage, te guide à chaque étape.

> OpenSpace utilise **Claude Code**, l'outil officiel d'Anthropic, déjà installé
> sur ton ordinateur. OpenSpace est un projet indépendant : il n'est ni fait, ni
> soutenu par Anthropic, Google ou OpenAI.

---

## Ce que tu peux faire

| | |
|---|---|
| 🧑‍💼 **Embaucher un collègue** | Clawd te pose quelques questions : ce que tu refais souvent, ce qu'il ne doit jamais faire, à quoi on reconnaît un travail bien fait. Ces réponses deviennent sa **fiche de poste**. |
| 📋 **Lui confier une tâche** | Tu écris ta demande. Avant de lancer, Clawd t'annonce le **plafond de dépense**. Après, il te montre le résultat et le bilan. |
| 💸 **Voir ce que ça coûte** | Les **tokens** utilisés, le temps passé, le prix, et un compteur du jour. Un token, c'est un petit morceau de texte (environ ¾ de mot) : c'est l'unité avec laquelle les IA comptent. |
| 🔧 **Corriger sa fiche** | Un travail raté ? 👎, puis « qu'est-ce qui n'allait pas ? ». Clawd corrige la fiche, et tu peux relancer la même tâche pour comparer. |
| 🧪 **Comparer deux cerveaux** | La même demande à **Haiku** (rapide, économe) et à **Sonnet** (plus réfléchi, plus cher), côte à côte. |
| 🔎 **Voir ce qui cloche** | Clawd fait le tour de ton équipe. Il repère, par exemple, un collègue qui dort, deux collègues qui font le même travail, ou une zone vide. |
| 🎥 **Regarder partout** | Glisse la scène pour la tourner, clic droit pour la déplacer, molette pour zoomer. Double-clic, ou « Recentrer », pour revenir. |
| 🔀 **Travailler avec une autre IA** | Si Antigravity (Google) ou Codex (OpenAI) est installé, un collègue peut lui confier le travail. Rien ne s'active sans ton accord. |

## Ce qu'il te faut

- Un ordinateur sous **Windows 10 ou 11**, ou un **Mac sous macOS 13
  (Ventura)** ou plus récent.
- **Claude Code**, l'outil d'Anthropic, avec **un abonnement Claude Pro ou
  supérieur**. Le forfait gratuit de Claude ne comprend pas Claude Code.
  - Pas encore installé ? L'appli te le propose dès le premier lancement.
  - Tu peux aussi utiliser une **clé API**, mais alors chaque tâche t'est
    facturée.
- Une connexion à internet : ce sont Claude et les autres IA qui travaillent.

## Installer

Télécharge l'installeur de ton système dans la page **Releases** de ce
dépôt : le `.exe` pour Windows, le `.dmg` pour Mac.

**Sous Windows**
1. Lance `OpenSpace-Setup-….exe`.
2. Si Windows affiche « Windows a protégé votre ordinateur », clique sur
   **Informations complémentaires**, puis **Exécuter quand même**. L'appli
   n'est pas encore signée, c'est pour ça que Windows prévient.
3. OpenSpace s'installe et s'ouvre. Un raccourci apparaît sur le bureau.

**Sur Mac**
1. Ouvre le `.dmg` et glisse **OpenSpace** dans **Applications**.
2. Lance-le **depuis Applications**.
3. Si macOS refuse de l'ouvrir, va dans **Réglages système →
   Confidentialité et sécurité**, puis clique sur **Ouvrir quand même**.

## Le premier lancement

1. **Un œuf éclot** : c'est Clawd. Il te pose quelques questions sur toi et sur
   ce que tu veux faire. Tu peux répondre « plus tard ».
2. **Clawd relie Claude Code** et vérifie trois choses :
   - qu'il est installé ;
   - que tu es connectée ou connecté ;
   - que ton compte comprend Claude Code.

   S'il manque quelque chose, un bouton s'en occupe :
   - **« Installer pour moi »** ouvre une fenêtre qui lance l'installeur
     officiel d'Anthropic ;
   - **« Me connecter »** ouvre la connexion de Claude dans ton navigateur.

   Ton mot de passe ne passe jamais par OpenSpace.
3. **Ton open space apparaît** : une zone par chantier (études, travail,
   projet perso…). Clique sur une zone pour y embaucher ton premier collègue.

## Ce que ça coûte

**L'appli est gratuite.** Ce qui coûte, c'est le travail des IA :

- **avec un abonnement Claude**, chaque tâche **use ton quota**, sans
  supplément ;
- **avec une clé API**, chaque tâche est **facturée** selon les tokens
  utilisés.

L'appli affiche un **« prix API »** : c'est ce que la tâche coûterait avec une
clé API. Ça te donne un ordre de grandeur, même avec un abonnement.

Quelques repères, mesurés en vrai :

| | Ordre de grandeur |
|---|---|
| Une petite tâche avec Haiku | 5 000 à 20 000 tokens, soit **0,0005 à 0,002 $** au prix API |
| La même question avec Sonnet | **10 à 25 fois plus cher** que Haiku |
| Juste pour qu'un collègue démarre | **plusieurs milliers de tokens** : il relit sa fiche et ses consignes. Regrouper tes demandes coûte donc moins cher. |
| Un collègue qui passe par une autre IA | le travail de Claude, **plus** celui de l'autre IA, pris sur ton compte Google ou OpenAI |

Chaque tâche a un **plafond** annoncé avant le clic : 0,10 $ avec Haiku,
0,50 $ avec Sonnet, au prix API. Si la tâche l'atteint, elle s'arrête.

## Tes données

- **Tout reste sur ton ordinateur**, dans le dossier `Documents/OpenSpace` :
  - tes chantiers ;
  - les fiches de tes collègues (dans `.claude/agents` de chaque chantier) ;
  - le carnet de tes tâches ;
  - tes réglages.
- **OpenSpace n'envoie rien sur internet** : ni statistiques, ni suivi, ni
  compte à créer. Il ouvre seulement des liens dans ton navigateur, quand tu
  cliques dessus.
- **Tes demandes partent vers Claude**, par Claude Code, et vers l'autre IA
  seulement si tu l'as activée.
  - Ce qu'Anthropic, Google ou OpenAI en font dépend de **leurs** conditions.
  - Ce que Claude Code envoie de lui-même dépend de **ses** réglages : voir sa
    documentation.
- OpenSpace ne voit **jamais** tes mots de passe. Il ne touche pas non plus aux
  réglages personnels de Claude Code (le dossier `.claude` de ton compte).

## Désinstaller

- **Windows** : Paramètres → Applications → OpenSpace → Désinstaller.
- **Mac** : glisse OpenSpace de Applications vers la Corbeille.

Dans les deux cas, ton dossier `Documents/OpenSpace` **est gardé**. Supprime-le
toi-même si tu ne veux plus rien garder.

## Questions fréquentes

**Clawd dit que Claude Code n'est pas relié.**
Clique sur le bandeau en haut de l'écran : Clawd te dit ce qui manque, avec le
bouton qui règle ça. Après l'installation ou la connexion, clique sur
**Revérifier**.

**Est-ce que ça marche sans internet ?**
L'appli s'ouvre, mais les collègues ne peuvent pas travailler : Claude a besoin
d'internet.

**Pourquoi Clawd refuse ma demande ?**
Elle est trop floue. Un collègue travaille bien quand on lui dit **quoi**, **sur
quoi**, et **ce qu'on attend**. Clawd refuse avant de lancer : ça ne coûte
aucun token.

**Mes collègues marchent-ils aussi en dehors d'OpenSpace ?**
Oui. Leurs fiches sont de vraies fiches d'agents Claude Code. Ouvre Claude Code
dans le dossier d'un chantier : ils y sont.

---

## Licence

OpenSpace est un logiciel libre, sous licence **GNU GPL version 3 ou
ultérieure** (`GPL-3.0-or-later`). Le texte complet est dans
[LICENSE](LICENSE).

En clair : tu peux utiliser, étudier, modifier et redistribuer l'appli. Si tu
en distribues une version, modifiée ou non, elle doit garder la même licence et
être fournie **avec son code source**.

Bibliothèques incluses :
- three.js, sous licence MIT. Sa mention est gardée dans
  `app/vendor/three.min.js`.
- Electron et Chromium. Leurs licences sont dans l'appli installée.

## Pour les développeurs

| Dossier | Contenu |
|---|---|
| `app/` | le code de l'appli, ses tests (`app/tests`) et ses outils de fabrication |
| `app/build/` | l'icône, le script qui la dessine, et le nettoyage du paquet |
| `.github/workflows/` | la fabrication automatique des installeurs |

```sh
cd app
npm ci          # une fois : installe Electron et l'outil de fabrication
node --test     # les tests
npm start       # lancer l'appli
npm run paquet  # fabriquer l'installeur du système sur lequel on est
```

**Fabriquer les installeurs Windows et Mac.** Un installeur Mac ne se fabrique
que sur un Mac : c'est GitHub qui s'en charge.
1. Va dans l'onglet **Actions**, puis **Installeurs**, puis **Run workflow**.
2. À la fin (environ 15 minutes), descends en bas de la page de l'exécution.
   La section **Artifacts** contient `OpenSpace-Windows` (`.exe`) et
   `OpenSpace-Mac` (`.dmg`).

Les détails pour Mac sont dans `LISEZMOI-MAC.md`.
