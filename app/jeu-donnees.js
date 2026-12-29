// OpenSpace 3 — les règles du jeu, partagées entre la page (window.Jeu) et le
// processus principal (require). Aucune dépendance, aucun appel à une IA.
;(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique()
  else racine.Jeu = fabrique()
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict'

  // L'économie du jeu est l'économie réelle : une bûche, ce sont de vrais tokens.
  const BUCHE = 10_000
  const RESERVES = [0, 5, 10, 20, 40] // bûches par jour ; 0 = pas de limite

  // L'allure d'un Lumignon : la teinte de sa cire, et ce qu'il porte.
  const TEINTES = {
    miel: '#f2c26b', peche: '#f0a583', rose: '#e79aa6', lilas: '#b9a4d9',
    ciel: '#93bcdc', sauge: '#9dbf98', menthe: '#8fcabd', lait: '#f1e6d4',
  }
  const ACCESSOIRES = [
    ['rien', 'Rien'], ['echarpe', 'Une écharpe'], ['lunettes', 'Des lunettes'],
    ['bonnet', 'Un bonnet'], ['fleur', 'Une fleur'], ['noeud', 'Un nœud'],
  ]

  // Les ambiances d'une pièce : le papier peint, le tapis, le bois.
  const AMBIANCES = {
    miel:   { nom: 'Miel',   mur: '#edc98f', motif: '#e2b775', dessin: 'pois',     tapis: '#c9705a', bois: '#a56d47' },
    sauge:  { nom: 'Sauge',  mur: '#a9c0a0', motif: '#93ae8b', dessin: 'feuilles', tapis: '#e6c98f', bois: '#8d6145' },
    rose:   { nom: 'Rose',   mur: '#e6b5ab', motif: '#dba298', dessin: 'rayures',  tapis: '#7f9c93', bois: '#a06a50' },
    nuit:   { nom: 'Nuit',   mur: '#5d6a94', motif: '#8f9ac0', dessin: 'etoiles',  tapis: '#d99a5f', bois: '#7d5744' },
    brume:  { nom: 'Brume',  mur: '#a8c1cc', motif: '#94b1be', dessin: 'vagues',   tapis: '#d68f7c', bois: '#97694c' },
    ecorce: { nom: 'Écorce', mur: '#b98a63', motif: '#a67852', dessin: 'planches', tapis: '#6f8f7c', bois: '#7c5238' },
  }
  const AMBIANCE_DEPART = { etudes: 'sauge', travail: 'brume', perso: 'rose', emploi: 'miel', autre: 'nuit' }

  // L'étagère : un objet par bon réflexe. Jamais de score, jamais de relance.
  const SOUVENIRS = [
    { cle: 'allumette', nom: 'La première allumette', geste: 'Allumer la maison.', appris: 'Ta maison est un vrai dossier sur ton ordinateur. Tout ce que tu fais ici y est rangé, et tu peux l\'ouvrir quand tu veux.' },
    { cle: 'enveloppe', nom: 'L\'enveloppe', geste: 'Recevoir une première réponse.', appris: 'Une IA ne devine pas ce que tu as en tête : elle ne connaît que ta lettre, sa fiche et les fichiers de la pièce.' },
    { cle: 'boussole', nom: 'La boussole', geste: 'Poster une lettre qui dit quoi, sur quoi, et ce que tu attends.', appris: 'Quoi, sur quoi, et le résultat attendu. Avec ces trois repères, une demande est comprise presque du premier coup.' },
    { cle: 'loupe', nom: 'La loupe', geste: 'Joindre un document à une lettre.', appris: 'Donner la source, c\'est mieux que laisser l\'IA répondre de mémoire : elle invente beaucoup moins.' },
    { cle: 'theiere', nom: 'La théière', geste: 'Répondre à un Lumignon pour préciser.', appris: 'Le premier jet est un point de départ. Préciser en une phrase coûte souvent moins cher que tout recommencer.' },
    { cle: 'gomme', nom: 'La gomme', geste: 'Corriger une fiche après un travail raté.', appris: 'Un résultat décevant vient souvent d\'une consigne incomplète. On corrige la fiche, et l\'erreur ne revient pas.' },
    { cle: 'balance', nom: 'La balance', geste: 'Comparer la petite et la grande flamme.', appris: 'Le modèle le plus puissant n\'est pas toujours utile. Pour une tâche simple, le petit suffit et coûte beaucoup moins.' },
    { cle: 'cadenas', nom: 'Le cadenas', geste: 'Allumer un Lumignon qui a seulement le droit de lire.', appris: 'On donne le minimum de droits nécessaire. En sécurité, ça s\'appelle le « moindre privilège ».' },
    { cle: 'lunettes', nom: 'Les lunettes', geste: 'Accueillir un Lumignon qui relit le travail des autres.', appris: 'Une IA se trompe parfois avec beaucoup d\'assurance. Un deuxième regard attrape une partie de ces erreurs.' },
    { cle: 'panier', nom: 'Le panier à bûches', geste: 'Choisir ta réserve du jour.', appris: 'Chaque demande consomme des tokens. Se fixer une limite aide à choisir ce qui mérite vraiment d\'être demandé.' },
    { cle: 'sablier', nom: 'Le sablier', geste: 'Arrêter un travail en cours.', appris: 'Si ça part dans la mauvaise direction, arrête tout de suite. Les tokens pas encore brûlés sont économisés.' },
    { cle: 'musique', nom: 'La boîte à musique', geste: 'Faire travailler deux Lumignons en même temps.', appris: 'Des tâches indépendantes peuvent avancer en parallèle. Toi, tu fais autre chose pendant ce temps.' },
  ]

  // Des idées toutes prêtes pour allumer un Lumignon sans page blanche.
  const IDEES = [
    { nom: 'Fichou', titre: 'Des fiches de cours', mission: 'Résumer mes cours en fiches d\'une page', critere: 'Une page maximum, avec les définitions et 3 exemples', interdits: ['inventer'], niveau: 'executer', acces: ['lire', 'ecrire'], teinte: 'sauge', accessoire: 'lunettes', pour: ['apprendre', 'comprendre'] },
    { nom: 'Quizia', titre: 'M\'interroger', mission: 'Créer des questions pour tester ce que j\'ai compris', critere: '5 questions de difficulté croissante, avec les réponses à la fin', interdits: ['inventer', 'faireAPlace'], niveau: 'executer', acces: ['lire'], teinte: 'lilas', accessoire: 'noeud', pour: ['apprendre'] },
    { nom: 'Virgule', titre: 'Relire mes textes', mission: 'Relire mes textes et repérer les fautes et les phrases lourdes', critere: 'Une liste des corrections, avec la raison de chacune', interdits: ['faireAPlace'], niveau: 'executer', acces: ['lire'], teinte: 'rose', accessoire: 'echarpe', pour: ['ecrire'] },
    { nom: 'Plume', titre: 'Écrire un mail', mission: 'Rédiger des mails clairs et polis à partir de mes notes', critere: 'Moins de 10 lignes, avec un objet et une demande claire', interdits: ['inventer'], niveau: 'executer', acces: ['lire'], teinte: 'peche', accessoire: 'fleur', pour: ['ecrire'] },
    { nom: 'Almanach', titre: 'Organiser ma semaine', mission: 'Transformer ma liste de choses à faire en planning réaliste', critere: 'Un tableau par jour, avec des durées et du temps libre', interdits: ['inventer'], niveau: 'executer', acces: ['lire', 'ecrire'], teinte: 'miel', accessoire: 'bonnet', pour: ['organiser'] },
    { nom: 'Fouine', titre: 'Chercher des infos', mission: 'Chercher des informations fiables sur un sujet et citer les sources', critere: '5 points maximum, chacun avec le lien de sa source', interdits: ['inventer'], niveau: 'executer', acces: ['lire', 'web'], teinte: 'ciel', accessoire: 'echarpe', pour: ['chercher'] },
    { nom: 'Décodeur', titre: 'Expliquer un document', mission: 'Expliquer un document compliqué avec des mots simples', critere: 'Un résumé en 5 phrases, puis les mots difficiles expliqués', interdits: ['inventer'], niveau: 'reflechir', acces: ['lire'], teinte: 'menthe', accessoire: 'lunettes', pour: ['comprendre'] },
  ]

  // Les trois repères d'une bonne lettre, reconnus SANS IA pendant qu'on écrit.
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

  const buches = jetons => (Number(jetons) || 0) / BUCHE

  return { BUCHE, RESERVES, TEINTES, ACCESSOIRES, AMBIANCES, AMBIANCE_DEPART, SOUVENIRS, IDEES, reperes, buches }
})
