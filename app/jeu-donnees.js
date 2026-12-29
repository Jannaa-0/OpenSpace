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

  // Les ambiances d'une zone : le mur du fond, le tapis, le bois.
  const AMBIANCES = {
    miel:   { nom: 'Ocre',   mur: '#e3c18c', motif: '#d2a669', dessin: 'bicolore',  tapis: '#b8674e', bois: '#a5764d' },
    sauge:  { nom: 'Sauge',  mur: '#b2c3a7', motif: '#98ae8c', dessin: 'panneaux',  tapis: '#d9bb82', bois: '#96694a' },
    rose:   { nom: 'Argile', mur: '#dfb09c', motif: '#cd9680', dessin: 'bicolore',  tapis: '#718f88', bois: '#9b6b50' },
    nuit:   { nom: 'Nuit',   mur: '#5b688f', motif: '#4c587c', dessin: 'tasseaux',  tapis: '#cf925a', bois: '#7d5a47' },
    brume:  { nom: 'Brume',  mur: '#b3c8d0', motif: '#9db6c0', dessin: 'panneaux',  tapis: '#c9806b', bois: '#97704f' },
    ecorce: { nom: 'Brique', mur: '#b77c60', motif: '#9d644b', dessin: 'briques',   tapis: '#6d8c7a', bois: '#7f563c' },
  }
  const AMBIANCE_DEPART = { etudes: 'sauge', travail: 'brume', perso: 'rose', emploi: 'miel', autre: 'nuit' }

  // L'étagère : un objet par bon réflexe. Jamais de score, jamais de relance.
  const SOUVENIRS = [
    { cle: 'interrupteur', nom: 'L\'interrupteur', geste: 'Allumer l\'open space.', appris: 'Ton open space est un vrai dossier sur ton ordinateur. Tout ce que tu fais ici y est rangé, et tu peux l\'ouvrir quand tu veux.' },
    { cle: 'enveloppe', nom: 'L\'enveloppe', geste: 'Recevoir une première réponse.', appris: 'Une IA ne devine pas ce que tu as en tête : elle ne connaît que ta note, sa fiche et les fichiers de la zone.' },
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

  // Des idées toutes prêtes pour embaucher sans page blanche.
  const IDEES = [
    { nom: 'Fichou', titre: 'Des fiches de cours', mission: 'Résumer mes cours en fiches d\'une page', critere: 'Une page maximum, avec les définitions et 3 exemples', interdits: ['inventer'], niveau: 'executer', acces: ['lire', 'ecrire'], teinte: 'olive', accessoire: 'lunettes', pour: ['apprendre', 'comprendre'] },
    { nom: 'Quizia', titre: 'M\'interroger', mission: 'Créer des questions pour tester ce que j\'ai compris', critere: '5 questions de difficulté croissante, avec les réponses à la fin', interdits: ['inventer', 'faireAPlace'], niveau: 'executer', acces: ['lire'], teinte: 'prune', accessoire: 'casque', pour: ['apprendre'] },
    { nom: 'Virgule', titre: 'Relire mes textes', mission: 'Relire mes textes et repérer les fautes et les phrases lourdes', critere: 'Une liste des corrections, avec la raison de chacune', interdits: ['faireAPlace'], niveau: 'executer', acces: ['lire'], teinte: 'rose', accessoire: 'crayon', pour: ['ecrire'] },
    { nom: 'Plume', titre: 'Écrire un mail', mission: 'Rédiger des mails clairs et polis à partir de mes notes', critere: 'Moins de 10 lignes, avec un objet et une demande claire', interdits: ['inventer'], niveau: 'executer', acces: ['lire'], teinte: 'ocre', accessoire: 'cravate', pour: ['ecrire'] },
    { nom: 'Almanach', titre: 'Organiser ma semaine', mission: 'Transformer ma liste de choses à faire en planning réaliste', critere: 'Un tableau par jour, avec des durées et du temps libre', interdits: ['inventer'], niveau: 'executer', acces: ['lire', 'ecrire'], teinte: 'cerise', accessoire: 'bonnet', pour: ['organiser'] },
    { nom: 'Fouine', titre: 'Chercher des infos', mission: 'Chercher des informations fiables sur un sujet et citer les sources', critere: '5 points maximum, chacun avec le lien de sa source', interdits: ['inventer'], niveau: 'executer', acces: ['lire', 'web'], teinte: 'bleu', accessoire: 'echarpe', pour: ['chercher'] },
    { nom: 'Décodeur', titre: 'Expliquer un document', mission: 'Expliquer un document compliqué avec des mots simples', critere: 'Un résumé en 5 phrases, puis les mots difficiles expliqués', interdits: ['inventer'], niveau: 'reflechir', acces: ['lire'], teinte: 'sarcelle', accessoire: 'lunettes', pour: ['comprendre'] },
  ]

  // Les trois repères d'une bonne note, reconnus SANS IA pendant qu'on écrit.
  // Ce sont des indices, pas un verdict : on ne bloque que le vraiment flou.
  const sansAccent = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const VERBES = /\b(resum|expliqu|redig|ecri|cre|fai[st]|faire|list|class|compar|corrig|reli|tradui|prepar|propos|trouv|cherch|transform|organis|calcul|verifi|reformul|simplifi|ajout|donn|analys|planifi|imagin|invent|dessin|code|programm|trie|extrai|complet|interrog|raccourci|developp|decri|present|repond|construi|modifi|remplac|lis|lire|dis-moi|dire|aide)[a-z]*/
  const ATTENDU = /\b(\d+|un|une|deux|trois|quatre|cinq|dix)\s+(\w+\s+)?(lignes?|pages?|phrases?|mots?|points?|exemples?|questions?|idees?|etapes?|paragraphes?|minutes?|colonnes?|parties?)\b|\b(tableau|liste|plan|fiche|resume court|bref|court|courte|maximum|minimum|au plus|sous forme|format|en francais|en anglais|ton (simple|poli|amical)|pour (un|une|mon|ma|mes|le|la|les) \w+)/
  const SOURCE = /["«»“”]|\b[\w-]+\.(txt|md|pdf|csv|docx?|png|jpe?g|c|cpp|py|js|html)\b|\b(mon|ma|mes|ce|cet|cette|ces|le|la|les|l'|du|des|sur|a propos)\s?\w{4,}/
  function reperes(texte, avecDocument = false) {
    const t = sansAccent(texte).replace(/’/g, '\'').trim()
    const mots = t ? t.split(/\s+/).length : 0
    return {
      quoi: mots >= 2 && VERBES.test(t),
      surQuoi: Boolean(avecDocument) || (mots >= 4 && SOURCE.test(t)),
      attendu: mots >= 4 && ATTENDU.test(t),
    }
  }

  const tasses = jetons => (Number(jetons) || 0) / TASSE

  return { TASSE, RESERVES, TEINTES, ACCESSOIRES, AMBIANCES, AMBIANCE_DEPART, SOUVENIRS, IDEES, reperes, tasses }
})
