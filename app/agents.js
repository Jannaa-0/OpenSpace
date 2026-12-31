// OpenSpace — transforme l'entretien d'embauche en fiche d'agent Claude Code.
// Utilisé UNIQUEMENT par le processus principal : la page n'écrit jamais.
//
// Le fichier produit : <dossier du chantier>/.claude/agents/<nom>.md, avec
// l'en-tête que Claude Code lit (name, description, tools, model).
//
// Règles :
//  - les réponses de la page sont revalidées ici
//  - le bureau doit exister vraiment (il est relu dans .openspace.json)
//  - aucun chemin ne sort du dossier OpenSpace
//  - un agent existant n'est JAMAIS écrasé (création exclusive)
//  - jamais de ligne tools vide : sans elle, un agent hérite de TOUS les outils
//  - un collègue « passerelle » délègue à une autre IA (Antigravity, Codex)
//    par sa porte officielle, puis revérifie ; seulement si cette IA est
//    installée ET acceptée par l'utilisateur (voir connecteurs.js)
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const E = require('./embauche-donnees')
const { dansRacine } = require('./arborescence')

const DOSSIER_AGENTS = path.join('.claude', 'agents')
const REPERE_NOM = /<!-- openspace:nom=(.*?) -->/
const REPERE_IA = /<!-- openspace:ia=([a-z]+) -->/

// ---------------------------------------------------------------------------
//  Nettoyage
// ---------------------------------------------------------------------------

function ligne(v, max) {
  return String(typeof v === 'string' ? v : '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/<!--|-->/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

const parmi = (liste, v) => liste.some(([cle]) => cle === v) ? v : ''
const cochees = (liste, v) =>
  Array.isArray(v) ? liste.map(([cle]) => cle).filter(cle => v.includes(cle)) : []

/** Le nom de fichier : minuscules et tirets, comme Claude Code l'attend. */
function slug(nom) {
  const s = String(nom || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')
  return s || 'collegue'
}

function normaliser(brut) {
  const r = brut && typeof brut === 'object' ? brut : {}
  const interdits = cochees(E.INTERDITS, r.interdits)
  let acces = cochees(E.ACCES, r.acces)
  if (!acces.length) acces = ['lire'] // le minimum, jamais « tout »
  return {
    zone: typeof r.zone === 'string' ? r.zone : '',
    repetition: ligne(r.repetition, E.MAX_TEXTE),
    frequence: parmi(E.FREQUENCES, r.frequence),
    mission: ligne(r.mission, E.MAX_TEXTE).replace(/[.!]+$/, ''),
    interdits,
    interditAutre: interdits.includes('autre') ? ligne(r.interditAutre, E.MAX_AUTRE) : '',
    critere: ligne(r.critere, E.MAX_TEXTE),
    niveau: parmi(E.NIVEAUX, r.niveau) || 'executer',
    acces,
    nom: ligne(r.nom, E.MAX_NOM),
    executant: parmi(E.EXECUTANTS, r.executant) || 'claude',
  }
}

// ---------------------------------------------------------------------------
//  La fiche
// ---------------------------------------------------------------------------

/** Les outils réels, déduits des cases. Lire est inclus dès qu'on écrit. */
function outilsDe(acces) {
  const o = []
  if (acces.includes('lire') || acces.includes('ecrire')) o.push('Read', 'Glob', 'Grep')
  if (acces.includes('ecrire')) o.push('Write', 'Edit')
  if (acces.includes('web')) o.push('WebSearch', 'WebFetch')
  return o.length ? o : ['Read']
}

const MODELE = { executer: 'haiku', reflechir: 'sonnet' }

const PHRASE_FREQUENCE = {
  jour: 'tous les jours', semaine: 'chaque semaine', mois: 'chaque mois', rare: 'de temps en temps',
}

const PHRASE_INTERDIT = {
  inventer: 'N\'invente jamais une information : si tu ne sais pas, dis-le.',
  faireAPlace: 'Ne fais pas le travail à la place de la personne : guide-la, explique, et laisse-la faire.',
  fichiers: 'Ne crée, ne modifie et ne supprime aucun fichier sans avoir demandé d\'abord.',
}

// Le collègue passerelle : Claude (Haiku) rédige la consigne, lance la
// passerelle, puis relit. Il n'a besoin que d'un terminal et de la lecture.
// Le terminal dépend du système : PowerShell sous Windows, Bash sur Mac/Linux.
const TERMINAUX = {
  win32: {
    outil: 'PowerShell',
    lancer: x => '& "' + x + '"',
    regle: '(consigne entre apostrophes, chaque apostrophe intérieure doublée)',
  },
  autre: {
    outil: 'Bash',
    lancer: x => '"' + x + '"',
    regle: "(consigne entre apostrophes ; une apostrophe intérieure s'écrit '\\'')",
  },
}
const terminal = systeme => TERMINAUX[systeme === 'win32' ? 'win32' : 'autre']
const outilsPasserelle = systeme => [terminal(systeme).outil, 'Read', 'Glob', 'Grep']

const NOM_IA = { antigravity: 'Antigravity', codex: 'Codex' }
// Codex avec --json : une ligne JSON par étape (doc OpenAI « Non-interactive
// mode », lue le 2026-12-16). Sans --json, on ne saurait pas ce qu'il consomme.
const LECTURE_CODEX = [
  '   La commande affiche une ligne JSON par étape. Sa réponse est le champ `text` de la ligne `"type":"agent_message"`.',
  '   ⚠️ S\'il n\'y a pas de ligne `"type":"turn.completed"`, ou s\'il y a une ligne `"type":"turn.failed"` ou `"type":"error"`, considère que ce n\'est PAS fait.',
]
// Sans elle, il répond « c'est fait et vérifié » sans montrer le résultat (vu le 2026-12-16).
const REGLE_RENDU = '- Dans ta réponse finale, donne le résultat LUI-MÊME (le texte rendu, ou la liste des fichiers créés), pas seulement que c\'est fait.'

/**
 * Comment déléguer, selon l'IA et la porte trouvée sur le PC.
 * info = { mode: 'officiel' | 'perso', chemin } — fourni par le processus
 * principal, jamais par la page.
 */
/**
 * La commande d'une passerelle, PAR SON NOM (jamais par son chemin) : OpenSpace
 * ajoute son dossier au PATH du collègue, et Claude Code n'autorise QUE ces
 * commandes-là (vérifié le 2026-12-16 : une règle sur un chemin entre
 * guillemets avec « & » ne marche pas, « PowerShell(agy -p *) » si).
 * Bonus : la fiche ne contient plus le chemin du PC, elle marche ailleurs.
 */
function commandePasserelle(cle, info) {
  const systeme = info.systeme || process.platform
  const outil = terminal(systeme).outil
  const P = systeme === 'win32' ? path.win32 : path.posix // le chemin se découpe selon SON système
  const perso = cle === 'antigravity' && info.mode === 'perso'
  const nom = perso ? P.basename(info.chemin) : cle === 'antigravity' ? 'agy' : cle
  const motifs = perso ? [nom + ' new *', nom + ' send *']
    : cle === 'antigravity' ? [nom + ' -p *']
    : cle === 'codex' ? [nom + ' exec *'] : []
  return { nom, dossier: P.dirname(info.chemin), regles: motifs.map(m => `${outil}(${m})`) }
}

function sectionPasserelle(cle, info) {
  const ia = NOM_IA[cle] || cle
  const t = terminal(info.systeme || process.platform)
  const x = commandePasserelle(cle, info).nom
  const REGLE_APOSTROPHES = t.regle
  const debut = [
    `## Comment tu travailles : tu délègues à ${ia}`,
    `Tu ne fais pas le travail toi-même : tu le confies à ${ia}, puis tu vérifies.`,
    `1. Rédige une consigne précise et complète pour ${ia} : la mission, tes limites ci-dessus, le critère « bien fait », et les chemins ABSOLUS des fichiers d'entrée et de sortie.`,
  ]
  const fin = [
    `- Revérifie TOUJOURS ce que ${ia} rend (ouvre le fichier, relis-le, contrôle le critère) avant de dire que c'est fait.`,
    REGLE_RENDU,
    `- N'utilise jamais ${t.outil} pour autre chose que les commandes ci-dessus.`,
    '',
  ]
  if (cle === 'antigravity' && info.mode === 'officiel') {
    return [...debut,
      `2. Lance-la avec cette commande ${t.outil}, et aucune autre ${REGLE_APOSTROPHES} :`,
      '   `' + x + ' -p \'ta consigne\' --output-format json`',
      '3. La commande rend un objet JSON : lis `status` et `response`.',
      '   ⚠️ Une action refusée faute d\'autorisation ne fait PAS échouer la commande : si `status` n\'est pas `SUCCESS`, ou si `response` est vide, considère que ce n\'est PAS fait.',
      '   Si la réponse parle d\'« authentication required », demande à la personne de lancer une fois `agy login` dans un terminal.',
      '4. Pour corriger, reste dans la même conversation :',
      '   `' + x + ' -p \'correction\' --conversation <conversation_id> --output-format json`',
      ...fin]
  }
  if (cle === 'antigravity') { // passerelle personnelle (agy.ps1)
    return [...debut,
      `2. Lance-la avec cette commande ${t.outil}, et aucune autre ${REGLE_APOSTROPHES} :`,
      '   `' + x + ' new \'ta consigne\'`',
      '3. La commande attend la fin et affiche le rapport (bloc STATUT / FICHIERS / NOTE).',
      '   Si elle dit qu\'Antigravity n\'est pas lancé, demande à la personne de l\'ouvrir, puis réessaie.',
      '4. Pour corriger : `' + x + ' send <conversationId> \'correction\'`',
      ...fin]
  }
  if (cle === 'codex') {
    return [...debut,
      `2. Lance-la avec cette commande ${t.outil}, et aucune autre ${REGLE_APOSTROPHES} :`,
      '   `' + x + ' exec --json --skip-git-repo-check \'ta consigne\'`',
      '3. Codex travaille en LECTURE SEULE : il rend sa réponse en texte et ne modifie aucun fichier.',
      ...LECTURE_CODEX,
      '   S\'il refuse faute de connexion, demande à la personne de se connecter à Codex une fois.',
      ...fin]
  }
  return [...debut, ...fin]
}

/** Une chaîne YAML entre guillemets, sans surprise. */
const yaml = s => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'

function contenu(p, piece, prenom, info) {
  const passerelle = p.executant !== 'claude'
  const qui = prenom || 'la personne'
  const description = `${p.mission}.` + (p.repetition ? ` À utiliser quand ${qui} veut : ${p.repetition}` : '')
  const limites = p.interdits.filter(i => i !== 'autre').map(i => `- ${PHRASE_INTERDIT[i]}`)
  if (p.interditAutre) limites.push(`- Ne fais jamais ceci : ${p.interditAutre}.`)
  if (!limites.length) limites.push('- Reste dans ta mission : pour tout le reste, renvoie vers Claude.')

  return [
    '---',
    `name: ${slug(p.nom)}`,
    `description: ${yaml(description)}`,
    `tools: ${(passerelle ? outilsPasserelle(info && info.systeme || process.platform) : outilsDe(p.acces)).join(', ')}`,
    `model: ${passerelle ? 'haiku' : MODELE[p.niveau]}`,
    '---',
    '',
    `Tu es ${p.nom || 'un collègue'}, un petit assistant dans l'open space de ${qui}. Ton bureau : « ${piece.nom} ».`,
    '',
    '## Ta mission',
    `${p.mission}.`,
    '',
    ...(p.repetition ? [
      '## Pourquoi tu existes',
      `${qui} refait ceci ${PHRASE_FREQUENCE[p.frequence] || 'régulièrement'} : ${p.repetition}.`,
      '',
    ] : []),
    '## Ce que tu ne fais jamais',
    ...limites,
    '',
    '## C\'est bien fait quand',
    p.critere || 'La personne dit que ça lui convient.',
    '',
    ...(passerelle ? sectionPasserelle(p.executant, info) : []),
    '## Ta façon de travailler',
    '- Réponds en français, simplement, sans jargon non expliqué.',
    `- Quand tu t'adresses à ${qui}, tutoie. (Un texte écrit pour quelqu'un d'autre garde le ton demandé.)`,
    '- Si la demande sort de ta mission, dis-le et arrête-toi.',
    '',
    `<!-- openspace:nom=${p.nom || 'Collègue'} -->`,
    ...(passerelle ? [`<!-- openspace:ia=${p.executant} -->`] : []),
    '',
  ].join('\n')
}

// ---------------------------------------------------------------------------
//  Le plan, puis l'écriture
// ---------------------------------------------------------------------------

/** Ce qui SERAIT écrit. Ne touche pas au disque, sauf pour savoir si ça existe. */
function planifier(racine, etat, brut, passerelles = {}) {
  const p = normaliser(brut)
  // une passerelle absente du PC : on refuse plutôt que d'écrire une fiche qui ne marchera pas
  if (p.executant !== 'claude' && !passerelles[p.executant]) return { ok: false, raison: 'passerelle' }
  if (p.executant !== 'claude') { p.niveau = 'executer'; p.acces = ['lire'] }
  const piece = (etat && Array.isArray(etat.pieces) ? etat.pieces : []).find(x => x.cle === p.zone)
  if (!piece) return { ok: false, raison: 'zone' }
  const chemin = path.join(piece.dossier, DOSSIER_AGENTS, slug(p.nom) + '.md')
  const cible = dansRacine(racine, chemin)
  return {
    ok: true,
    poste: p,
    chemin,
    cible,
    existe: fs.existsSync(cible),
    contenu: contenu(p, piece, etat.prenom, passerelles[p.executant]),
  }
}

/** Écrit la fiche. Ne remplace jamais un agent existant. */
function embaucher(racine, etat, brut, passerelles = {}) {
  const plan = planifier(racine, etat, brut, passerelles)
  if (!plan.ok) return plan
  if (plan.existe) return { ok: false, raison: 'existe', chemin: plan.chemin }
  fs.mkdirSync(path.dirname(plan.cible), { recursive: true })
  try {
    fs.writeFileSync(plan.cible, plan.contenu, { encoding: 'utf8', flag: 'wx' })
  } catch (erreur) {
    if (erreur.code === 'EEXIST') return { ok: false, raison: 'existe', chemin: plan.chemin }
    throw erreur
  }
  return { ok: true, chemin: plan.chemin, nom: plan.poste.nom, zone: plan.poste.zone }
}

/** L'équipe réelle : les fiches présentes sur le disque, bureau par bureau. */
function lireEquipe(racine, etat) {
  const equipe = []
  for (const piece of (etat && Array.isArray(etat.pieces) ? etat.pieces : [])) {
    let fichiers = []
    try {
      fichiers = fs.readdirSync(dansRacine(racine, path.join(piece.dossier, DOSSIER_AGENTS)))
    } catch { continue }
    for (const f of fichiers.filter(f => f.endsWith('.md')).sort()) {
      let texte = ''
      try { texte = fs.readFileSync(dansRacine(racine, path.join(piece.dossier, DOSSIER_AGENTS, f)), 'utf8') } catch { continue }
      const nom = (texte.match(REPERE_NOM) || [])[1] || (texte.match(/^name:\s*(.+)$/m) || [])[1] || f.slice(0, -3)
      const modele = (texte.match(/^model:\s*(\S+)/m) || [])[1] || ''
      const ia = (texte.match(REPERE_IA) || [])[1] || 'claude'
      const mission = (texte.match(/^## Ta mission\s*\n+([^\n#][^\n]*)/m) || [])[1] || ''
      const critere = (texte.match(/^## C'est bien fait quand\s*\n+([^\n#][^\n]*)/m) || [])[1] || ''
      const outils = (texte.match(/^tools:\s*(.+)$/m) || [])[1] || ''
      equipe.push({
        zone: piece.cle, nom: ligne(nom, E.MAX_NOM), modele, ia,
        fichier: f.slice(0, -3),                       // ce que --agent attend
        mission: ligne(mission, E.MAX_TEXTE),
        critere: ligne(critere, E.MAX_TEXTE),
        ecrit: /\b(Write|Edit)\b/.test(outils),         // peut-il créer des fichiers ?
        web: /\bWeb(Search|Fetch)\b/.test(outils),      // peut-il chercher sur internet ?
      })
    }
  }
  return equipe
}

module.exports = {
  normaliser, slug, outilsDe, planifier, embaucher, lireEquipe, contenu,
  ligne, yaml, DOSSIER_AGENTS, PHRASE_INTERDIT, REPERE_NOM, commandePasserelle, NOM_IA, REGLE_RENDU, LECTURE_CODEX,
}
