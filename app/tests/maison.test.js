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
  assert.deepEqual(r, { reserve: 10, sons: 0.2, musique: 0.4, calme: false, visite: true, guidage: '' })
  M.regler(d, { guidage: 'tout' }); assert.equal(M.lire(d).reglages.guidage, '')
  M.regler(d, { guidage: 'pilote' }); assert.equal(M.lire(d).reglages.guidage, 'pilote')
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

test('lire un texte dans l\'appli : seulement .md et .txt, jamais trop gros', () => {
  const d = dossier()
  fs.writeFileSync(path.join(d, 'guide.md'), '\uFEFF# Le guide\n\nBonjour'); fs.writeFileSync(path.join(d, 'page.html'), '<p>'); fs.writeFileSync(path.join(d, 'enorme.txt'), 'x'.repeat(200_001)); fs.mkdirSync(path.join(d, 'dossier.md'))
  assert.deepEqual(M.lireTexte(path.join(d, 'guide.md')), { ok: true, nom: 'guide.md', texte: '# Le guide\n\nBonjour' })
  assert.equal(M.lireTexte(path.join(d, 'page.html')).raison, 'format')
  assert.equal(M.lireTexte(path.join(d, 'enorme.txt')).raison, 'gros')
  for (const f of ['absent.md', 'dossier.md']) assert.equal(M.lireTexte(path.join(d, f)).raison, 'absent')
})

test('les trois repères d\'une note', () => {
  assert.deepEqual(J.reperes('Résume mon cours sur les masques de sous-réseau en 5 points'), { quoi: true, surQuoi: true, attendu: true })
  assert.deepEqual(J.reperes(''), { quoi: false, surQuoi: false, attendu: false })
  assert.equal(J.reperes('bonjour toi').quoi, false)
  assert.equal(J.reperes('Résume', true).surQuoi, true)
  assert.equal(J.reperes('Écris un mail à mon tuteur').attendu, false)
  // ce que seul Clawd sait faire : l'équipe et le partage du travail
  for (const t of ['fais moi un plan pour mon site + dis moi combien de collegue il faut', 'Dis-moi combien d’IA il faut', 'Qui fait quoi dans ce projet ?', 'Comment répartir les tâches ?']) assert.equal(J.pourClawd(t), true, t)
  for (const t of ['Combien de personnes puis-je inviter ?', 'Fais-moi un plan de révision en 5 étapes', 'Combien d\'idées as-tu ?', '']) assert.equal(J.pourClawd(t), false, t)
})

test('redemander de l\'aide ramène le guide ; en demander moins ne touche à rien', () => {
  assert.deepEqual(J.changerNiveau('pilote', 'guide'), { guidage: 'guide', visite: true })
  assert.deepEqual(J.changerNiveau('pilote', 'ensemble'), { guidage: 'ensemble', visite: true })
  assert.deepEqual(J.changerNiveau('ensemble', 'guide'), { guidage: 'guide', visite: true })
  assert.deepEqual(J.changerNiveau('guide', 'guide'), { guidage: 'guide' }) // rangé exprès : il le reste
  assert.deepEqual(J.changerNiveau('guide', 'ensemble'), { guidage: 'ensemble' })
  assert.deepEqual(J.changerNiveau('ensemble', 'pilote'), { guidage: 'pilote' })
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

test('un bureau se meuble selon son nom, toujours de la même façon', () => {
  const attendu = { 'Guitare': 'musique', 'Mon site web': 'code', 'Jeu vidéo': 'code', 'Montage vidéo': 'atelier', 'Cybersécurité': 'code', 'Jeu de société': 'atelier', 'Bande dessinée': 'atelier', 'Un scénario': 'ecriture', 'Mon mémoire': 'ecriture', 'Voyage au Japon': 'emploi', 'Chercher un stage': 'emploi', 'Mon stage': 'travail', 'BTS compta': 'etudes', 'Cours d\'anglais': 'etudes', 'Les courses': 'vie', 'Potager': 'vie', 'Papiers et budget': 'travail' }
  for (const [nom, decor] of Object.entries(attendu)) assert.equal(J.decorDe('piece1', nom), decor, nom)
  // les bureaux connus gardent le leur, quel que soit leur nom ; et rien n'est jamais sans décor ni sans murs
  assert.equal(J.decorDe('etudes', 'Guitare'), 'etudes')
  assert.equal(J.ambianceDe('travail', 'Travail'), 'brume')
  const decors = fs.readFileSync(path.join(__dirname, '..', 'meubles.js'), 'utf8').match(/const DECORS = \{([\s\S]*?)\n {2}\}/)[1]
  for (const nom of ['Zorglub', '', 'été', '日本', ...J.EXEMPLES.flatMap(([, l]) => l)]) {
    const d = J.decorDe('piece3', nom)
    assert.equal(d, J.decorDe('piece9', nom)); assert.ok(decors.includes(`\n    ${d}(g, a) {`), `${nom} → ${d} : ce décor n'existe pas`)
    assert.ok(J.AMBIANCES[J.ambianceDe('piece3', nom)] && J.phraseDe('piece3', nom).length < 50, nom)
  }
})

test('les exemples de notes ont leurs trois repères, et chaque bureau a ses idées', () => {
  for (const i of J.IDEES) {
    assert.ok(i.exemples.length >= 2 && i.ou.length, i.nom)
    for (const e of i.exemples) {
      // un exemple à trou n'est complet qu'une fois le texte collé (ou un document joint)
      const a = J.trou(e), plein = a ? e.slice(0, a[0]) + 'Il était une fois' + e.slice(a[1]) : e
      assert.deepEqual(J.reperes(plein), { quoi: true, surQuoi: true, attendu: true }, plein)
      if (a) { assert.match(e.slice(...a), /^colle .* ici$/); assert.equal(J.reperes(e).surQuoi, false, e); assert.equal(J.reperes(e, true).surQuoi, true, e) }
    }
  }
  for (const d of Object.keys(J.PHRASES)) assert.ok(J.ideesPour(d).slice(0, 2).every(i => i.ou.includes(d)), d)
  assert.equal(J.ideesPour('etudes', ['apprendre'])[0].nom, 'Fichou')
  assert.equal(J.ideesPour('inconnu').length, J.IDEES.length)
  for (const c of J.CRITERES) assert.ok(!require('../embauche-donnees').estFloue(c), c)
})

test('chaque IA qui peut travailler a sa silhouette, et une phrase qui l\'explique', () => {
  const E = require('../embauche-donnees'), lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
  const formes = lire('collegues.js').match(/const FORMES = \{([\s\S]*?)\n {2}\}/)[1], phrases = lire('interface.js').match(/const SILHOUETTE = \{(.*)\}/)[1]
  for (const [cle] of E.EXECUTANTS) {
    assert.match(formes, new RegExp(`\\b${cle}: \\{`))
    if (cle !== 'claude') assert.match(phrases, new RegExp(`\\b${cle}: `))
  }
})
