// Tests : confier une tâche à un collègue. Lancer : node --test (dans app/)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { EventEmitter } = require('node:events')
const T = require('../taches')

const dossierTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'openspace-taches-'))
const ETAT = { prenom: 'Sam', pieces: [{ cle: 'etudes', nom: 'Études', dossier: 'Études' }] }
const EQUIPE = [
  { zone: 'etudes', nom: 'Fichou', fichier: 'fichou', modele: 'haiku', ia: 'claude', ecrit: false },
  { zone: 'etudes', nom: 'Rédac', fichier: 'redac', modele: 'sonnet', ia: 'claude', ecrit: true },
  { zone: 'etudes', nom: 'Schémix', fichier: 'schemix', modele: 'haiku', ia: 'antigravity', ecrit: false },
]
const DEMANDE = 'Résume le chapitre 3 de mon cours de réseau en 10 lignes'

test('une demande floue est refusée sans IA, comme à l\'embauche', () => {
  assert.equal(T.verifierDemande('').raison, 'vide')
  assert.equal(T.verifierDemande('aide moi').raison, 'floue')
  assert.equal(T.verifierDemande('x'.repeat(2001)).raison, 'longue')
  assert.equal(T.verifierDemande(DEMANDE).ok, true)
})

test('le plan : bon collègue, bon dossier, plafond selon le modèle', () => {
  const racine = dossierTemp()
  const r = T.preparer(racine, ETAT, EQUIPE, { zone: 'etudes', fichier: 'redac', demande: DEMANDE })
  assert.equal(r.ok, true)
  assert.equal(r.plan.modele, 'sonnet')
  assert.equal(r.plan.plafond, T.PLAFOND.sonnet)
  assert.equal(r.plan.dossier, path.join(racine, 'Études'))
  assert.equal(T.preparer(racine, ETAT, EQUIPE, { zone: 'etudes', fichier: 'fichou', demande: DEMANDE }).plan.plafond, T.PLAFOND.haiku)
})

test('refus : collègue inconnu, zone inconnue, collègue passerelle (pas encore)', () => {
  const racine = dossierTemp()
  assert.equal(T.preparer(racine, ETAT, EQUIPE, { zone: 'etudes', fichier: '../../x', demande: DEMANDE }).raison, 'collegue')
  assert.equal(T.preparer(racine, ETAT, EQUIPE, { zone: 'travail', fichier: 'fichou', demande: DEMANDE }).raison, 'collegue')
  assert.equal(T.preparer(racine, ETAT, EQUIPE, { zone: 'etudes', fichier: 'schemix', demande: DEMANDE }).raison, 'passerelle')
})

test('les options : agent, plafond, sans MCP ; écrire seulement si sa fiche le permet', () => {
  const lecteur = T.argsDe({ fichier: 'fichou', plafond: 0.1, ecrit: false })
  assert.deepEqual(lecteur.slice(0, 3), ['-p', '--agent', 'fichou'])
  assert.ok(lecteur.includes('--strict-mcp-config'))
  assert.equal(lecteur[lecteur.indexOf('--max-budget-usd') + 1], '0.1')
  assert.equal(lecteur[lecteur.indexOf('--permission-mode') + 1], 'default')
  const redacteur = T.argsDe({ fichier: 'redac', plafond: 0.5, ecrit: true })
  assert.equal(redacteur[redacteur.indexOf('--permission-mode') + 1], 'acceptEdits')
  assert.ok(!redacteur.includes('--model'))
  // internet : permis d'avance si sa fiche le dit, et rien de plus
  const chercheur = T.argsDe({ fichier: 'piste', plafond: 0.1, ecrit: false, web: true })
  assert.deepEqual(chercheur.slice(chercheur.indexOf('--allowedTools')), ['--allowedTools', 'WebSearch', '--disallowedTools', 'WebFetch'], 'il cherche, mais n\'ouvre rien tout seul')
  const lecteurDePage = T.argsDe({ fichier: 'piste', plafond: 0.2, ecrit: false, web: true, sites: ['www.exemple.fr'] })
  assert.deepEqual(lecteurDePage.slice(lecteurDePage.indexOf('--allowedTools')), ['--allowedTools', 'WebSearch', 'WebFetch(domain:www.exemple.fr)'])
  assert.ok(!T.argsDe({ fichier: 'x', plafond: 0.1, sites: ['www.exemple.fr'] }).join(' ').includes('exemple'), 'sans le droit d\'aller sur internet, une adresse ne donne rien')
  assert.ok(!redacteur.includes('--allowedTools') && !lecteur.includes('--allowedTools'))
  const labo = T.argsDe({ fichier: 'redac', plafond: 0.5, ecrit: false, modeleForce: 'sonnet' })
  assert.equal(labo[labo.indexOf('--model') + 1], 'sonnet')
})

test('lancer : dans le dossier du chantier, la demande par l\'entrée standard', async () => {
  let vu
  const faux = (exe, args, o) => {
    vu = { exe, args, o, entree: '' }
    const e = new EventEmitter(); e.stdout = new EventEmitter(); e.stderr = new EventEmitter()
    e.stdin = { end: t => { vu.entree = t; setImmediate(() => { e.stdout.emit('data', '{"result":"ok"}'); e.emit('close', 0) }) } }
    e.kill = () => {}
    return e
  }
  const r = await T.lancer('/x/claude', { fichier: 'fichou', plafond: 0.1, ecrit: false, dossier: '/chantier' }, DEMANDE, { lancerProcessus: faux })
  assert.equal(vu.o.cwd, '/chantier')
  assert.equal(vu.entree, DEMANDE)
  assert.ok(!vu.args.includes(DEMANDE), 'la demande ne passe jamais par la ligne de commande')
  assert.equal(r.code, 0)
})

test('le bilan : tokens, prix API, durée, refus ; le plafond atteint est reconnu', () => {
  const sortie = JSON.stringify({
    result: 'Voici le résumé.', is_error: false, total_cost_usd: 0.0123, duration_ms: 4200, num_turns: 3,
    usage: { input_tokens: 10, cache_creation_input_tokens: 2000, cache_read_input_tokens: 500, output_tokens: 300 },
    permission_denials: [{ tool_name: 'Bash' }, { tool_name: 'Bash' }, { tool_name: 'WebFetch' }],
  })
  const r = T.lireResultat({ sortie, duree: 5000 })
  assert.deepEqual([r.ok, r.jetons, r.coutUSD, r.duree, r.tours], [true, 2810, 0.0123, 4200, 3])
  assert.deepEqual([r.lu, r.ecrit, r.relu], [2510, 300, 500])
  assert.deepEqual(r.refus, ['Bash', 'WebFetch'])
  const trop = T.lireResultat({ sortie: JSON.stringify({ is_error: true, subtype: 'error_max_budget_usd', result: '' }) })
  assert.equal(trop.raison, 'plafond')
  assert.equal(T.lireResultat({ sortie: 'pas du json', absent: true }).raison, 'absent')
})

test('les fichiers créés ou modifiés pendant la tâche (les coulisses .claude ignorées)', () => {
  const d = dossierTemp()
  fs.writeFileSync(path.join(d, 'ancien.md'), 'a')
  fs.mkdirSync(path.join(d, '.claude'))
  const avant = T.photo(d)
  fs.writeFileSync(path.join(d, 'resume.md'), 'b')
  fs.mkdirSync(path.join(d, 'schemas')); fs.writeFileSync(path.join(d, 'schemas', 'osi.md'), 'c')
  fs.writeFileSync(path.join(d, '.claude', 'x.md'), 'd')
  assert.deepEqual(T.changements(avant, T.photo(d)), ['resume.md', path.join('schemas', 'osi.md')])
})

test('le fichier demandé est-il là ? Son nom est lu dans la note, sans tenir compte des accents ni de la casse', () => {
  assert.deepEqual(T.fichiersNommes('Crée un fichier budget.html, puis relis « Catégories du mois.csv » et budget.html.'), ['budget.html', 'mois.csv'])
  assert.deepEqual(T.fichiersNommes('Écris guide-démarrage.md. Va voir openspace.htmlx, ou la version 2.5 du site.'), ['guide-démarrage.md'])
  assert.deepEqual(T.fichiersNommes('Résume-moi ça en 10 lignes.'), [])
  const d = dossierTemp()
  assert.deepEqual(T.manquants('Crée budget.html', T.photo(d)), ['budget.html'])
  fs.mkdirSync(path.join(d, 'pages')); fs.writeFileSync(path.join(d, 'pages', 'Budget.HTML'), 'x')
  assert.deepEqual(T.manquants('Crée budget.html', T.photo(d)), [])
})

test('le collègue travaille dans le vrai nom du dossier, jamais dans sa forme abrégée', () => {
  const d = dossierTemp()
  assert.equal(T.vraiChemin(d), fs.realpathSync.native(d))
  assert.ok(!/~\d/.test(T.vraiChemin(d)))
  assert.equal(T.vraiChemin('/nulle/part'), '/nulle/part')
})

test('le carnet : chaque tâche notée, l\'avis 👍/👎, le cumul par collègue', () => {
  const racine = dossierTemp()
  const plan = { zone: 'etudes', fichier: 'fichou', modele: 'haiku' }
  const r = { ok: true, jetons: 3000, coutUSD: 0.001, duree: 2000, refus: [] }
  const id1 = T.noterDansCarnet(racine, plan, DEMANDE, r)
  T.noterDansCarnet(racine, plan, DEMANDE, { ...r, jetons: 1000 })
  assert.equal(T.donnerAvis(racine, id1, 'bien'), true)
  assert.equal(T.donnerAvis(racine, id1, 'n\'importe quoi'), false)
  assert.equal(T.donnerAvis(racine, 'inconnu', 'bien'), false)
  const c = T.cumul(T.lireCarnet(racine), 'etudes', 'fichou')
  assert.deepEqual([c.taches, c.jetons, c.bien, c.pasbien], [2, 4000, 1, 0])
  assert.equal(T.cumul(T.lireCarnet(racine), 'etudes', 'autre').taches, 0)
})

test('passerelle : seulement si son IA est activée ; elle ne lance QUE sa commande', () => {
  const racine = dossierTemp()
  const info = { antigravity: { mode: 'officiel', chemin: 'C:\\o\\agy\\agy.exe', systeme: 'win32' } }
  const r = T.preparer(racine, ETAT, EQUIPE, { zone: 'etudes', fichier: 'schemix', demande: DEMANDE }, info)
  assert.equal(r.ok, true)
  assert.deepEqual([r.plan.ia, r.plan.modele, r.plan.ecrit], ['antigravity', 'haiku', false])
  // même si sa fiche parlait d'internet : c'est l'autre IA qui y va, pas Claude
  assert.equal(T.preparer(racine, ETAT, EQUIPE.map(c => ({ ...c, web: true })), { zone: 'etudes', fichier: 'schemix', demande: DEMANDE }, info).plan.web, false)
  assert.equal(T.preparer(racine, ETAT, EQUIPE.map(c => ({ ...c, web: true })), { zone: 'etudes', fichier: 'fichou', demande: DEMANDE }, info).plan.web, true)
  // une recherche sur internet se compte en plus : la limite suit, et c'est celle que la page annonce
  assert.deepEqual([{}, { web: true }, { modele: 'sonnet' }, { modele: 'sonnet', web: true }, { ia: 'codex', modele: 'sonnet', web: true }].map(T.plafondDuCollegue), [0.1, 0.2, 0.5, 0.5, 0.1])
  const a = T.argsDe(r.plan)
  assert.equal(a[a.indexOf('--output-format') + 1], 'stream-json')
  assert.ok(a.includes('--verbose'))
  assert.deepEqual(a.slice(a.indexOf('--allowedTools') + 1), ['PowerShell(agy -p *)'])
  assert.equal(a[a.indexOf('--permission-mode') + 1], 'default')
  assert.ok(!T.argsDe({ fichier: 'x', plafond: 0.1 }).includes('--allowedTools'), 'un collègue Claude n\'a aucune commande autorisée')
})

test('passerelle : son dossier passe en tête du PATH du collègue', async () => {
  let env
  const faux = (exe, args, o) => {
    env = o.env
    const e = new EventEmitter(); e.stdout = new EventEmitter(); e.stderr = new EventEmitter()
    e.stdin = { end: () => setImmediate(() => e.emit('close', 0)) }; e.kill = () => {}
    return e
  }
  await T.lancer('/x/claude', { fichier: 'schemix', plafond: 0.1, dossier: '/c', passerelle: { nom: 'agy', dossier: '/opt/agy', regles: [] } }, DEMANDE, { lancerProcessus: faux })
  const cle = Object.keys(env).find(k => k.toUpperCase() === 'PATH')
  assert.ok(env[cle].startsWith('/opt/agy' + path.delimiter))
})

test('le flux d\'une passerelle : le bilan de Claude ET ce qu\'a consommé l\'autre IA', () => {
  const lignes = [
    { type: 'system', subtype: 'init' },
    { type: 'user', message: { content: [{ type: 'tool_result', content: '{"status":"SUCCESS","response":"Bonjour","usage":{"input_tokens":10336,"total_tokens":10367}}' }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', content: [{ type: 'text', text: '{"usage":{"total_tokens":633}}' }] }] } },
    { type: 'result', result: 'Fait.', is_error: false, total_cost_usd: 0.0016, num_turns: 3, duration_ms: 9000, usage: { input_tokens: 5, cache_creation_input_tokens: 900, cache_read_input_tokens: 3000, output_tokens: 95 } },
  ]
  const r = T.lireResultat({ sortie: lignes.map(l => JSON.stringify(l)).join('\n') })
  assert.deepEqual([r.ok, r.texte, r.jetons, r.coutUSD], [true, 'Fait.', 4000, 0.0016])
  assert.deepEqual(r.autre, { jetons: 11000, appels: 2 })
  // Codex --json : l'exemple de la doc OpenAI (24 763 + 122)
  const codex = [
    '{"type":"thread.started","thread_id":"0199a213-81c0-7800-8aa1-bbab2a035a53"}',
    '{"type":"turn.started"}',
    '{"type":"item.completed","item":{"id":"item_3","type":"agent_message","text":"Repo contains docs, sdk, and examples directories."}}',
    '{"type":"turn.completed","usage":{"input_tokens":24763,"cached_input_tokens":24448,"output_tokens":122,"reasoning_output_tokens":0}}',
  ].join('\n')
  assert.deepEqual(T.usageAutreIA([{ type: 'user', message: { content: [{ type: 'tool_result', content: codex }] } }]), { jetons: 24885, appels: 1 })
  assert.equal(T.usageAutreIA([{ type: 'user', message: { content: [{ type: 'tool_result', content: '{"type":"turn.started"}' }] } }]), null)
  assert.equal(T.lireResultat({ sortie: JSON.stringify({ result: 'x', usage: {} }) }).autre, null)
})

test('les adresses écrites par la personne : de vrais sites, jamais une machine de la maison', () => {
  assert.deepEqual(T.sitesCites('Lis https://www.Exemple.fr/a?b=1, puis http://club.exemple.org. Et encore https://www.exemple.fr/c'), ['www.exemple.fr', 'club.exemple.org'])
  assert.deepEqual(T.sitesCites('Va voir http://192.168.1.1/ ou http://localhost:3000 ou https://box.home ou ftp://x.fr ou exemple.fr'), [])
  assert.deepEqual(T.sitesCites('https://a.fr) https://[::1]/ https://é.fr'), ['a.fr', 'xn--9ca.fr'])
  assert.deepEqual(T.sitesCites(null), [])
  const racine = path.join(os.tmpdir(), 'openspace-nulle-part'), lis = { zone: 'etudes', fichier: 'fichou', demande: 'Lis https://www.exemple.fr/cours et résume cette page en cinq lignes.' }
  assert.deepEqual(T.preparer(racine, ETAT, EQUIPE.map(c => ({ ...c, web: true })), lis).plan.sites, ['www.exemple.fr'])
  assert.deepEqual(T.preparer(racine, ETAT, EQUIPE, lis).plan.sites, [], 'sa fiche ne parle pas d\'internet : rien ne s\'ouvre')
})
