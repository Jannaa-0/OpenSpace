// OpenSpace 3 — les règles du jeu, partagées entre la page (window.Jeu) et le
// processus principal (require). Aucune dépendance, aucun appel à une IA.
;(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique()
  else racine.Jeu = fabrique()
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict'

  // L'économie du jeu est l'économie réelle : une tasse de café, ce sont de vrais tokens.
  const TASSE = 10_000
  const RESERVES = [0, 5, 10, 20, 40] // tasses par jour ; 0 = pas de limite

  // L'allure d'un collègue : sa couleur, et ce qu'il porte.
  const TEINTES = {
    ocre: '#cfa24a', olive: '#8f9a58', cerise: '#93405a', prune: '#8b6c9e',
    bleu: '#5b83b0', sarcelle: '#4c9490', rose: '#c98489', craie: '#ddd3c2',
  }
  const ACCESSOIRES = [
    ['rien', 'Rien'], ['lunettes', 'Des lunettes'], ['casque', 'Un casque'], ['cravate', 'Une cravate'],
    ['crayon', 'Un crayon'], ['echarpe', 'Une écharpe'], ['bonnet', 'Un bonnet'],
  ]

  // Les ambiances d'un bureau : le mur du fond, le tapis, le bois.
  const AMBIANCES = {
    miel:   { nom: 'Ocre',   mur: '#e3c18c', motif: '#d2a669', dessin: 'bicolore',  tapis: '#b8674e', bois: '#a5764d' },
    sauge:  { nom: 'Sauge',  mur: '#b2c3a7', motif: '#98ae8c', dessin: 'panneaux',  tapis: '#d9bb82', bois: '#96694a' },
    rose:   { nom: 'Argile', mur: '#dfb09c', motif: '#cd9680', dessin: 'bicolore',  tapis: '#718f88', bois: '#9b6b50' },
    nuit:   { nom: 'Nuit',   mur: '#5b688f', motif: '#4c587c', dessin: 'tasseaux',  tapis: '#cf925a', bois: '#7d5a47' },
    brume:  { nom: 'Brume',  mur: '#b3c8d0', motif: '#9db6c0', dessin: 'panneaux',  tapis: '#c9806b', bois: '#97704f' },
    ecorce: { nom: 'Brique', mur: '#b77c60', motif: '#9d644b', dessin: 'briques',   tapis: '#6d8c7a', bois: '#7f563c' },
  }
  const AMBIANCE_DEPART = { etudes: 'sauge', travail: 'brume', perso: 'rose', emploi: 'miel', autre: 'nuit' }

  const sansAccent = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const empreinte = s => { let h = 7; for (const c of sansAccent(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h }

  // Un bureau se meuble selon le nom qu'on lui donne : « Guitare » fait arriver une
  // guitare. Quelques mots reconnus, sans IA ; le premier décor qui convient gagne.
  const MOTS = [
    ['code', /\b(jeux? videos?|gaming)/],
    ['musique', /\b(musi|guitar|piano|chant|chanson|batterie|violon|orchestr|concert|podcast|radio|album|dj\b|rap\b)/],
    ['atelier', /\b(dessin|peint|aquarel|photo|video|film|montage|youtube|design|illustr|coutur|tricot|crochet|brico|maquett|poterie|bijou|deco|travaux|renov|menuis|jeux? de (societe|role|plateau|carte))/],
    ['code', /\b(cod(e|er|age)\b|program|dev\b|develop|sites?\b|web|applis?\b|application|app\b|logiciel|jeux?\b|python|java|robot|arduino|electroni|serveur|reseau|cyber|hack|pentest|ctf|informatiq|linux|donnees|data|ia\b)/],
    ['ecriture', /\b(roman|livre|blog|nouvelles?\b|poe[ms]|scenario|journal|article|newsletter|redac|ecri[rtv]|memoire|these\b|biograph|bd\b|manga)/],
    ['emploi', /\b(voyage|vacances|road ?trip|week-?end|demenag|emploi|candidat|cv\b|recrut|entretien|jobs?\b|cherch|trouver)/],
    ['vie', /\b(maison|famill|enfant|bebe|cuisin|recett|repas|jardin|potager|plante|sante|sport|courses?\b|courir|muscu|yoga|foot|velo|bien-etre|mariage|anniv|noel|appart|chien|chats?\b|anima)/],
    ['etudes', /\b(cours\b|etud|ecole|college|lycee|fac\b|univ|bts|but\b|licence|master|bac\b|exam|revis|concours|math|physi|histoire|geo|chimi|bio|philo|anglais|espagnol|allemand|italien|langue|formation|devoir|permis|droit|medecin|soutenance)/],
    ['travail', /\b(travail|boulot|entrepris|client|reunion|stage|alternance|societe|freelance|metier|factur|compta|admin|impot|papier|paperass|banque|budget|assuranc|gestion|equipe|mail)/],
  ]
  const MURS = { code: ['nuit', 'brume'], musique: ['ecorce', 'nuit'], atelier: ['rose', 'miel'], ecriture: ['sauge', 'ecorce'], vie: ['miel', 'sauge'], emploi: ['brume', 'miel'], etudes: ['sauge', 'brume'], travail: ['brume', 'sauge'], perso: ['rose', 'ecorce'], autre: ['nuit', 'rose'] }
  /** Ce qui meuble un bureau. Le même nom donne toujours le même décor. */
  function decorDe(cle, nom) {
    if (cle !== 'autre' && AMBIANCE_DEPART[cle]) return cle
    const t = sansAccent(nom), m = MOTS.find(([, re]) => re.test(t))
    return m ? m[0] : cle === 'autre' ? 'autre' : ['autre', 'perso'][empreinte(nom) % 2]
  }
  /** Ses murs, tant qu'on ne les a pas choisis. */
  const ambianceDe = (cle, nom) => AMBIANCE_DEPART[cle] || MURS[decorDe(cle, nom)][(empreinte(nom) >>> 3) % 2]

  // À l'arrivée : des exemples, jamais une liste fermée. On tape ce qu'on veut.
  const EXEMPLES = [
    ['Un sujet', ['Études', 'Travail', 'Recherche d\'emploi', 'Papiers et budget', 'Musique']],
    ['Un projet', ['Site web', 'Voyage', 'Mémoire', 'Jeu vidéo', 'Potager']],
  ]
  // Des idées de projet, pour qui a une page blanche : ce qu'on lit, et ce qui s'écrit
  const PROJETS = [
    ['Une application pour mon budget', 'Je veux créer une application pour gérer mon budget'],
    ['Un anniversaire', 'Je veux organiser un anniversaire pour trente personnes'],
    ['Apprendre la guitare', 'Je veux apprendre la guitare en partant de zéro'],
    ['Trouver un stage', 'Je cherche un stage et je dois refaire mon CV'],
    ['Un site pour mon activité', 'Je veux un petit site web pour présenter mon activité'],
  ]
  // Ce qui se voit dans un bon résultat : à combiner, ou à remplacer par ses mots
  const CRITERES = ['Une page maximum', '5 points au plus', 'Avec 3 exemples concrets', 'Dans un tableau', 'Avec des mots simples', 'Avec les sources']
  // … et de quoi raconter un bureau en une phrase : assez large pour aller à tous ceux du même genre
  const PHRASES = {
    etudes: 'Je prépare un examen pour juin', travail: 'Des mails et un compte rendu par semaine', emploi: 'Je cherche un stage pour avril', perso: 'Ce que tu y fais, et pour quand',
    code: 'Je débute, et je veux une version qui marche', musique: 'Je débute, et je joue le soir', atelier: 'Je m\'y mets le dimanche, pour finir en mars', ecriture: 'J\'en suis au premier chapitre', vie: 'J\'y passe deux heures par semaine', autre: 'Ce que tu y fais, et pour quand',
  }
  const CAS = [[/voyage|vacances|trip|week-?end|demenag/, 'Je pars deux semaines au printemps'], [/papier|paperass|budget|impot|factur|banque|compta|assuranc/, 'Les factures et les impôts de la maison']]
  const phraseDe = (cle, nom) => (CAS.find(([re]) => re.test(sansAccent(nom))) || [])[1] || PHRASES[decorDe(cle, nom)]

  // L'étagère : un objet par bon réflexe. Jamais de score, jamais de relance.
  const SOUVENIRS = [
    { cle: 'interrupteur', nom: 'L\'interrupteur', geste: 'Allumer l\'open space.', appris: 'Ton open space est un vrai dossier sur ton ordinateur. Tout ce que tu fais ici y est rangé, et tu peux l\'ouvrir quand tu veux.' },
    { cle: 'enveloppe', nom: 'L\'enveloppe', geste: 'Recevoir une première réponse.', appris: 'Une IA ne devine pas ce que tu as en tête : elle ne connaît que ta note, sa fiche et les fichiers de son bureau.' },
    { cle: 'boussole', nom: 'La boussole', geste: 'Envoyer une note qui dit quoi, sur quoi, et ce que tu attends.', appris: 'Quoi, sur quoi, et le résultat attendu. Avec ces trois repères, une demande est comprise presque du premier coup.' },
    { cle: 'loupe', nom: 'La loupe', geste: 'Joindre un document à une note.', appris: 'Donner la source, c\'est mieux que laisser l\'IA répondre de mémoire : elle invente beaucoup moins.' },
    { cle: 'talkie', nom: 'Le talkie-walkie', geste: 'Répondre à un collègue pour préciser.', appris: 'Le premier jet est un point de départ. Préciser en une phrase coûte souvent moins cher que tout recommencer.' },
    { cle: 'gomme', nom: 'La gomme', geste: 'Corriger une fiche après un travail raté.', appris: 'Un résultat décevant vient souvent d\'une consigne incomplète. On corrige la fiche, et l\'erreur ne revient pas.' },
    { cle: 'balance', nom: 'La balance', geste: 'Comparer Haiku et Sonnet sur la même demande.', appris: 'Le modèle le plus puissant n\'est pas toujours utile. Pour une tâche simple, le petit suffit et coûte beaucoup moins.' },
    { cle: 'cadenas', nom: 'Le cadenas', geste: 'Embaucher un collègue qui a seulement le droit de lire.', appris: 'On donne le minimum de droits nécessaire. En sécurité, ça s\'appelle le « moindre privilège ».' },
    { cle: 'lunettes', nom: 'Les lunettes', geste: 'Embaucher un collègue qui relit le travail des autres.', appris: 'Une IA se trompe parfois avec beaucoup d\'assurance. Un deuxième regard attrape une partie de ces erreurs.' },
    { cle: 'cafe', nom: 'Le paquet de café', geste: 'Choisir ta réserve du jour.', appris: 'Chaque demande consomme des tokens. Se fixer une limite aide à choisir ce qui mérite vraiment d\'être demandé.' },
    { cle: 'sablier', nom: 'Le sablier', geste: 'Arrêter un travail en cours.', appris: 'Si ça part dans la mauvaise direction, arrête tout de suite. Les tokens pas encore utilisés sont économisés.' },
    { cle: 'engrenages', nom: 'Les engrenages', geste: 'Faire travailler deux collègues en même temps.', appris: 'Des tâches indépendantes peuvent avancer en parallèle. Toi, tu fais autre chose pendant ce temps.' },
  ]

  // Des idées toutes prêtes pour embaucher sans page blanche. `ou` : dans quels
  // bureaux on les propose d'abord. `exemples` : de quoi écrire la première note.
  const IDEES = [
    { nom: 'Fichou', titre: 'Des fiches de cours', mission: 'Résumer mes cours en fiches d\'une page', critere: 'Une page maximum, avec les définitions et 3 exemples', interdits: ['inventer'], niveau: 'executer', acces: ['lire', 'ecrire'], teinte: 'olive', accessoire: 'lunettes', pour: ['apprendre', 'comprendre'], ou: ['etudes', 'musique'],
      exemples: ['Résume mon cours sur les sous-réseaux en une fiche d\'une page, avec 3 exemples.', 'Fais une fiche de 10 lignes sur la Révolution française, avec 5 dates à retenir.'] },
    { nom: 'Quizia', titre: 'M\'interroger', mission: 'Créer des questions pour tester ce que j\'ai compris', critere: '5 questions de difficulté croissante, avec les réponses à la fin', interdits: ['inventer', 'faireAPlace'], niveau: 'executer', acces: ['lire'], teinte: 'prune', accessoire: 'casque', pour: ['apprendre'], ou: ['etudes', 'emploi'],
      exemples: ['Pose-moi 5 questions sur les fractions, de la plus facile à la plus dure.', 'Prépare 5 questions qu\'on me posera sans doute à mon entretien d\'embauche.'] },
    { nom: 'Virgule', titre: 'Relire mes textes', mission: 'Relire mes textes et repérer les fautes et les phrases lourdes', critere: 'Une liste des corrections, avec la raison de chacune', interdits: ['faireAPlace'], niveau: 'executer', acces: ['lire'], teinte: 'rose', accessoire: 'crayon', pour: ['ecrire'], ou: ['ecriture', 'emploi', 'travail'],
      exemples: ['Relis ce texte et donne-moi 5 corrections au maximum, avec la raison de chacune : « colle ton texte ici »', 'Relis mon introduction et propose 3 phrases plus simples : « colle ton texte ici »'] },
    { nom: 'Plume', titre: 'Écrire un mail', mission: 'Rédiger des mails clairs et polis à partir de mes notes', critere: 'Moins de 10 lignes, avec un objet et une demande claire', interdits: ['inventer'], niveau: 'executer', acces: ['lire'], teinte: 'ocre', accessoire: 'cravate', pour: ['ecrire'], ou: ['travail', 'emploi', 'autre'],
      exemples: ['Écris un mail de 8 lignes à mon tuteur pour décaler notre rendez-vous de jeudi.', 'Écris un mail poli de 6 lignes pour relancer une entreprise qui n\'a pas répondu à ma candidature.'] },
    { nom: 'Jalon', titre: 'Découper un projet', mission: 'Découper un projet en petites étapes et dire par laquelle commencer', critere: '7 étapes au maximum, chacune faisable en une heure ou deux', interdits: ['inventer'], niveau: 'executer', acces: ['lire', 'ecrire'], teinte: 'craie', accessoire: 'echarpe', pour: ['organiser'], ou: ['code', 'perso', 'atelier', 'ecriture', 'autre', 'emploi', 'vie'],
      exemples: ['Découpe mon projet de site web en 5 étapes d\'une heure, et dis-moi par laquelle commencer.', 'Prépare un plan en 6 étapes pour mon voyage de deux semaines au Japon.'] },
    { nom: 'Almanach', titre: 'Organiser ma semaine', mission: 'Transformer ma liste de choses à faire en planning réaliste', critere: 'Un tableau par jour, avec des durées et du temps libre', interdits: ['inventer'], niveau: 'executer', acces: ['lire', 'ecrire'], teinte: 'cerise', accessoire: 'bonnet', pour: ['organiser'], ou: ['vie', 'travail', 'musique', 'etudes'],
      exemples: ['Organise ma semaine dans un tableau : 3 h de révisions, 2 séances de sport, les courses et un soir libre.', 'Prépare un planning de révision sur 10 jours pour un examen, avec 45 minutes par soir au maximum.'] },
    { nom: 'Fouine', titre: 'Chercher des infos', mission: 'Chercher des informations fiables sur un sujet et citer les sources', critere: '5 points maximum, chacun avec le lien de sa source', interdits: ['inventer'], niveau: 'executer', acces: ['lire', 'web'], teinte: 'bleu', accessoire: 'echarpe', pour: ['chercher'], ou: ['emploi', 'autre', 'vie', 'perso', 'atelier'],
      exemples: ['Trouve 3 idées de week-end à moins de 2 h de Paris en train, avec le lien de chaque source.', 'Cherche 5 conseils fiables pour débuter mon potager, chacun avec sa source.'] },
    { nom: 'Rustine', titre: 'Trouver un bug', mission: 'Trouver pourquoi un programme ne marche pas et expliquer l\'erreur', critere: 'La ligne fautive, la raison en 3 phrases, et une piste', interdits: ['faireAPlace', 'inventer'], niveau: 'executer', acces: ['lire'], teinte: 'sarcelle', accessoire: 'casque', pour: [], ou: ['code'],
      exemples: ['Trouve l\'erreur dans ce code et explique-la en 3 phrases, sans le réécrire : « colle ton code ici »', 'Explique ce message d\'erreur en 3 phrases simples : « colle le message ici »'] },
    { nom: 'Décodeur', titre: 'Expliquer un document', mission: 'Expliquer un document compliqué avec des mots simples', critere: 'Un résumé en 5 phrases, puis les mots difficiles expliqués', interdits: ['inventer'], niveau: 'reflechir', acces: ['lire'], teinte: 'sarcelle', accessoire: 'lunettes', pour: ['comprendre'], ou: ['travail', 'code', 'etudes'],
      exemples: ['Explique ce document en 5 phrases simples, puis donne les 3 points à ne pas rater.', 'Explique ce contrat en 5 points, avec des mots de tous les jours.'] },
  ]
  /** Les idées qui conviennent le mieux à ce bureau d'abord. */
  const ideesPour = (decor, aides = []) => {
    const note = i => (i.ou.indexOf(decor) < 0 ? 0 : 3) + (i.pour.some(x => aides.includes(x)) ? 1 : 0)
    return [...IDEES].sort((a, b) => note(b) - note(a))
  }

  // Les trois repères d'une bonne note, reconnus SANS IA pendant qu'on écrit.
  // Ce sont des indices, pas un verdict : on ne bloque que le vraiment flou.
  const VERBES = /\b(resum|expliqu|redig|ecri|cre|fai[st]|faire|list|class|compar|corrig|reli|tradui|prepar|propos|trouv|cherch|transform|organis|calcul|verifi|reformul|simplifi|ajout|donn|analys|planifi|imagin|invent|dessin|code|programm|trie|extrai|complet|interrog|raccourci|developp|decri|present|repond|construi|modifi|remplac|lis|lire|dis-moi|dire|aide|pose|decoup|racont|montr|detaill|choisi)[a-z]*/
  const ATTENDU = /\b(\d+|un|une|deux|trois|quatre|cinq|dix)\s+(\w+\s+)?(lignes?|pages?|phrases?|mots?|points?|exemples?|questions?|idees?|etapes?|paragraphes?|minutes?|colonnes?|parties?|conseils?|corrections?|sources?|pistes?|dates?)\b|\b(tableau|liste|plan|fiche|resume court|bref|court|courte|maximum|minimum|au plus|sous forme|format|en francais|en anglais|ton (simple|poli|amical)|pour (un|une|mon|ma|mes|le|la|les) \w+)/
  const SOURCE = /["«»“”]|\b[\w-]+\.(txt|md|pdf|csv|docx?|png|jpe?g|c|cpp|py|js|html)\b|\b(mon|ma|mes|ce|cet|cette|ces|le|la|les|l'|du|des|sur|a propos)\s?\w{4,}/
  // un exemple à trou : « colle ton texte ici ». Tant que le trou est là, la note n'a pas de sujet
  function trou(texte) {
    const t = String(texte || ''), m = /«\s*(colle [^»]*? ici)\s*»/i.exec(t)
    if (!m) return null
    const a = m.index + m[0].indexOf(m[1])
    return [a, a + m[1].length]
  }
  function reperes(texte, avecDocument = false) {
    const t = sansAccent(texte).replace(/’/g, '\'').trim()
    const mots = t ? t.split(/\s+/).length : 0
    return {
      quoi: mots >= 2 && VERBES.test(t),
      surQuoi: Boolean(avecDocument) || (mots >= 4 && !trou(texte) && SOURCE.test(t)),
      attendu: mots >= 4 && ATTENDU.test(t),
    }
  }

  // « Combien de collègues il faut ? », « qui fait quoi ? » : un collègue ne connaît que sa mission, et
  // répond comme s'il fallait trouver des humains (vu en vrai). C'est le travail de Clawd.
  const POUR_CLAWD = /\bcombien (de |d')?(collegues?|clawds?|agents?|assistants?|ia)\b|\bqui (fait|fera|doit faire|s'occupe de) quoi\b|\b(reparti[rs]?|distribue[rsz]?) (les|ses|des|nos|mes) (taches|roles)\b/
  const pourClawd = texte => POUR_CLAWD.test(sansAccent(texte).replace(/’/g, '\'').replace(/\s+/g, ' '))

  // Du plus aidé au plus libre. Demander plus d'aide fait revenir le guide, même rangé.
  // En demander moins n'y touche pas : « Je pilote » le cache de lui-même.
  const NIVEAUX = ['guide', 'ensemble', 'pilote']
  const changerNiveau = (avant, apres) => ({ guidage: apres, ...(NIVEAUX.indexOf(apres) < NIVEAUX.indexOf(avant) ? { visite: true } : {}) })

  const tasses = jetons => (Number(jetons) || 0) / TASSE

  return { TASSE, RESERVES, TEINTES, ACCESSOIRES, AMBIANCES, AMBIANCE_DEPART, EXEMPLES, PROJETS, CRITERES, PHRASES, phraseDe, SOUVENIRS, IDEES, ideesPour, decorDe, ambianceDe, reperes, trou, pourClawd, changerNiveau, tasses }
})
