// OpenSpace — Clawd, chef de projet. On lui donne une idée ; il pose au plus
// trois questions, puis il prépare un plan : combien de collègues, qui fait
// quoi, dans quel ordre, et la note déjà écrite pour chaque étape.
// Utilisé UNIQUEMENT par le processus principal.
//
// C'est un vrai appel à Claude, le plus léger possible : aucun outil, aucun
// réglage lu, aucune session gardée. Mesuré le 2026-12-31 (claude 2.1.326) :
// environ 2 500 tokens pour les questions, et de 5 000 à 8 500 pour le plan,
// soit une tasse en tout. Avec Sonnet : ses plans sont nettement meilleurs que
// ceux de Haiku (il fait essayer tôt, puis corriger), et on n'en fait qu'un
// par projet.
//
// On ne fait pas confiance à ce que l'IA rend : tout est relu ici, champ par
// champ (longueurs, noms, droits, nombre d'étapes). Elle ne choisit ni chemin,
// ni commande, ni modèle hors de la liste.
'use strict'

const E = require('./embauche-donnees')
const J = require('./jeu-donnees')
const { ligne } = require('./agents')

const MAX_IDEE = 400
const MAX_EQUIPE = 3       // jamais plus de trois nouveaux collègues d'un coup
const MAX_ETAPES = 8
const MAX_NOTE = 1200
const MODELE = 'sonnet'
const PLAFOND = 0.20       // par appel, au prix de l'API (mesuré : 0,01 à 0,04 $)
const DELAI = 2 * 60 * 1000
const GUIDAGES = ['guide', 'ensemble', 'pilote']

/** Un texte sur plusieurs lignes, sans caractère de contrôle ni repère HTML. */
const bloc = (v, max) => String(typeof v === 'string' ? v : '')
  .replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/<!--|-->/g, '')
  .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max)
const objet = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}
const sansAccent = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

// ---------------------------------------------------------------------------
//  Ce qu'on dit à Claude
// ---------------------------------------------------------------------------

const SYSTEME = `Tu es Clawd, le chef de projet d'OpenSpace, une application installée sur l'ordinateur de la personne. Elle a une idée. Ton travail : qu'elle n'ait pas à se demander par où commencer, combien de collègues il faut, ni qui fait quoi.

Un collègue :
- C'est une IA, pas un humain. Ne demande jamais combien de personnes sont disponibles : c'est toi qui les crées.
- Il a une seule mission. Il reçoit une note, y répond une fois, puis oublie tout. OpenSpace lui joint le résultat des étapes que tu indiques.
- Il peut lire les fichiers du projet. Si tu le décides, il peut aussi créer des fichiers texte (une page .html, un .md, un .csv, du code), ou chercher sur internet : il lit alors les résultats d'une recherche, et n'ouvre une page que si la personne en a écrit l'adresse.
- Quand il répond sans créer de fichier, OpenSpace range sa réponse dans le dossier du projet. Ne demande donc un fichier qu'à un collègue qui a le droit "ecrire".
- Il ne peut pas lancer ni installer un programme, faire une image, envoyer un message, acheter, publier, ni voir l'écran de la personne.

La personne (« toi » dans le plan) fait ce qu'aucune IA ne peut faire à sa place : choisir, essayer, appeler, acheter, montrer à quelqu'un. OpenSpace lui ouvre les fichiers déjà créés. À la fin de son étape, elle écrit sa réponse dans OpenSpace, qui la transmet aux étapes suivantes : ne lui demande jamais de noter sur un papier ou dans un fichier.

Ta façon d'écrire : en français, tu tutoies, phrases courtes, mots de tous les jours. Un mot technique est évité, ou expliqué tout de suite. Tu ne sais pas si la personne est une femme ou un homme : tourne tes phrases pour ne pas avoir à l'accorder, dans les notes aussi (« pour moi », jamais « pour moi seul »). Pas d'emoji, pas de tiret long, pas de superlatif, pas de formule toute faite.

Tu réponds uniquement avec l'objet JSON demandé, sans rien autour.`

const QUI = {
  guide: 'Elle débute et ne connaît rien à la technique. Décide toi-même tout ce qui est technique, sans le lui demander.',
  ensemble: 'Elle a déjà utilisé une IA. Elle relira ton plan et le changera si elle veut.',
  pilote: 'Elle connaît bien le sujet et les IA. Va droit au but, les mots techniques sont permis.',
}
const COMBIEN = { guide: 'de 3 à 5', ensemble: 'de 4 à 6', pilote: 'de 4 à 8' }

/** L'idée, et ce qu'on sait déjà du bureau. */
function debut({ idee, guidage, bureau = '', phrase = '', equipe = [] }) {
  return [
    `L'idée de la personne : « ${idee} »`,
    bureau && `Son bureau pour ça s'appelle « ${bureau} ».${phrase ? ` Ce qu'elle y fait : ${phrase}` : ''}`,
    equipe.length > 0 && `Déjà installés dans ce bureau : ${equipe.map(c => `${c.nom} (${c.mission || 'mission inconnue'}${c.ecrit ? ', peut créer des fichiers' : ''}${c.web ? ', peut chercher sur internet' : ''})`).join(' ; ')}. Sers-toi d'eux quand leur mission convient, avec exactement le même nom, sans les remettre dans « equipe ».`,
    QUI[guidage] || QUI.guide,
  ].filter(Boolean).join('\n')
}

const consigneQuestions = c => `${debut(c)}

Quelles questions lui poser avant de préparer le plan ? Trois au plus. Garde seulement celles dont la réponse change ce qu'on va faire : pour qui, surtout pour quoi, avec quoi, pour quand. Ne demande ni ce que l'idée dit déjà, ni ce que tu peux décider toi-même (les outils, la technique, le nombre de collègues).
Chaque question porte sur une seule chose, en moins de 12 mots. Donne de 2 à 4 réponses courtes (moins de 6 mots), vraiment différentes. « conseil » est le numéro, à partir de 0, de la réponse que tu choisirais pour elle : la plus simple à réussir.

{"questions":[{"question":"…","choix":["…","…"],"conseil":0}]}

Si tu ne comprends pas l'idée, ou si tu ne dois pas y aider, réponds seulement {"souci":"une phrase simple qui dit pourquoi"}.`

const FORMAT = guidage => `« bureau » : un nom court pour ce projet, 3 mots au plus.
« but » : ce qui existera à la fin, concrètement, en une phrase de moins de 25 mots, sans « je » ni « tu » (« Un carnet de recettes où retrouver un plat en deux clics »).
« equipe » : le moins de collègues possible. Un seul suffit souvent. Deux ou trois seulement si les travaux sont vraiment différents (chercher, fabriquer, relire). Pour chacun :
- « nom » : un surnom d'un seul mot, facile à retenir, lié à son travail
- « mission » : un verbe à l'infinitif d'abord, moins de 15 mots
- « critere » : à quoi on voit que c'est réussi, quelque chose qui se vérifie, moins de 15 mots
- « droit » : "lire", "ecrire" (il crée des fichiers) ou "web" (il cherche sur internet). Un seul, le minimum
- « reflechit » : true seulement s'il écrit du code ou doit raisonner longtemps, car il consomme beaucoup plus
- « pourquoi » : pourquoi on a besoin de lui, moins de 12 mots
« etapes » : ${COMBIEN[guidage] || COMBIEN.guide}, dans l'ordre. Chacune donne un résultat qu'on peut voir et tient en une seule note. Pour chacune :
- « titre » : un verbe à l'infinitif d'abord, moins de 7 mots
- « qui » : le nom exact d'un collègue, ou "toi" pour la personne
- « quoi » : ce qui va se passer, dit à la personne, moins de 20 mots. Commence par le nom du collègue (« Pixel dessine… »), ou par « Tu » si c'est à elle. Jamais « je »
- « note » : pour un collègue, la note prête à envoyer, écrite comme si la personne l'écrivait (« je », « mon »). Quoi faire, sur quoi, et la forme attendue : longueur, nombre, ou nom du fichier à créer. De 2 à 5 phrases qui se comprennent seules. Pour "toi", ce qu'elle doit faire, en 2 à 4 phrases : quoi regarder ou essayer, puis ce qu'elle écrit comme réponse
- « avec » : les numéros des étapes d'avant dont il faut le résultat
Règles du plan :
- On commence petit : une première version tôt, qu'on améliore ensuite.
- Au moins une étape pour "toi" : choisir, ou essayer. Jamais deux de suite.
- La première étape donne quelque chose d'utile tout de suite.
- Une note ne devine jamais ce que la personne aura choisi ou remarqué avant : elle dit « d'après ma réponse à l'étape 1 ». Jamais de texte à compléter, jamais de crochets.
- Après un essai ou une relecture, une étape où un collègue corrige d'après ce qui a été remarqué. Le plan ne finit donc jamais par une relecture.
- Pour une appli ou un site : une seule page .html qui s'ouvre d'un double-clic, sans installation et sans internet, sauf si la personne demande autre chose.
- N'invente aucun chiffre, aucun prix, aucune adresse.

{"bureau":"…","but":"…","equipe":[{"nom":"…","mission":"…","critere":"…","droit":"lire","reflechit":false,"pourquoi":"…"}],"etapes":[{"titre":"…","qui":"…","quoi":"…","note":"…","avec":[1]}]}`

const reponsesDites = l => l.length ? '\nSes réponses à tes questions :\n' + l.map(r => `- ${r.question} ${r.reponse}`).join('\n') + '\n' : ''

const consignePlan = c => `${debut(c)}
${reponsesDites(c.reponses || [])}
Prépare son plan.

${FORMAT(c.guidage)}`

/** Refaire le plan : ce qui est fait ne bouge pas, on change seulement la suite. */
const consigneReprise = (c, plan, changement) => {
  const faites = plan.etapes.filter(e => e.faite)
  const dire = (e, i) => `${i + 1}. ${e.titre} (${e.qui === 'toi' ? 'toi' : e.qui})${e.faite ? ', FAITE' + (e.resultat ? ` : ${e.resultat}` : '') : ''}`
  return `${debut(c)}
${reponsesDites(c.reponses || [])}
Le plan d'aujourd'hui. But : ${plan.but}
${plan.etapes.map(dire).join('\n')}

Ce que la personne veut changer : « ${changement} »

${faites.length ? `Les ${faites.length} premières étapes sont faites : ne les répète pas. Dans « etapes », donne seulement la suite, à partir du numéro ${faites.length + 1}. « avec » peut citer les numéros déjà faits.` : 'Rends le plan entier, corrigé.'}

${FORMAT(c.guidage)}`
}

/** Les options de `claude` : pas d'outil, pas de réglage, pas de session, et un plafond. */
const argsDe = (modele = MODELE) => [
  '-p', '--model', modele, '--system-prompt', SYSTEME, '--tools', '', '--setting-sources', '',
  '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
  '--max-budget-usd', String(PLAFOND), '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands',
]

// ---------------------------------------------------------------------------
//  Ce qu'on accepte de lui
// ---------------------------------------------------------------------------

/**
 * L'objet JSON d'une réponse, même entouré de phrases ou de ```. S'il y en a
 * plusieurs, le dernier : il arrive que le modèle se corrige tout seul
 * (« Wait, I must keep to three questions », vu le 2026-12-31).
 */
function lireObjet(texte) {
  const t = String(texte || '').slice(0, 60_000), trouves = []
  for (let i = t.indexOf('{'); i >= 0; i = t.indexOf('{', i)) {
    let fond = 0, dansTexte = false, fin = -1
    for (let k = i; k < t.length; k++) {
      const c = t[k]
      if (dansTexte) { if (c === '\\') k++; else if (c === '"') dansTexte = false } else if (c === '"') dansTexte = true
      else if (c === '{') fond++
      else if (c === '}' && --fond === 0) { fin = k; break }
    }
    if (fin < 0) break
    const s = t.slice(i, fin + 1)
    for (const essai of [s, s.replace(/,\s*([}\]])/g, '$1')]) { // une virgule de trop, ça se pardonne
      try { trouves.push(JSON.parse(essai)); break } catch { /* on tente la version suivante */ }
    }
    i = fin + 1
  }
  return trouves.length ? trouves[trouves.length - 1] : null
}

function lireQuestions(texte) {
  const o = lireObjet(texte)
  if (!o) return { ok: false, raison: 'illisible' }
  if (typeof o.souci === 'string' && o.souci.trim() && !(Array.isArray(o.questions) && o.questions.length)) return { ok: false, raison: 'souci', souci: ligne(o.souci, 240) }
  if (!Array.isArray(o.questions)) return { ok: false, raison: 'illisible' }
  const questions = []
  for (const q of o.questions.slice(0, 3).map(objet)) {
    const question = ligne(q.question, 140), choix = []
    for (const c of Array.isArray(q.choix) ? q.choix : []) { const v = ligne(c, 60); if (v && !choix.some(x => sansAccent(x) === sansAccent(v))) choix.push(v) }
    if (question && choix.length >= 2) questions.push({ question, choix: choix.slice(0, 4), conseil: Number.isInteger(q.conseil) && q.conseil >= 0 && q.conseil < Math.min(4, choix.length) ? q.conseil : 0 })
  }
  return { ok: true, questions }
}

// « [remplir selon ta réponse] » : un trou que personne ne remplirait
const TROU = /\[[^\]\n]*\b(rempli|complet|complét|insér|inser|ajoute|colle|mets|selon|réponse|précis)[^\]\n]*\]/gi
// (\b ne connaît pas les accents : « Écris résumé.md » passerait à travers)
const FICHIER_VOULU = /(?<!\p{L})(cr[ée]e|[ée]cri|enregistre|fai[st]|pr[ée]pare|g[ée]n[èeé]r)[^.!?\n]{0,90}(?<![\p{L}\p{N}_-])[\p{L}\p{N}_-]+\.(html?|md|csv|txt|json|js|css|py)(?![\p{L}\p{N}])/iu
const TOI = /^(toi|moi|vous|(la )?personne|(l')?utilisat\w*)\b/ // mais pas un collègue nommé « Toile »
/** Ce que porte un collègue : un indice sur son métier. */
const PORTE = [[/cherch|enquet|trouv|web|internet|compar/, 'echarpe'], [/reli|verif|test|control|corrig/, 'lunettes'], [/cod|program|fabri|constru|develop|appli|page|site/, 'casque'], [/ecri|redig|mail|texte|raconte/, 'crayon'], [/organis|planif|budget|calcul|compt|decoup/, 'cravate']]
/** Une allure pour chacun : une couleur que personne n'a dans ce bureau. */
function habiller(equipe, prises = []) {
  const libres = Object.keys(J.TEINTES).filter(t => t !== 'craie' && !prises.includes(t))
  const fond = libres.length ? libres : Object.keys(J.TEINTES)
  equipe.forEach((c, i) => {
    if (!J.TEINTES[c.teinte]) { let h = 7; for (const x of c.nom) h = (h * 31 + x.codePointAt(0)) >>> 0; let k = h % fond.length; for (let n = 0; n < fond.length && equipe.slice(0, i).some(a => a.teinte === fond[k]); n++) k = (k + 1) % fond.length; c.teinte = fond[k] }
    if (!J.ACCESSOIRES.some(([a]) => a === c.accessoire)) { const t = sansAccent(c.mission); c.accessoire = (PORTE.find(([re, a]) => re.test(t) && !equipe.slice(0, i).some(b => b.accessoire === a)) || [0, 'rien'])[1] }
  })
  return equipe
}

/**
 * Relit un plan, d'où qu'il vienne (l'IA, ou la page après des changements).
 * contexte = { equipe : les collègues déjà là, faites : combien d'étapes précèdent, places }.
 */
function lirePlan(brut, { equipe = [], faites = 0, places = MAX_EQUIPE, teintes = [] } = {}) {
  const o = typeof brut === 'string' ? lireObjet(brut) : objet(brut)
  if (!o) return { ok: false, raison: 'illisible' }
  if (typeof o.souci === 'string' && o.souci.trim() && !Array.isArray(o.etapes)) return { ok: false, raison: 'souci', souci: ligne(o.souci, 240) }
  const connus = new Map(equipe.map(c => [sansAccent(c.nom), c.nom])), nouveaux = []
  for (const c of (Array.isArray(o.equipe) ? o.equipe : []).map(objet)) {
    const nom = ligne(c.nom, E.MAX_NOM), mission = ligne(c.mission, E.MAX_TEXTE).replace(/[.\s]+$/, ''), cle = sansAccent(nom)
    if (!nom || !mission || TOI.test(cle) || connus.has(cle)) continue
    const droit = ['ecrire', 'web'].includes(c.droit) ? c.droit : 'lire'
    connus.set(cle, nom)
    nouveaux.push({ nom, mission, critere: ligne(c.critere, E.MAX_TEXTE).replace(/[.\s]+$/, ''), droit, reflechit: c.reflechit === true, pourquoi: ligne(c.pourquoi, 120).replace(/[.\s]+$/, ''), teinte: c.teinte, accessoire: c.accessoire })
  }
  const etapes = []
  for (const e of (Array.isArray(o.etapes) ? o.etapes : []).slice(0, MAX_ETAPES).map(objet)) {
    const titre = ligne(e.titre, 80).replace(/[.\s]+$/, ''), quoi = ligne(e.quoi, 200), n = faites + etapes.length + 1
    if (!titre) continue
    const qui = TOI.test(sansAccent(e.qui)) ? 'toi' : connus.get(sansAccent(e.qui)) || (nouveaux[0] || equipe[0] || {}).nom || 'toi'
    let note = bloc(e.note, MAX_NOTE).replace(TROU, '(voir ma réponse jointe)')
    if (qui !== 'toi' && E.estFloue(note)) note = `${titre}. ${quoi}`.trim()
    // la note réclame un fichier à quelqu'un qui ne peut que lire : il lui faut ce droit (il est affiché)
    const c = nouveaux.find(x => x.nom === qui)
    if (c && c.droit === 'lire' && FICHIER_VOULU.test(note)) c.droit = 'ecrire'
    const avec = [...new Set((Array.isArray(e.avec) ? e.avec : []).filter(x => Number.isInteger(x) && x >= 1 && x < n))].sort((a, b) => a - b)
    etapes.push({ titre, qui, quoi, note, avec: avec.length || n === 1 ? avec : [n - 1] })
  }
  // un collègue sans rien à faire ne sert à rien : on ne l'embauche pas
  const utiles = nouveaux.filter(c => etapes.some(e => e.qui === c.nom)).slice(0, Math.max(0, Math.min(MAX_EQUIPE, places)))
  const vivants = new Set([...utiles.map(c => c.nom), ...equipe.map(c => c.nom)])
  if (!vivants.size || !etapes.length) return { ok: false, raison: 'illisible' }
  for (const e of etapes) if (e.qui !== 'toi' && !vivants.has(e.qui)) e.qui = (utiles[0] || equipe[0]).nom
  return { ok: true, plan: { bureau: ligne(o.bureau, 40), but: ligne(o.but, 220), equipe: habiller(utiles, teintes), etapes } }
}

/** Les titres déjà écrits dans un JSON encore incomplet : de quoi montrer que ça avance. */
function enRoute(texte) {
  const t = String(texte || ''), i = t.indexOf('"etapes"'), lire = (s, cle) => [...s.matchAll(new RegExp(`"${cle}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'g'))].map(m => { try { return ligne(JSON.parse(`"${m[1]}"`), 80) } catch { return '' } }).filter(Boolean)
  return { equipe: lire(i < 0 ? t : t.slice(0, i), 'nom').slice(0, MAX_EQUIPE), etapes: i < 0 ? [] : lire(t.slice(i), 'titre').slice(0, MAX_ETAPES) }
}

// ---------------------------------------------------------------------------
//  Sans Claude : un plan passe-partout, honnête sur ce qu'il est
// ---------------------------------------------------------------------------

/** Un nom de bureau tiré de l'idée : « Je veux créer une application pour… » donne « Application pour… ». */
function nomDepuis(idee) {
  const t = ligne(idee, MAX_IDEE).replace(/^(je (veux|voudrais|souhaite|cherche à|dois|vais)|j'aimerais( bien)?|il faut que je|mon idée,? c'est( de)?)\s+/i, '')
    .replace(/^(créer|faire|fabriquer|lancer|monter|organiser|préparer|écrire|réaliser|développer|construire|apprendre( à)?)\s+/i, '').replace(/^(une?|des|les?|la|mon|ma|mes)\s+/i, '').replace(/[.!?].*$/, '').replace(/ (en partant|au mois|avant|après|d'ici|pour (les|le|la|que)) .*$/i, '')
  let n = ''
  for (const mot of t.split(' ')) { if ((n + ' ' + mot).trim().length > 34) break; n = (n + ' ' + mot).trim() }
  n = (n || t.slice(0, 34)).replace(/\s+(pour|de|du|des|à|au|aux|avec|et|en|sur|qui|que|la|le|les|mon|ma|mes)$/i, '')
  return n ? n[0].toLocaleUpperCase('fr') + n.slice(1) : 'Mon projet'
}

/** Deux modèles de plan, choisis d'après les mots de l'idée. Aucun token. */
function secours(idee, contexte = {}) {
  const i = ligne(idee, MAX_IDEE).replace(/[.\s]+$/, ''), code = J.decorDe('', i) === 'code'
  const libre = nom => { const pris = new Set((contexte.equipe || []).map(c => sansAccent(c.nom))); let n = nom; for (let k = 2; pris.has(sansAccent(n)); k++) n = `${nom} ${k}`; return n }
  const m = libre(code ? 'Bâtisseur' : 'Jalon')
  const plan = code ? {
    but: 'Une première version qui marche, dans une page qui s\'ouvre d\'un double-clic.',
    equipe: [{ nom: m, mission: 'Créer et améliorer la page du projet', critere: 'La page s\'ouvre d\'un double-clic et fait ce qui est demandé', droit: 'ecrire', reflechit: true, pourquoi: 'Il fabrique la page, puis la corrige' }],
    etapes: [
      { titre: 'Dire ce que ça doit faire', qui: 'toi', quoi: 'Tu écris les trois choses que tu veux pouvoir faire avec.', note: 'Imagine que c\'est déjà fini : tu l\'ouvres, et tu fais quoi en premier ? Écris les trois choses les plus importantes, une par ligne.' },
      { titre: 'Créer une première version', qui: m, quoi: `${m} fabrique une page toute simple, qui fait déjà l'essentiel.`, note: `Mon projet : ${i}. Crée une seule page nommée projet.html, qui s'ouvre d'un double-clic, sans installation et sans internet. Elle fait les trois choses que j'ai écrites à l'étape 1, et rien de plus. Explique-moi en 5 lignes comment m'en servir.`, avec: [1] },
      { titre: 'L\'essayer pour de vrai', qui: 'toi', quoi: 'Tu ouvres la page et tu t\'en sers comme si elle était finie.', note: 'Ouvre la page et essaie chacune des trois choses. Écris ce qui marche, ce qui te gêne, et ce qui manque le plus.', avec: [2] },
      { titre: 'Corriger d\'après ton essai', qui: m, quoi: `${m} corrige ce que tu as remarqué.`, note: 'Corrige projet.html d\'après ma réponse à l\'étape 3, en gardant une seule page. Ne change pas ce qui marche. Donne-moi ensuite la liste des changements, en 5 lignes au plus.', avec: [2, 3] },
    ],
  } : {
    but: 'Savoir quoi faire, dans quel ordre, et avoir déjà fait le premier pas.',
    equipe: [{ nom: m, mission: 'Découper le projet en petites étapes et préparer chacune', critere: 'Chaque étape est faisable en une heure ou deux', droit: 'lire', reflechit: false, pourquoi: 'Il transforme ton idée en choses à faire' }],
    etapes: [
      { titre: 'Découper le projet', qui: m, quoi: `${m} liste les étapes, de la première à la dernière.`, note: `Mon projet : ${i}. Découpe-le en 5 à 7 petites étapes, dans l'ordre, dans un tableau : l'étape, ce qu'il faut pour la faire, et combien de temps elle prend. Dis-moi à la fin par laquelle commencer.` },
      { titre: 'Choisir par quoi commencer', qui: 'toi', quoi: 'Tu relis la liste et tu dis ce qui te va, ou pas.', note: 'Lis le tableau. Écris l\'étape par laquelle tu veux commencer, combien de temps tu as cette semaine, et ce que tu veux enlever.', avec: [1] },
      { titre: 'Préparer ce premier pas', qui: m, quoi: `${m} détaille ton premier pas, pour que tu n'aies plus qu'à le faire.`, note: 'D\'après ma réponse à l\'étape 2, prépare la première étape : une liste de 5 à 8 choses à faire, dans l\'ordre, chacune en une phrase, avec ce qu\'il me faut sous la main.', avec: [1, 2] },
      { titre: 'Le faire, et raconter', qui: 'toi', quoi: 'Tu fais ce premier pas, puis tu dis ce qui a coincé.', note: 'Suis la liste. Quand c\'est fait, ou quand tu bloques, écris ce qui a marché et ce qui a coincé.', avec: [3] },
      { titre: 'Ajuster la suite', qui: m, quoi: `${m} revoit les étapes qui restent, d'après ce que tu as vécu.`, note: 'D\'après ma réponse à l\'étape 4, revois les étapes qui restent dans un tableau à jour, et dis-moi quoi faire maintenant.', avec: [1, 4] },
    ],
  }
  return lirePlan({ ...plan, bureau: '' }, contexte)
}

module.exports = {
  secours, nomDepuis, MODELE, MAX_IDEE, MAX_ETAPES, MAX_EQUIPE, MAX_NOTE, PLAFOND, DELAI, GUIDAGES, SYSTEME,
  consigneQuestions, consignePlan, consigneReprise, argsDe, lireObjet, lireQuestions, lirePlan, enRoute, habiller, bloc,
}
