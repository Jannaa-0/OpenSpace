// Tests du travail en direct, de l'arrêt, des suites, et des zones. Lancer : node --test (dans app/)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const T = require('../taches')
const A = require('../arborescence')

const plan = { zone: 'etudes', fichier: 'fichou', nom: 'Fichou', modele: 'haiku', ia: 'claude', plafond: 0.1, dossier: os.tmpdir() }
function faux() {
  const e = new EventEmitter(); e.stdout = new EventEmitter(); e.stderr = new EventEmitter()
  for (const f of [e.stdout, e.stderr]) f.setEncoding = () => {}
  e.stdin = { on() {}, write() {}, end() {} }; e.kill = () => e.emit('close', 1)
  return e
}

test('le direct : gestes, début de réponse, texte ; le reste est ignoré', () => {
  assert.equal(T.direct({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'C:/x/cours.md' } }] } }).type, 'geste')
  assert.deepEqual(T.direct({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Bon' } } }), { type: 'texte', texte: 'Bon' })
  assert.equal(T.direct({ type: 'system' }), null)
  assert.equal(T.direct(null), null)
})

test('le forfait : lu seulement s\'il est annoncé', () => {
  const q = T.quota({ type: 'rate_limit_event', rate_limit_info: { unifiedWindows: { five_hour: { utilization: 0.07, resetsAt: 5 }, seven_day: { utilization: 0.03 } } } })
  assert.deepEqual(q, { session: 0.07, semaine: 0.03, retour: 5 })
  assert.equal(T.quota({ type: 'result' }), null)
})

test('une ligne coupée en deux arrive entière', async () => {
  const e = faux(), vus = []
  const p = T.lancer('claude', plan, 'x', { lancerProcessus: () => e, surEvenement: x => vus.push(x.type) })
  const l = JSON.stringify({ type: 'result', result: 'été', is_error: false, usage: { input_tokens: 5, output_tokens: 2 } })
  e.stdout.emit('data', '{"type":"system"}\n' + l.slice(0, 20)); e.stdout.emit('data', l.slice(20) + '\n'); e.emit('close', 0)
  const r = T.lireResultat(await p, { passerelle: false })
  assert.deepEqual(vus, ['system', 'result'])
  assert.equal(r.texte, 'été'); assert.equal(r.jetons, 7)
})

test('arrêter : la raison est « arret », et ce qui a brûlé est compté', async () => {
  const e = faux(); let stop
  const p = T.lancer('claude', plan, 'x', { lancerProcessus: () => e, surDepart: f => { stop = f } })
  e.stdout.emit('data', JSON.stringify({ type: 'assistant', message: { id: 'm1', content: [], usage: { input_tokens: 100, cache_read_input_tokens: 900, output_tokens: 10 } } }) + '\n')
  stop()
  const r = T.lireResultat(await p, { passerelle: false })
  assert.equal(r.ok, false); assert.equal(r.raison, 'arret'); assert.ok(r.jetons >= 1000)
})

test('répondre : l\'échange d\'avant est redonné, et « plus court » suffit', () => {
  const s = T.avecSuite({ demande: 'Résume', reponse: 'Voilà' }, 'Plus court')
  assert.ok(s.includes('Résume') && s.includes('Voilà') && s.endsWith('Plus court'))
  assert.equal(T.avecSuite(null, 'x'), 'x')
  assert.equal(T.verifierDemande('Plus court').raison, 'floue')
  assert.ok(T.verifierDemande('Plus court', true).ok)
})

test('le carnet abîmé revient à la version d\'avant', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'openspace-carnet-'))
  const r = { ok: true, jetons: 5, lu: 4, ecrit: 1, coutUSD: 0, duree: 1, texte: '', refus: [] }
  T.noterDansCarnet(d, plan, 'un', r); T.noterDansCarnet(d, plan, 'deux', r)
  fs.writeFileSync(path.join(d, '.openspace-carnet.json'), '{"tac')
  assert.equal(T.lireCarnet(d).taches.length, 1)
})

test('une zone s\'installe, puis se ferme sans perdre son dossier', () => {
  const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'openspace-pieces-')), 'OpenSpace')
  A.creer(d, { prenom: 'Sam', chantiers: ['etudes'], descriptions: {} }, '2026-12-29')
  const r = A.ajouterPiece(d, 'Voyage', 'Je prépare un voyage au Japon')
  assert.ok(r.ok); assert.equal(r.piece.cle, 'piece1')
  assert.match(fs.readFileSync(path.join(d, 'Voyage', 'CLAUDE.md'), 'utf8'), /voyage au Japon/)
  assert.match(fs.readFileSync(path.join(d, 'CLAUDE.md'), 'utf8'), /Voyage/)
  assert.equal(A.ajouterPiece(d, 'VOYAGE').raison, 'existe')
  assert.equal(A.ajouterPiece(d, 'Travail').piece.cle, 'travail')
  for (const n of ['', '..', '.claude', '///', 'CON']) assert.equal(A.ajouterPiece(d, n).raison, 'nom', n)
  assert.ok(A.fermerPiece(d, 'piece1').ok)
  assert.ok(fs.existsSync(path.join(d, 'Voyage', 'CLAUDE.md')))
  assert.deepEqual(A.lireEtat(d).pieces.map(p => p.cle), ['etudes', 'travail'])
  assert.equal(A.modifierProfil(d, { prenom: 'Alex', niveau: 'expert' }).etat.prenom, 'Alex')
  assert.match(fs.readFileSync(path.join(d, 'CLAUDE.md'), 'utf8'), /Alex/)
})
