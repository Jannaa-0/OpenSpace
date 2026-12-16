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

// Plafond par tâche, en dollars au prix API (≈ ce qu'un utilisateur API paierait)
const PLAFOND = { haiku: 0.10, sonnet: 0.50 }
const MAX_DEMANDE = 2000
const MAX_REPONSE = 8000
const DELAI_MAX = 10 * 60 * 1000 // 10 minutes, puis on arrête
const FICHIER_CARNET = '.openspace-carnet.json'
const MAX_CARNET = 500

// ---------------------------------------------------------------------------
//  Avant : la demande et le plan
// ---------------------------------------------------------------------------

/** Une demande utilisable ? Mêmes règles que l'embauche : le flou est refusé, sans IA. */
function verifierDemande(demande) {
  const t = String(demande || '').trim()
  if (!t) return { ok: false, raison: 'vide' }
  if (t.length > MAX_DEMANDE) return { ok: false, raison: 'longue' }
  if (E.estFloue(t)) return { ok: false, raison: 'floue' }
  return { ok: true, texte: t }
}

/**
 * Le plan d'une tâche : quel collègue, dans quel dossier, avec quel plafond.
 * `equipe` vient de agents.lireEquipe (relue sur le disque, jamais de la page).
 */
function preparer(racine, etat, equipe, { zone, fichier, demande } = {}, passerelles = {}) {
  const c = (equipe || []).find(x => x.zone === zone && x.fichier === fichier)
  if (!c) return { ok: false, raison: 'collegue' }
  const ia = c.ia || 'claude'
  // un collègue passerelle : seulement si son IA est sur le PC ET activée (« Mes IA »)
  if (ia !== 'claude' && !passerelles[ia]) return { ok: false, raison: 'passerelle' }
  const piece = (etat && etat.pieces || []).find(p => p.cle === zone)
  if (!piece) return { ok: false, raison: 'collegue' }
  const d = verifierDemande(demande)
  if (!d.ok) return d
  const modele = ia === 'claude' && c.modele === 'sonnet' ? 'sonnet' : 'haiku'
  return {
    ok: true,
    plan: {
      zone, fichier: c.fichier, nom: c.nom, modele, ia,
      plafond: PLAFOND[modele], ecrit: ia === 'claude' && Boolean(c.ecrit),
      dossier: dansRacine(racine, piece.dossier),
      ...(ia !== 'claude' ? { passerelle: A.commandePasserelle(ia, passerelles[ia]) } : {}),
    },
    demande: d.texte,
  }
}

/** Les options de `claude`. Le collègue n'écrit que dans le dossier de son chantier. */
function argsDe(plan) {
  const p = plan.passerelle
  return [
    '-p', '--agent', plan.fichier,
    // une passerelle : le flux complet, pour lire ce que l'autre IA a consommé
    ...(p ? ['--output-format', 'stream-json', '--verbose'] : ['--output-format', 'json']),
    '--max-budget-usd', String(plan.plafond),
    '--strict-mcp-config',          // sans les serveurs MCP de l'utilisateur (des dizaines de milliers de tokens)
    '--no-session-persistence',
    '--disable-slash-commands',
    // « acceptEdits » : il peut créer/modifier des fichiers, mais Claude Code
    // l'enferme dans le dossier de travail (le chantier). Sinon : rien sans demander,
    // et comme personne ne peut répondre, toute action risquée est refusée.
    '--permission-mode', plan.ecrit ? 'acceptEdits' : 'default',
    ...(plan.modeleForce ? ['--model', plan.modeleForce] : []), // le labo compare Haiku et Sonnet
    // une passerelle n'a le droit de lancer QUE sa commande (« agy -p … »), rien d'autre
    ...(p && p.regles.length ? ['--allowedTools', ...p.regles] : []),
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
    if (IGNORES.has(n) || n.startsWith('.openspace')) continue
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

/** Lance la tâche. La demande passe par l'entrée standard, jamais par la ligne de commande. */
function lancer(cheminClaude, plan, demande, { lancerProcessus = spawn, delai = DELAI_MAX } = {}) {
  return new Promise(resolve => {
    const debut = Date.now()
    const env = { ...process.env }
    if (plan.passerelle) { // l'autre IA, trouvée par son nom : son dossier passe en tête du PATH
      const cle = Object.keys(env).find(k => k.toUpperCase() === 'PATH') || 'PATH'
      env[cle] = plan.passerelle.dossier + path.delimiter + (env[cle] || '')
    }
    const enfant = lancerProcessus(cheminClaude, argsDe(plan), { windowsHide: true, cwd: plan.dossier, env })
    let sortie = '', erreurs = '', fini = false
    const terminer = r => { if (!fini) { fini = true; clearTimeout(minuterie); resolve({ ...r, duree: Date.now() - debut }) } }
    const minuterie = setTimeout(() => { enfant.kill(); terminer({ code: -1, sortie, erreurs, arretee: true }) }, delai)
    enfant.stdout.on('data', d => { sortie += d })
    enfant.stderr.on('data', d => { erreurs += d })
    enfant.on('error', () => terminer({ code: -1, sortie, erreurs, absent: true }))
    enfant.on('close', code => terminer({ code, sortie, erreurs }))
    enfant.stdin.end(demande)
  })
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

/** Ce qu'on retient de la réponse de Claude (JSON, ou flux JSON pour une passerelle). */
function lireResultat(brut) {
  let j = null, autre = null
  try { j = JSON.parse(brut.sortie) } catch {
    // le flux : une ligne JSON par événement ; le dernier « result » fait le bilan
    const ev = String(brut.sortie || '').split(/\r?\n/).map(l => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
    j = [...ev].reverse().find(e => e.type === 'result') || null
    autre = usageAutreIA(ev)
  }
  if (!j) {
    return {
      ok: false, raison: brut.absent ? 'absent' : brut.arretee ? 'delai' : 'illisible',
      texte: '', jetons: 0, lu: 0, ecrit: 0, relu: 0, coutUSD: 0, duree: brut.duree || 0, tours: 0, refus: [], autre: null,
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
  try {
    const c = JSON.parse(fs.readFileSync(dansRacine(racine, FICHIER_CARNET), 'utf8'))
    return { taches: Array.isArray(c.taches) ? c.taches : [] }
  } catch {
    return { taches: [] }
  }
}

function ecrireCarnet(racine, carnet) {
  const net = { taches: carnet.taches.slice(-MAX_CARNET) }
  fs.writeFileSync(dansRacine(racine, FICHIER_CARNET), JSON.stringify(net, null, 2), 'utf8')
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
  PLAFOND, FICHIER_CARNET, usageAutreIA, verifierDemande, preparer, argsDe, photo, changements,
  lancer, lireResultat, lireCarnet, noterDansCarnet, donnerAvis, cumul,
}
