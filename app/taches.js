// OpenSpace — confier une tâche à un collègue, et voir ce qu'elle a coûté.
// Utilisé UNIQUEMENT par le processus principal.
//
// Principe : l'économie du jeu est l'économie réelle. Chaque tâche passe par
// le vrai Claude Code (`claude -p --agent <collègue>`), dans le dossier du
// chantier du collègue, avec un PLAFOND de dépense (--max-budget-usd). Claude
// renvoie sa consommation : on la montre, et on la garde dans un carnet.
//
// Vérifié le 2026-12-16 (claude 2.1.326) : `--agent`, `--max-budget-usd`,
// `--permission-mode`, sortie JSON avec `usage`, `total_cost_usd`
// (costBasis "list" = PRIX API : un abonné ne paie pas la tâche, elle use
// son quota), `permission_denials`, `num_turns`, `duration_ms`.
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { dansRacine } = require('./arborescence')
const E = require('./embauche-donnees')
const A = require('./agents')
const { ecrirePrudemment, lireJson } = require('./maison')

// Plafond par tâche, en dollars au prix API (≈ ce qu'un utilisateur API paierait)
const PLAFOND = { haiku: 0.10, sonnet: 0.50 }
// Chaque recherche sur internet se compte en plus (mesuré : 0,05 $ pour quatre recherches avec Haiku)
const plafondDe = (modele, web) => web ? Math.max(PLAFOND[modele], 0.20) : PLAFOND[modele]
const modeleDe = c => (c.ia || 'claude') === 'claude' && c.modele === 'sonnet' ? 'sonnet' : 'haiku' // une passerelle : toujours Haiku
const webDe = c => (c.ia || 'claude') === 'claude' && Boolean(c.web)
const plafondDuCollegue = c => plafondDe(modeleDe(c), webDe(c))
/**
 * Les sites dont la personne a écrit l'adresse. Un collègue cherche partout, mais
 * n'ouvre que ceux-là : une page piégée ne peut donc pas lui faire porter ailleurs
 * ce qu'il a lu dans le dossier. Jamais une machine du réseau de la maison.
 */
const sitesCites = t => [...new Set((String(t || '').match(/\bhttps?:\/\/[^\s<>"'«»()]+/gi) || []).map(u => { try { return new URL(u.replace(/[.,;:!?…]+$/, '')).hostname } catch { return '' } }).filter(h => /^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(h) && !/\.(local|lan|home|internal|localhost)$/.test(h)))].slice(0, 6)
const MAX_DEMANDE = 2000
const MAX_REPONSE = 60_000 // la note est gardée en entier
const DELAI_MAX = 10 * 60 * 1000 // 10 minutes, puis on arrête
const FICHIER_CARNET = '.openspace-carnet.json'
const MAX_CARNET = 500

// ---------------------------------------------------------------------------
//  Avant : la demande et le plan
// ---------------------------------------------------------------------------

/** Une demande utilisable ? Mêmes règles que l'embauche : le flou est refusé, sans IA. */
function verifierDemande(demande, suite = false) {
  const t = String(demande || '').trim()
  if (!t) return { ok: false, raison: 'vide' }
  if (t.length > MAX_DEMANDE) return { ok: false, raison: 'longue' }
  // une suite s'appuie sur la note d'avant : « plus court » y est très clair
  if (!suite && E.estFloue(t)) return { ok: false, raison: 'floue' }
  return { ok: true, texte: t }
}

/**
 * Le plan d'une tâche : quel collègue, dans quel dossier, avec quel plafond.
 * `equipe` vient de agents.lireEquipe (relue sur le disque, jamais de la page).
 */
function preparer(racine, etat, equipe, { zone, fichier, demande, suite = false } = {}, passerelles = {}) {
  const c = (equipe || []).find(x => x.zone === zone && x.fichier === fichier)
  if (!c) return { ok: false, raison: 'collegue' }
  const ia = c.ia || 'claude'
  // un collègue passerelle : seulement si son IA est sur le PC ET activée (« Mes IA »)
  if (ia !== 'claude' && !passerelles[ia]) return { ok: false, raison: 'passerelle' }
  const piece = (etat && etat.pieces || []).find(p => p.cle === zone)
  if (!piece) return { ok: false, raison: 'collegue' }
  const d = verifierDemande(demande, suite)
  if (!d.ok) return d
  const modele = modeleDe(c), web = webDe(c)
  return {
    ok: true,
    plan: {
      zone, fichier: c.fichier, nom: c.nom, modele, ia,
      plafond: plafondDuCollegue(c), ecrit: ia === 'claude' && Boolean(c.ecrit), web, sites: web ? sitesCites(d.texte) : [],
      dossier: dansRacine(racine, piece.dossier),
      ...(ia !== 'claude' ? { passerelle: A.commandePasserelle(ia, passerelles[ia]) } : {}),
    },
    demande: d.texte,
  }
}

/** Les options de `claude`. Le collègue n'écrit que dans le dossier de son chantier. */
function argsDe(plan) {
  const p = plan.passerelle
  // Ce qui est permis d'avance. Une passerelle n'a le droit de lancer QUE sa commande (« agy -p … »).
  // Internet : seulement si sa fiche le dit. Sans ça, Claude Code demande, personne ne répond, et c'est non.
  const sites = (plan.web && plan.sites) || []
  const permis = [...(p ? p.regles : []), ...(plan.web ? ['WebSearch', ...sites.map(s => `WebFetch(domain:${s})`)] : [])]
  return [
    '-p', '--agent', plan.fichier,
    // le flux complet : on suit le travail en direct (et ce que consomme une autre IA)
    '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    '--max-budget-usd', String(plan.plafond),
    '--strict-mcp-config',          // sans les serveurs MCP de l'utilisateur (des dizaines de milliers de tokens)
    '--no-session-persistence',
    '--disable-slash-commands',
    // « acceptEdits » : il peut créer/modifier des fichiers, mais Claude Code
    // l'enferme dans le dossier de travail (le chantier). Sinon : rien sans demander,
    // et comme personne ne peut répondre, toute action risquée est refusée.
    '--permission-mode', plan.ecrit ? 'acceptEdits' : 'default',
    ...(plan.modeleForce ? ['--model', plan.modeleForce] : []), // le labo compare Haiku et Sonnet
    ...(permis.length ? ['--allowedTools', ...permis] : []),
    ...(plan.web && !sites.length ? ['--disallowedTools', 'WebFetch'] : []), // rien à ouvrir : il n'essaie même pas
  ]
}

// ---------------------------------------------------------------------------
//  Pendant : lancer, et repérer les fichiers créés
// ---------------------------------------------------------------------------

const IGNORES = new Set(['.claude', '.git', 'node_modules'])

/** Une photo du dossier : chemin relatif → date de modification. */
function photo(dossier, { lire = fs.readdirSync, stat = fs.statSync } = {}, base = dossier, profondeur = 0, acc = new Map()) {
  if (profondeur > 4 || acc.size > 2000) return acc
  let noms = []
  try { noms = lire(dossier) } catch { return acc }
  for (const n of noms) {
    if (IGNORES.has(n) || n.startsWith('.openspace') || (!profondeur && n.normalize('NFC') === 'Étapes')) continue // « Étapes » : c'est OpenSpace qui y range
    const f = path.join(dossier, n)
    let s
    try { s = stat(f) } catch { continue }
    if (s.isDirectory()) photo(f, { lire, stat }, base, profondeur + 1, acc)
    else acc.set(path.relative(base, f), s.mtimeMs)
  }
  return acc
}

/** Ce qui est nouveau ou a changé entre deux photos. */
function changements(avant, apres) {
  return [...apres].filter(([f, t]) => !avant.has(f) || avant.get(f) !== t).map(([f]) => f).sort()
}

/** Les fichiers qu'une note nomme : « Crée budget.html » donne ['budget.html']. */
const NOMMES = /[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*\.(?:html?|md|csv|txt|json|js|css|py|svg|xml|sql)(?![\p{L}\p{N}])/giu
const fichiersNommes = t => [...new Set((String(t || '').match(NOMMES) || []))].slice(0, 6)
/** Parmi ceux-là, ceux qui ne sont nulle part dans le dossier une fois le travail rendu. */
function manquants(demande, apres) {
  const la = new Set([...apres.keys()].map(f => path.basename(f).normalize('NFC').toLowerCase()))
  return fichiersNommes(demande).filter(f => !la.has(f.normalize('NFC').toLowerCase()))
}

/** Le vrai nom d'un dossier : sous Windows, une forme abrégée (NOMDOS~1) fait refuser toute écriture à Claude Code. */
function vraiChemin(d) { try { return fs.realpathSync.native(d) } catch { return d } }

/** Arrête un programme ET ceux qu'il a lancés (sous Windows, kill() n'arrête que le premier). */
function tuer(enfant, { systeme = process.platform, lancerProcessus = spawn } = {}) {
  if (systeme === 'win32' && enfant.pid) {
    lancerProcessus('taskkill', ['/PID', String(enfant.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => enfant.kill())
  } else enfant.kill()
}

/**
 * Lance la tâche. La demande passe par l'entrée standard, jamais par la ligne de commande.
 * surEvenement(e) reçoit chaque ligne du flux, dès qu'elle arrive.
 * surDepart(arreter) donne de quoi interrompre le travail.
 */
function lancer(cheminClaude, plan, demande, { lancerProcessus = spawn, delai = DELAI_MAX, surEvenement, surDepart } = {}) {
  return new Promise(resolve => {
    const debut = Date.now()
    const env = { ...process.env }
    if (plan.passerelle) { // l'autre IA, trouvée par son nom : son dossier passe en tête du PATH
      const cle = Object.keys(env).find(k => k.toUpperCase() === 'PATH') || 'PATH'
      env[cle] = plan.passerelle.dossier + path.delimiter + (env[cle] || '')
    }
    const enfant = lancerProcessus(cheminClaude, plan.args || argsDe(plan), { // (Clawd a ses propres options : voir chef.js)
      windowsHide: true, cwd: vraiChemin(plan.dossier), env })
    let erreurs = '', reste = '', fini = false
    const lignes = [] // sans les miettes de texte (stream_event) : elles ne servent qu'au direct
    const recevoir = l => {
      if (!l.trim()) return
      let e = null
      try { e = JSON.parse(l) } catch { /* pas du JSON : gardé tel quel, pour comprendre une panne */ }
      if (!e || e.type !== 'stream_event') lignes.push(l)
      if (e && surEvenement && !fini) { try { surEvenement(e) } catch { /* l'affichage ne casse jamais la tâche */ } }
    }
    const terminer = r => {
      if (fini) return
      if (reste) recevoir(reste)
      fini = true
      clearTimeout(minuterie)
      resolve({ ...r, sortie: lignes.join('\n'), erreurs, duree: Date.now() - debut })
    }
    const arreter = raison => { if (!fini) { terminer({ code: -1, ...raison }); tuer(enfant) } }
    const minuterie = setTimeout(() => arreter({ arretee: true }), delai)
    // par caractères entiers : un « é » peut arriver coupé en deux morceaux
    if (enfant.stdout.setEncoding) enfant.stdout.setEncoding('utf8')
    enfant.stdout.on('data', d => {
      const morceaux = (reste + d).split('\n')
      reste = morceaux.pop()
      morceaux.forEach(recevoir)
    })
    enfant.stderr.on('data', d => { erreurs += d })
    if (enfant.stdin.on) enfant.stdin.on('error', () => { /* le programme s'est arrêté avant de tout lire */ })
    enfant.on('error', () => terminer({ code: -1, absent: true }))
    enfant.on('close', code => terminer({ code }))
    enfant.stdin.end(demande)
    if (surDepart) surDepart(() => arreter({ interrompue: true }))
  })
}

// Ce que fait le collègue, dit simplement. Le nom du fichier, jamais le chemin.
const nomDe = f => String(f || '').split(/[\\/]/).pop().slice(0, 60)
const GESTES = {
  Read: i => `lit ${nomDe(i.file_path) || 'un fichier'}`,
  Write: i => `écrit ${nomDe(i.file_path) || 'un fichier'}`,
  Edit: i => `corrige ${nomDe(i.file_path) || 'un fichier'}`,
  Glob: () => 'fouille dans ses tiroirs',
  Grep: () => 'cherche dans ses papiers',
  WebSearch: i => i.query ? `cherche « ${String(i.query).slice(0, 50)} »` : 'cherche sur internet',
  WebFetch: () => 'lit une page web',
  PowerShell: () => 'passe chez un voisin',
  Bash: () => 'passe chez un voisin',
}

/** Un événement du flux → ce que la page montre en direct, ou null. */
function direct(e) {
  if (!e || typeof e !== 'object') return null
  if (e.type === 'assistant' && e.message && Array.isArray(e.message.content)) {
    const o = e.message.content.find(b => b && b.type === 'tool_use')
    return o ? { type: 'geste', texte: (GESTES[o.name] || (() => 'travaille'))(o.input || {}) } : null
  }
  if (e.type === 'stream_event' && e.event) {
    const v = e.event
    if (v.type === 'content_block_start' && v.content_block && v.content_block.type === 'thinking') return { type: 'geste', texte: 'réfléchit' }
    if (v.type === 'content_block_start' && v.content_block && v.content_block.type === 'text') return { type: 'debut' }
    if (v.type === 'content_block_delta' && v.delta && v.delta.type === 'text_delta') return { type: 'texte', texte: String(v.delta.text || '') }
  }
  return null
}

/** L'usage du forfait Claude, si Claude Code l'annonce (vu le 2026-12-29, claude 2.1.326). */
function quota(e) {
  const f = e && e.type === 'rate_limit_event' && e.rate_limit_info && e.rate_limit_info.unifiedWindows
  if (!f || !f.five_hour || typeof f.five_hour.utilization !== 'number') return null
  return {
    session: f.five_hour.utilization,
    semaine: f.seven_day && typeof f.seven_day.utilization === 'number' ? f.seven_day.utilization : null,
    retour: Number(f.five_hour.resetsAt) || 0,
  }
}

/** Répondre à un collègue : il ne se souvient de rien, on lui redonne l'échange d'avant. */
function avecSuite(precedente, demande) {
  if (!precedente) return demande
  return [
    'Voici notre échange précédent, pour que tu t\'en souviennes.',
    '--- Ma demande ---', String(precedente.demande || '').slice(0, MAX_DEMANDE),
    '--- Ta réponse ---', String(precedente.reponse || '').slice(0, 8000),
    '--- Fin de l\'échange ---', '',
    'Ma nouvelle demande, à partir de ta réponse :', demande,
  ].join('\n')
}

// ---------------------------------------------------------------------------
//  Après : le bilan
// ---------------------------------------------------------------------------

/** Le texte d'un résultat d'outil (chaîne, ou liste de blocs). */
const texteOutil = c => typeof c === 'string' ? c
  : Array.isArray(c) ? c.map(b => (b && typeof b.text === 'string') ? b.text : '').join('\n') : ''

/**
 * Ce que l'autre IA a consommé, lu dans ce que la commande a affiché :
 * Antigravity rend « "usage":{…"total_tokens":N} » (vérifié le 2026-12-16),
 * Codex affiche « tokens used N » (d'après sa doc, non vérifié ici).
 */
function usageAutreIA(evenements) {
  let jetons = 0, appels = 0
  for (const e of evenements) {
    const contenu = e && e.type === 'user' && e.message && Array.isArray(e.message.content) ? e.message.content : []
    for (const b of contenu) {
      if (!b || b.type !== 'tool_result') continue
      const s = texteOutil(b.content)
      for (const m of s.matchAll(/"total_tokens"\s*:\s*(\d+)/g)) { jetons += Number(m[1]); appels++ }
      // Codex (--json) : une ligne « turn.completed » par tour, avec son usage.
      // On additionne entrée + sortie. input_tokens semble comprendre déjà
      // cached_input_tokens (24 763 dont 24 448 dans l'exemple d'OpenAI) ; la doc
      // ne le dit pas noir sur blanc.
      for (const m of s.matchAll(/"type"\s*:\s*"turn\.completed"[^\n]*/g)) {
        const n = k => Number((m[0].match(new RegExp('"' + k + '"\\s*:\\s*(\\d+)')) || [])[1] || 0)
        const t = n('input_tokens') + n('output_tokens')
        if (t) { jetons += t; appels++ }
      }
    }
  }
  return appels ? { jetons, appels } : null
}

/** Les tokens déjà consommés par une tâche sans bilan final (arrêtée, coupée). Un minimum, pas un total exact. */
function consommeEnRoute(sortie) {
  const parMessage = new Map() // un même message revient plusieurs fois : on garde son dernier état
  for (const l of String(sortie || '').split('\n')) {
    let e
    try { e = JSON.parse(l) } catch { continue }
    if (e && e.type === 'assistant' && e.message && e.message.usage) parMessage.set(e.message.id, e.message.usage)
  }
  let lu = 0, ecrit = 0, relu = 0
  for (const u of parMessage.values()) {
    relu += u.cache_read_input_tokens || 0
    lu += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0)
    ecrit += u.output_tokens || 0
  }
  return { jetons: lu + ecrit, lu, ecrit, relu }
}

/** Ce qu'on retient de la réponse de Claude (JSON, ou flux JSON pour une passerelle). */
function lireResultat(brut, { passerelle = true } = {}) {
  let j = null, autre = null
  try { j = JSON.parse(brut.sortie) } catch { /* plusieurs lignes : un flux */ }
  if (!j || (j.type && j.type !== 'result')) { // un travail arrêté très tôt peut n'avoir laissé qu'une ligne
    j = null
    // le flux : une ligne JSON par événement ; le dernier « result » fait le bilan
    const ev = String(brut.sortie || '').split(/\r?\n/).map(l => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
    j = [...ev].reverse().find(e => e.type === 'result') || null
    // un fichier lu peut contenir « total_tokens » : on ne compte une autre IA que s'il y en a une
    autre = passerelle ? usageAutreIA(ev) : null
  }
  if (!j) {
    // arrêté en route : pas de bilan. On additionne ce que chaque message a déjà consommé.
    const c = consommeEnRoute(brut.sortie)
    return {
      ok: false, raison: brut.absent ? 'absent' : brut.interrompue ? 'arret' : brut.arretee ? 'delai' : 'illisible',
      texte: '', ...c, coutUSD: 0, duree: brut.duree || 0, tours: 0, refus: [], autre: null,
    }
  }
  const u = j.usage || {}
  // « lu » : tout ce que Claude a dû lire (sa fiche, ses consignes, les fichiers…),
  // dont « relu » : ce qu'il a retrouvé dans sa mémoire de la tâche d'avant (moins cher).
  const relu = u.cache_read_input_tokens || 0
  const lu = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + relu
  const ecrit = u.output_tokens || 0
  const jetons = lu + ecrit
  const refus = [...new Set((j.permission_denials || []).map(d => String(d.tool_name || d.toolName || 'outil')))]
  const plafond = /budget/i.test(String(j.subtype || '') + String(j.terminal_reason || ''))
  return {
    ok: !j.is_error,
    raison: j.is_error ? (plafond ? 'plafond' : 'erreur') : '',
    texte: String(j.result || '').slice(0, MAX_REPONSE),
    jetons, lu, ecrit, relu,
    coutUSD: Number(j.total_cost_usd) || 0,
    duree: Number(j.duration_ms) || brut.duree || 0,
    tours: Number(j.num_turns) || 0,
    refus,
    autre,
  }
}

// ---------------------------------------------------------------------------
//  Le carnet : toutes les tâches, gardées sur le PC (jamais envoyées)
// ---------------------------------------------------------------------------

function lireCarnet(racine) {
  // abîmé ? on reprend la version d'avant, au lieu de repartir d'un carnet vide
  const c = lireJson(dansRacine(racine, FICHIER_CARNET), x => x && Array.isArray(x.taches))
  return { taches: c ? c.taches : [] }
}

function ecrireCarnet(racine, carnet) {
  const net = { taches: carnet.taches.slice(-MAX_CARNET) }
  ecrirePrudemment(dansRacine(racine, FICHIER_CARNET), JSON.stringify(net, null, 2))
}

/** Ajoute une tâche terminée ; rend son identifiant. */
function noterDansCarnet(racine, plan, demande, r, date = new Date().toISOString()) {
  const carnet = lireCarnet(racine)
  const id = date + '-' + Math.random().toString(36).slice(2, 7)
  carnet.taches.push({
    id, date, zone: plan.zone, fichier: plan.fichier, modele: plan.modele,
    demande: demande.slice(0, 200), ok: r.ok, jetons: r.jetons, lu: r.lu || 0, ecrit: r.ecrit || 0,
    relu: r.relu || 0, coutUSD: r.coutUSD, duree: r.duree, refus: r.refus.length, avis: '',
    ...(plan.labo ? { labo: true } : {}),
    ...(plan.chef ? { chef: true } : {}), // Clawd a préparé un plan : ça se paie, mais ce n'est pas une note
    ...(plan.ia && plan.ia !== 'claude' ? { ia: plan.ia, autreJetons: r.autre ? r.autre.jetons : 0 } : {}),
  })
  ecrireCarnet(racine, carnet)
  return id
}

/** 👍 / 👎 sur une tâche. */
function donnerAvis(racine, id, avis) {
  if (avis !== 'bien' && avis !== 'pasbien') return false
  const carnet = lireCarnet(racine)
  const t = carnet.taches.find(x => x.id === id)
  if (!t) return false
  t.avis = avis
  ecrireCarnet(racine, carnet)
  return true
}

/** Le cumul d'un collègue : combien de tâches, combien de tokens, quels avis. */
function cumul(carnet, zone, fichier) {
  const siennes = carnet.taches.filter(t => t.zone === zone && t.fichier === fichier)
  return {
    taches: siennes.length,
    jetons: siennes.reduce((s, t) => s + (t.jetons || 0), 0),
    autreJetons: siennes.reduce((s, t) => s + (t.autreJetons || 0), 0),
    coutUSD: siennes.reduce((s, t) => s + (t.coutUSD || 0), 0),
    bien: siennes.filter(t => t.avis === 'bien').length,
    pasbien: siennes.filter(t => t.avis === 'pasbien').length,
  }
}

module.exports = {
  PLAFOND, plafondDe, plafondDuCollegue, sitesCites, FICHIER_CARNET, usageAutreIA, verifierDemande, preparer, argsDe, photo, changements, fichiersNommes, manquants, vraiChemin,
  lancer, tuer, direct, quota, avecSuite, lireResultat, lireCarnet, noterDansCarnet, donnerAvis, cumul,
}
