# OpenSpace

**Un open space où des IA travaillent pour toi.** OpenSpace est une appli
gratuite, à mi-chemin entre le jeu et l'outil :
- chaque **zone** est un de tes chantiers (études, travail, projet perso…) ;
- dedans travaillent tes **collègues**. Chacun est un vrai agent Claude Code,
  avec une seule mission ;
- tu leur écris des **notes**, ils travaillent, ils te répondent ;
- la **machine à café** compte ce que tu consommes vraiment.

Clawd fait tourner l'open space et t'aide si tu hésites.

Si tu as aussi **Antigravity** (Google) ou **Codex** (OpenAI), un collègue peut
leur confier son travail. Sa forme te le dit : quatre pattes pour Claude, il
**flotte** pour Antigravity, et c'est un **livre** pour Codex.

> OpenSpace utilise **Claude Code**, l'outil officiel d'Anthropic, déjà installé
> sur ton ordinateur. OpenSpace est un projet indépendant : il n'est ni fait, ni
> soutenu par Anthropic, Google ou OpenAI.

---

## Ce que tu peux faire

| | |
|---|---|
| 🏢 **Agrandir l'open space** | Une zone par chantier, douze au plus. Chaque zone est un vrai dossier sur ton ordinateur, et tu choisis son décor. |
| 🤝 **Embaucher un collègue** | Tu lui donnes une mission, ce qu'il ne doit jamais faire, et à quoi on voit que c'est réussi. Pas d'idée ? Il y en a de toutes prêtes. |
| ✉️ **Écrire une note** | Trois sceaux t'aident à bien demander : **quoi**, **sur quoi**, **ce que tu attends**. Tu peux joindre un document. |
| 👀 **Regarder travailler** | Tu vois ce qu'il lit et ce qu'il écrit, en direct. Tu peux l'arrêter, ou lui répondre « plus court ». |
| ☕ **Surveiller la réserve** | Une tasse de café = 10 000 tokens, les petits morceaux de mots qu'une IA lit et écrit. Tu peux te fixer une réserve par jour. |
| 🔧 **Corriger une fiche** | Réponse à revoir ? Dis ce qui n'allait pas : sa fiche est corrigée, et la version d'avant est gardée. |
| ⚖️ **Comparer deux modèles** | La même demande à **Haiku** (économe) et à **Sonnet** (qui réfléchit mieux), côte à côte. |
| 🎁 **Remplir l'étagère** | Douze souvenirs, un pour chaque bon réflexe avec une IA. Pas de score, pas de retard. |

Dehors, le ciel suit l'heure et le paysage suit la saison.

## Ce qu'il te faut

- Un ordinateur sous **Windows 10 ou 11**, ou un **Mac sous macOS 13
  (Ventura)** ou plus récent.
- **Claude Code**, l'outil d'Anthropic, avec **un abonnement Claude Pro ou
  supérieur**. Le forfait gratuit de Claude ne comprend pas Claude Code.
  - Pas encore installé ? L'appli te guide.
  - Tu peux aussi utiliser une **clé API**, mais alors chaque note t'est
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

1. **Les bureaux sont dans le noir.** Reste appuyé sur l'interrupteur pour allumer.
2. **Clawd te pose quelques questions** sur toi et sur ce que tu veux faire.
   Les zones de ton open space s'installent pendant que tu réponds.
3. **Tu embauches ton premier collègue**, et tu lui écris.

S'il manque Claude Code, Clawd te le dit et un bouton s'en occupe :
- **installer** : une fenêtre s'ouvre et lance l'installeur officiel
  d'Anthropic ;
- **se connecter** : la connexion de Claude s'ouvre dans ton navigateur.

Ton mot de passe ne passe jamais par OpenSpace.

**Tu avais déjà une version d'avant ?** Tes zones, ton équipe et ton carnet sont
repris tels quels.

## Ce que ça coûte

**L'appli est gratuite.** Ce qui coûte, c'est le travail des IA :

- **avec un abonnement Claude**, chaque note **use ton quota**, sans
  supplément ;
- **avec une clé API**, chaque note est **facturée** selon les tokens
  utilisés.

L'appli affiche un **« prix API »** : c'est ce que la tâche coûterait avec une
clé API. Ça te donne un ordre de grandeur, même avec un abonnement.

Quelques repères, mesurés en vrai :

| | Ordre de grandeur |
|---|---|
| Une note courte avec Haiku | 5 000 à 20 000 tokens (0,5 à 2 tasses), soit **0,0005 à 0,002 $** au prix API |
| La même avec Sonnet | **10 à 32 fois plus cher** que Haiku |
| Juste pour qu'un collègue démarre | **plusieurs milliers de tokens** : il relit sa fiche et ses consignes. Regrouper tes demandes coûte donc moins cher. |
| Un collègue qui passe par une autre IA | le travail de Claude, **plus** celui de l'autre IA, pris sur ton compte Google ou OpenAI |

Chaque note a une **limite** annoncée avant l'envoi : 0,10 $ avec Haiku,
0,50 $ avec Sonnet, au prix API. Si le travail l'atteint, il s'arrête.

## Tes données

- **Tout reste sur ton ordinateur**, dans le dossier `Documents/OpenSpace` :
  - tes chantiers, une zone par dossier ;
  - les fiches de tes collègues (dans `.claude/agents` de chaque chantier) ;
  - ton courrier, et le carnet de ce qui a été consommé ;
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

**Clawd dit que Claude Code n'est pas prêt.**
Clique sur Clawd : tu verras ce qui manque, avec le bouton qui règle ça. Après
l'installation ou la connexion, clique sur **Vérifier de nouveau**.

**Est-ce que ça marche sans internet ?**
L'appli s'ouvre, mais les collègues ne peuvent pas travailler : Claude a besoin
d'internet.

**Pourquoi ma note est refusée ?**
Elle est trop floue. Un collègue travaille bien quand on lui dit **quoi**, **sur
quoi**, et **ce qu'on attend**. Le refus arrive avant l'envoi : il ne coûte aucun
token.

**L'appli rame, ou les mouvements me gênent.**
Réglages → « Sans neige ni feuilles qui tombent ».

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
