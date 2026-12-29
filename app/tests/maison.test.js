// Tests de la maison : décor, souvenirs, courrier, documents. Lancer : node --test (dans app/)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const M = require('../maison')
const J = require('../jeu-donnees')

const dossier = () => fs.mkdtempSync(path.join(os.tmpdir(), 'openspace-maison-'))

test('réglages : seules les valeurs connues sont gardées', () => {
  const d = dossier()
  M.regler(d, { reserve: 10, sons: 0.2, musique: 7, calme: 'oui', autre: 'x' })
  const r = M.lire(d).reglages
  assert.deepEqual(r, { reserve: 10, sons: 0.2, musique: 0.4, calme: false })
  M.regler(d, { reserve: 3 })
  assert.equal(M.lire(d).reglages.reserve, 0)
})

test('décor et allure : rien d\'inconnu, et jamais de clé piégée', () => {
  const d = dossier()
  M.decorer(d, 'etudes', 'nuit'); M.decorer(d, 'travail', 'fluo'); M.decorer(d, '__proto__', 'nuit')
  M.habiller(d, 'etudes|a', { teinte: 'bleu', accessoire: 'chapeau' })
  const m = M.lire(d)
  assert.deepEqual(m.ambiances, { etudes: 'nuit' })
  assert.deepEqual(m.allures['etudes|a'], { teinte: 'bleu', accessoire: 'rien' })
  // une couleur inconnue (une ancienne version, un fichier abîmé) retombe sur une couleur qui existe
  M.habiller(d, 'etudes|b', { teinte: 'inconnue', accessoire: 'casque' })
  assert.ok(J.TEINTES[M.lire(d).allures['etudes|b'].teinte])
  assert.deepEqual(M.allureParDefaut('x|y'), M.allureParDefaut('x|y'))
})

test('un souvenir ne s\'offre qu\'une fois', () => {
  const d = dossier()
  assert.equal(M.decouvrir(d, 'loupe'), true)
  assert.equal(M.decouvrir(d, 'loupe'), false)
  assert.equal(M.decouvrir(d, 'trophée'), false)
  assert.deepEqual(Object.keys(M.lire(d).souvenirs), ['loupe'])
})

test('un fichier abîmé : on reprend la version d\'avant', () => {
  const d = dossier()
  M.regler(d, { reserve: 5 }); M.regler(d, { reserve: 20 })
  fs.writeFileSync(path.join(d, M.FICHIER), '{ coupure de cour')
  assert.equal(M.lire(d).reglages.reserve, 5)
})

test('courrier : gardé en entier, trié, marqué lu ; un identifiant ne sort pas du dossier', () => {
  const d = dossier()
  const l = (id, date) => ({ id, date, nom: 'Fichou', demande: 'x', reponse: 'é'.repeat(5000), lue: false })
  M.garderLettre(d, l('2026-12-28T10:00:00.000Z-aa', '2026-12-28T10:00:00.000Z')); M.garderLettre(d, l('2026-12-29T10:00:00.000Z-bb', '2026-12-29T10:00:00.000Z'))
  assert.deepEqual(M.lireCourrier(d).map(x => x.id.slice(-2)), ['bb', 'aa'])
  assert.equal(M.lireLettre(d, '2026-12-28T10:00:00.000Z-aa').reponse.length, 5000)
  M.marquerLue(d, '2026-12-29T10:00:00.000Z-bb')
  assert.deepEqual(M.lireCourrier(d).filter(x => !x.lue).length, 1)
  M.garderLettre(d, l('../../dehors', '2026-12-29')); assert.ok(!fs.existsSync(path.join(d, '..', 'dehors.json')))
  assert.equal(M.lireLettre(d, '../../secret'), null)
})

test('document joint : une copie, jamais d\'écrasement, formats lisibles seulement', () => {
  const d = dossier(), s = path.join(dossier(), 'cours.txt')
  fs.writeFileSync(s, 'un')
  assert.deepEqual(M.recevoirDocument(d, s), { ok: true, nom: 'cours.txt', relatif: 'Documents reçus/cours.txt' })
  assert.equal(M.recevoirDocument(d, s).nom, 'cours.txt') // le même : réutilisé
  fs.writeFileSync(s, 'deux')
  assert.equal(M.recevoirDocument(d, s).nom, 'cours (2).txt')
  assert.equal(fs.readFileSync(path.join(d, M.RECUS, 'cours.txt'), 'utf8'), 'un')
  const e = path.join(path.dirname(s), 'virus.exe'); fs.writeFileSync(e, 'x')
  assert.equal(M.recevoirDocument(d, e).raison, 'format')
})

test('ouvrir d\'un clic : jamais un programme ni un script', () => {
  for (const f of ['a.pdf', 'b.MD', 'c.png']) assert.ok(M.peutSouvrir(f), f)
  for (const f of ['a.exe', 'b.ps1', 'c.bat', 'd.html', 'e.js', 'f.lnk', 'pdf', 'x.pdf.exe']) assert.ok(!M.peutSouvrir(f), f)
})

test('les trois repères d\'une note', () => {
  assert.deepEqual(J.reperes('Résume mon cours sur les masques de sous-réseau en 5 points'), { quoi: true, surQuoi: true, attendu: true })
  assert.deepEqual(J.reperes(''), { quoi: false, surQuoi: false, attendu: false })
  assert.equal(J.reperes('bonjour toi').quoi, false)
  assert.equal(J.reperes('Résume', true).surQuoi, true)
  assert.equal(J.reperes('Écris un mail à mon tuteur').attendu, false)
})

test('le jeu tient debout : 12 souvenirs, des idées complètes', () => {
  const E = require('../embauche-donnees'), A = require('../agents')
  assert.equal(new Set(J.SOUVENIRS.map(s => s.cle)).size, 12)
  for (const i of J.IDEES) {
    assert.ok(E.commenceParVerbe(i.mission) && !E.estFloue(i.mission) && !E.estFloue(i.critere), i.nom)
    assert.ok(i.mission.length <= E.MAX_TEXTE && i.critere.length <= E.MAX_TEXTE && i.nom.length <= E.MAX_NOM, i.nom)
    assert.ok(J.TEINTES[i.teinte] && J.ACCESSOIRES.some(([a]) => a === i.accessoire), i.nom)
    assert.ok(A.planifier('/x', { prenom: 'Sam', pieces: [{ cle: 'e', nom: 'E', dossier: 'E' }] }, { ...i, zone: 'e' }).ok, i.nom)
  }
})

test('chaque IA qui peut travailler a sa silhouette, et une phrase qui l\'explique', () => {
  const E = require('../embauche-donnees'), lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
  const formes = lire('collegues.js').match(/const FORMES = \{([\s\S]*?)\n {2}\}/)[1], phrases = lire('interface.js').match(/const SILHOUETTE = \{(.*)\}/)[1]
  for (const [cle] of E.EXECUTANTS) {
    assert.match(formes, new RegExp(`\\b${cle}: \\{`))
    if (cle !== 'claude') assert.match(phrases, new RegExp(`\\b${cle}: `))
  }
})
