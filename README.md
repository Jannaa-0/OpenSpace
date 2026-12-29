# OpenSpace

**Une petite maison où des IA travaillent pour toi.** OpenSpace est une appli
gratuite, à mi-chemin entre le jeu et l'outil :
- chaque **pièce** est un de tes chantiers (études, travail, projet perso…) ;
- dedans vivent des **Lumignons**, de petites créatures de cire. Chacun est un
  vrai agent Claude Code, avec une seule mission ;
- tu leur écris des **lettres**, ils travaillent, ils te répondent ;
- le **poêle** brûle ce que tu dépenses vraiment.

Mèche garde la maison et t'aide si tu hésites.

> OpenSpace utilise **Claude Code**, l'outil officiel d'Anthropic, déjà installé
> sur ton ordinateur. OpenSpace est un projet indépendant : il n'est ni fait, ni
> soutenu par Anthropic, Google ou OpenAI.

---

## Ce que tu peux faire

| | |
|---|---|
| 🏠 **Agrandir la maison** | Une pièce par chantier, douze au plus. Chaque pièce est un vrai dossier sur ton ordinateur, et tu choisis son décor. |
| 🕯️ **Allumer un Lumignon** | Tu lui donnes une mission, ce qu'il ne doit jamais faire, et à quoi on voit que c'est réussi. Pas d'idée ? Il y en a de toutes prêtes. |
| ✉️ **Écrire une lettre** | Trois sceaux t'aident à bien demander : **quoi**, **sur quoi**, **ce que tu attends**. Tu peux joindre un document. |
| 👀 **Regarder travailler** | Tu vois ce qu'il lit et ce qu'il écrit, en direct. Tu peux l'arrêter, ou lui répondre « plus court ». |
| 🔥 **Surveiller le feu** | Une bûche = 10 000 tokens, les petits morceaux de mots qu'une IA lit et écrit. Tu peux te fixer une réserve par jour. |
| 🔧 **Corriger une fiche** | Réponse à revoir ? Dis ce qui n'allait pas : sa fiche est corrigée, et la version d'avant est gardée. |
| ⚖️ **Peser deux flammes** | La même demande à la petite flamme (**Haiku**, économe) et à la grande (**Sonnet**, qui réfléchit mieux), côte à côte. |
| 🎁 **Remplir l'étagère** | Douze souvenirs, un pour chaque bon réflexe avec une IA. Pas de score, pas de retard. |

Dehors, le ciel suit l'heure et le paysage suit la saison.

## Ce qu'il te faut

- Un ordinateur sous **Windows 10 ou 11**, ou un **Mac sous macOS 13
  (Ventura)** ou plus récent.
- **Claude Code**, l'outil d'Anthropic, avec **un abonnement Claude Pro ou
  supérieur**. Le forfait gratuit de Claude ne comprend pas Claude Code.
  - Pas encore installé ? L'appli te guide.
  - Tu peux aussi utiliser une **clé API**, mais alors chaque lettre t'est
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

1. **Il fait nuit.** Il te reste une allumette : reste appuyé pour la craquer.
2. **Mèche te pose quelques questions** sur toi et sur ce que tu veux faire.
   Les pièces de ta maison poussent pendant que tu réponds.
3. **Tu allumes ton premier Lumignon**, et tu lui écris.

S'il manque Claude Code, Mèche te le dit et un bouton s'en occupe :
- **installer** : une fenêtre s'ouvre et lance l'installeur officiel
  d'Anthropic ;
- **se connecter** : la connexion de Claude s'ouvre dans ton navigateur.

Ton mot de passe ne passe jamais par OpenSpace.

**Tu avais déjà une version d'avant ?** Tes pièces, ton équipe et ton carnet sont
repris tels quels.

## Ce que ça coûte

**L'appli est gratuite.** Ce qui coûte, c'est le travail des IA :

- **avec un abonnement Claude**, chaque lettre **use ton quota**, sans
  supplément ;
- **avec une clé API**, chaque lettre est **facturée** selon les tokens
  utilisés.

L'appli affiche un **« prix API »** : c'est ce que la tâche coûterait avec une
clé API. Ça te donne un ordre de grandeur, même avec un abonnement.

Quelques repères, mesurés en vrai :

| | Ordre de grandeur |
|---|---|
| Une lettre courte avec la petite flamme (Haiku) | 5 000 à 20 000 tokens (0,5 à 2 bûches), soit **0,0005 à 0,002 $** au prix API |
| La même avec la grande flamme (Sonnet) | **10 à 32 fois plus cher** que Haiku |
| Juste pour qu'un Lumignon démarre | **plusieurs milliers de tokens** : il relit sa fiche et ses consignes. Regrouper tes demandes coûte donc moins cher. |
| Un Lumignon qui passe par une autre IA | le travail de Claude, **plus** celui de l'autre IA, pris sur ton compte Google ou OpenAI |

Chaque lettre a une **limite** annoncée avant de poster : 0,10 $ avec Haiku,
0,50 $ avec Sonnet, au prix API. Si le travail l'atteint, il s'arrête.

## Tes données

- **Tout reste sur ton ordinateur**, dans le dossier `Documents/OpenSpace` :
  - tes chantiers, une pièce par dossier ;
  - les fiches de tes Lumignons (dans `.claude/agents` de chaque chantier) ;
  - ton courrier, et le carnet de ce qui a brûlé ;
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

**Mèche dit que Claude Code n'est pas prêt.**
Clique sur Mèche : tu verras ce qui manque, avec le bouton qui règle ça. Après
l'installation ou la connexion, clique sur **Vérifier de nouveau**.

**Est-ce que ça marche sans internet ?**
L'appli s'ouvre, mais les Lumignons ne peuvent pas travailler : Claude a besoin
d'internet.

**Pourquoi ma lettre est refusée ?**
Elle est trop floue. Un Lumignon travaille bien quand on lui dit **quoi**, **sur
quoi**, et **ce qu'on attend**. Le refus arrive avant l'envoi : il ne coûte aucun
token.

**La maison rame, ou les mouvements me gênent.**
Réglages → « Sans neige ni feuilles qui tombent ».

**Mes Lumignons marchent-ils aussi en dehors d'OpenSpace ?**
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
