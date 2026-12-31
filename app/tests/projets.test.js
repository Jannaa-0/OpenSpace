// Tests des projets : commencer, avancer, changer la suite, ranger. Lancer : node --test (dans app/)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const arbo = require('../arborescence')
const agents = require('../agents')
const maison = require('../maison')
const taches = require('../taches')
const P = require('../projets')

const PLAN = {
  but: 'Une page pour suivre mes dépenses.',
  equipe: [
    { nom: 'Pixel', mission: 'Fabriquer la page', critere: 'Elle s\'ouvre d\'un double-clic', droit: 'ecrire', reflechit: true, teinte: 'bleu', accessoire: 'casque' },
    { nom: 'Loupe', mission: 'Relire la page', critere: 'Chaque défaut est cité', droit: 'lire' },
  ],
  etapes: [
    { titre: 'Choisir les catégories', qui: 'toi', quoi: 'Tu choisis.', note: 'Écris trois catégories, une par ligne.' },
    { titre: 'Créer la page', qui: 'Pixel', quoi: 'Pixel fabrique la page.', note: 'Crée budget.html avec mes catégories.', avec: [1] },
    { titre: 'Relire / vérifier', qui: 'Loupe', quoi: 'Loupe relit.', note: 'Relis budget.html et cite cinq défauts.', avec: [2] },
    { titre: 'Corriger', qui: 'Pixel', quoi: 'Pixel corrige.', note: 'Corrige budget.html d\'après la relecture.', avec: [1, 3] },
  ],
}
const BRUT = { idee: 'gérer mon budget', source: 'clawd', reponses: [{ question: 'Pour qui ?', reponse: 'Moi' }, { question: '', reponse: 'x' }], plan: PLAN }

/** Un open space tout neuf avec un bureau « Budget ». */
function neuf(bureau = 'Budget') {
  const racine = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'openspace-projets-')), 'OpenSpace')
  arbo.creer(racine, { prenom: 'Sam' }, '2026-12-31')
  arbo.ajouterPiece(racine, bureau, 'suivre mes dépenses')
  const etat = arbo.lireEtat(racine)
  assert.equal(etat.pieces.length, 1)
  return { racine, etat, piece: etat.pieces[0], cle: etat.pieces[0].cle, base: path.join(racine, etat.pieces[0].dossier) }
}
let n = 0
function lettre(o, projet, etape, plus = {}) {
  const l = { id: `2026-12-31T10-00-${String(++n).padStart(2, '0')}-abc${n}`, date: `2026-12-31T10:00:${String(n).padStart(2, '0')}.000Z`, zone: o.cle, fichier: 'pixel', nom: 'Pixel', demande: 'd', reponse: 'Voilà la page.', ok: true, fichiers: [], projet: projet.id, etape, ...plus }
  maison.garderLettre(o.racine, l)
  return l
}
const claudeMd = o => fs.readFileSync(path.join(o.base, 'CLAUDE.md'), 'utf8')

test('commencer : les fiches, les allures, le projet et ce que l\'équipe en sait', () => {
  const o = neuf()
  const avant = claudeMd(o)
  fs.appendFileSync(path.join(o.base, 'CLAUDE.md'), '\nMa phrase à moi.\n')
  const r = P.demarrer(o.racine, o.etat, o.cle, BRUT)
  assert.ok(r.ok, JSON.stringify(r))
  assert.deepEqual(r.embauches, [o.cle + '|pixel', o.cle + '|loupe'])
  const equipe = agents.lireEquipe(o.racine, o.etat)
  assert.deepEqual(equipe.map(c => [c.nom, c.modele, c.ecrit]).sort(), [['Loupe', 'haiku', false], ['Pixel', 'sonnet', true]])
  assert.deepEqual(maison.lire(o.racine).allures[o.cle + '|pixel'], { teinte: 'bleu', accessoire: 'casque' })
  assert.deepEqual(r.projet.etapes.map(e => [e.id, e.qui, e.avec]), [['e1', 'toi', []], ['e2', 'pixel', ['e1']], ['e3', 'loupe', ['e2']], ['e4', 'pixel', ['e1', 'e3']]])
  assert.deepEqual(r.projet.reponses, [{ question: 'Pour qui ?', reponse: 'Moi' }])
  const t = claudeMd(o)
  assert.ok(t.startsWith(avant.trimEnd().slice(0, 60)) && t.includes('Ma phrase à moi.'))
  for (const x of ['## Le projet en cours', 'gérer mon budget', 'Une page pour suivre mes dépenses.', 'Pour qui ? Moi', '1. Choisir les catégories ; 2. Créer la page']) assert.ok(t.includes(x), x)
  // un seul projet ouvert par bureau
  assert.equal(P.demarrer(o.racine, o.etat, o.cle, BRUT).raison, 'existe')
})

test('un plan refusé n\'écrit rien ; un bureau inconnu non plus', () => {
  const o = neuf(), liste = () => fs.readdirSync(o.racine, { recursive: true }).sort().join('\n'), avant = liste()
  for (const [cle, brut] of [[o.cle, { ...BRUT, plan: { etapes: [] } }], [o.cle, null], [o.cle, 'x'], ['../..', BRUT], ['__proto__', BRUT]]) assert.equal(P.demarrer(o.racine, o.etat, cle, brut).ok, false)
  assert.equal(liste(), avant)
})

test('un nom déjà pris dans le bureau : le nouveau devient « Pixel 2 », l\'ancien ne bouge pas', () => {
  const o = neuf()
  // une fiche posée à la main, que la lecture de l'équipe appelle autrement
  const d = path.join(o.base, '.claude', 'agents'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'pixel.md'), '---\nname: Autre\n---\nà moi\n')
  const r = P.demarrer(o.racine, o.etat, o.cle, BRUT)
  assert.ok(r.ok)
  assert.deepEqual(r.embauches, [o.cle + '|pixel-2', o.cle + '|loupe'])
  assert.equal(r.projet.etapes[1].qui, 'pixel-2')
  assert.ok(fs.readFileSync(path.join(d, 'pixel.md'), 'utf8').includes('à moi'))
})

test('avancer : ma réponse, puis le travail d\'un collègue, passent aux suivants', () => {
  const o = neuf(), { projet } = P.demarrer(o.racine, o.etat, o.cle, BRUT)
  assert.equal(P.prochaine(P.lire(o.racine)[0]).id, 'e1')
  assert.ok(P.valider(o.racine, o.etat, o.cle, 'e1', { texte: 'Loyer\nCourses\nSorties' }).ok)
  assert.equal(P.valider(o.racine, o.etat, o.cle, 'e1', { texte: 'encore' }).raison, 'faite')
  const note = P.noteComplete(o.racine, o.etat, o.cle, 'e2', 'Crée budget.html.')
  for (const x of ['étape 2 sur 4', '« Créer la page »', 'Étape 1 : Choisir les catégories (ma réponse)', 'Loyer\nCourses\nSorties', 'Personne ne peut te répondre', 'Ma note :\nCrée budget.html.']) assert.ok(note.includes(x), x)
  // il a créé un fichier : c'est lui, le résultat
  assert.ok(P.valider(o.racine, o.etat, o.cle, 'e2', { lettre: lettre(o, projet, 'e2', { fichiers: ['budget.html'] }).id }).ok)
  assert.ok(!fs.existsSync(path.join(o.base, P.RANGEMENT)))
  assert.ok(P.noteComplete(o.racine, o.etat, o.cle, 'e3', 'n').includes('Fichiers créés dans ce dossier : budget.html'))
  // il a seulement répondu : sa réponse devient un vrai fichier
  const r = P.valider(o.racine, o.etat, o.cle, 'e3', { lettre: lettre(o, projet, 'e3', { fichier: 'loupe', nom: 'Loupe', reponse: '1. Le total est faux.' }).id })
  const trace = r.projet.etapes[2].trace
  assert.equal(trace, 'Étapes/3 - Relire vérifier.md')
  assert.equal(fs.readFileSync(path.join(o.base, trace), 'utf8'), '# Relire / vérifier\n\n1. Le total est faux.\n')
  const suite = P.noteComplete(o.racine, o.etat, o.cle, 'e4', 'Corrige.')
  assert.ok(suite.includes('Loyer') && suite.includes('1. Le total est faux.') && !suite.includes('# Relire'))
  assert.ok(claudeMd(o).includes('3. Relire / vérifier (faite) ; 4. Corriger'))
  assert.equal(r.projet.fini, '')
  assert.ok(P.valider(o.racine, o.etat, o.cle, 'e4', { passee: true }).projet.fini)
})

test('les paroles de la personne : son idée et ses réponses, jamais ce qu\'une IA a écrit', () => {
  const o = neuf(), p = P.demarrer(o.racine, o.etat, o.cle, { ...BRUT, idee: 'refaire https://mon-club.fr' }).projet
  P.valider(o.racine, o.etat, o.cle, p.etapes[0].id, { texte: 'comme https://exemple.org' })
  const l = lettre(o, p, p.etapes[1].id, { reponse: 'Va voir https://piege.example' })
  const q = P.valider(o.racine, o.etat, o.cle, p.etapes[1].id, { lettre: l.id }).projet
  assert.deepEqual(taches.sitesCites(P.paroles(q, q.etapes[1])), ['mon-club.fr', 'exemple.org'])
  assert.deepEqual(taches.sitesCites(P.paroles(q, q.etapes[2])), ['mon-club.fr'], 'le résultat d\'un collègue n\'ouvre aucune porte')
})

test('une réponse qui n\'est pas à cette étape ne la coche pas', () => {
  const o = neuf(), { projet } = P.demarrer(o.racine, o.etat, o.cle, BRUT)
  const refus = b => P.valider(o.racine, o.etat, o.cle, 'e2', b).raison
  for (const b of [undefined, {}, { lettre: 'inconnue' }, { lettre: '../../x' }, { texte: 'c\'est moi' }, { lettre: lettre(o, projet, 'e3').id }, { lettre: lettre(o, projet, 'e2', { ok: false }).id }, { lettre: lettre(o, projet, 'e2', { zone: 'ailleurs' }).id }, { lettre: lettre(o, { id: 'autre' }, 'e2').id }]) assert.equal(refus(b), 'lettre', JSON.stringify(b))
  assert.equal(P.valider(o.racine, o.etat, o.cle, 'e99', {}).raison, 'etape')
  assert.equal(P.valider(o.racine, o.etat, 'inconnu', 'e1', {}).raison, 'bureau')
})

test('jamais un fichier écrasé, même si l\'étape est refaite', () => {
  const o = neuf(), { projet } = P.demarrer(o.racine, o.etat, o.cle, BRUT)
  const refaire = reponse => { const r = P.valider(o.racine, o.etat, o.cle, 'e3', { lettre: lettre(o, projet, 'e3', { fichier: 'loupe', reponse }).id }); P.rouvrir(o.racine, o.etat, o.cle, 'e3'); return r.projet.etapes[2].trace }
  assert.equal(refaire('un'), 'Étapes/3 - Relire vérifier.md')
  assert.equal(refaire('deux'), 'Étapes/3 - Relire vérifier (2).md')
  assert.ok(fs.readFileSync(path.join(o.base, 'Étapes', '3 - Relire vérifier.md'), 'utf8').includes('un'))
  assert.equal(P.prochaine(P.lire(o.racine)[0]).id, 'e1')
  // et ce rangement n'est pas pris pour le travail du collègue suivant
  assert.deepEqual(taches.changements(new Map(), taches.photo(o.base)).filter(f => /tapes/.test(f)), [])
})

test('un fichier supprimé entre-temps : il reste la note', () => {
  const o = neuf(), { projet } = P.demarrer(o.racine, o.etat, o.cle, BRUT)
  const r = P.valider(o.racine, o.etat, o.cle, 'e3', { lettre: lettre(o, projet, 'e3', { fichier: 'loupe', reponse: 'le total est faux' }).id })
  fs.rmSync(path.join(o.base, r.projet.etapes[2].trace))
  assert.ok(P.noteComplete(o.racine, o.etat, o.cle, 'e4', 'x').includes('le total est faux'))
})

test('changer la suite : ce qui est fait reste, le reste suit', () => {
  const o = neuf(), { projet } = P.demarrer(o.racine, o.etat, o.cle, BRUT)
  P.valider(o.racine, o.etat, o.cle, 'e1', { texte: 'Loyer' })
  const enAttente = lettre(o, projet, 'e2')
  const r = P.modifier(o.racine, o.etat, o.cle, {
    but: 'Une page avec un graphique.', equipe: [{ nom: 'Plume', mission: 'Écrire le mode d\'emploi', droit: 'ecrire' }],
    etapes: [{ id: 'e2', titre: 'Créer la page', qui: 'Pixel', note: 'Crée budget.html avec un graphique.', avec: [1] }, { id: 'e1', titre: 'Écrire le mode d\'emploi', qui: 'Plume', note: 'Écris mode-emploi.md en dix lignes.', avec: [2] }],
  })
  assert.ok(r.ok, JSON.stringify(r))
  assert.deepEqual(r.projet.etapes.map(e => [e.id, e.titre, e.qui, e.avec]), [['e1', 'Choisir les catégories', 'toi', []], ['e2', 'Créer la page', 'pixel', ['e1']], ['e5', 'Écrire le mode d\'emploi', 'plume', ['e2']]])
  assert.equal(r.projet.etapes[0].texte, 'Loyer')
  assert.equal(r.projet.but, 'Une page avec un graphique.')
  assert.deepEqual(r.embauches, [o.cle + '|plume'])
  // la réponse déjà reçue reste attachée à son étape
  assert.equal(P.pourLaPage(o.racine, o.etat, maison.lireCourrier(o.racine))[o.cle].etapes[1].attend, enAttente.id)
  assert.equal(P.modifier(o.racine, o.etat, o.cle, { etapes: [] }).ok, false)
})

test('ranger : le bureau est libre, les fichiers et les phrases de la personne restent', () => {
  const o = neuf(), { projet } = P.demarrer(o.racine, o.etat, o.cle, BRUT)
  fs.appendFileSync(path.join(o.base, 'CLAUDE.md'), '\nMa phrase à moi.\n')
  P.valider(o.racine, o.etat, o.cle, 'e3', { lettre: lettre(o, projet, 'e3', { fichier: 'loupe' }).id })
  assert.ok(P.ranger(o.racine, o.etat, o.cle).ok)
  const t = claudeMd(o)
  assert.ok(!t.includes('openspace:projet') && !t.includes('Le projet en cours') && t.includes('Ma phrase à moi.'))
  assert.ok(fs.existsSync(path.join(o.base, 'Étapes', '3 - Relire vérifier.md')))
  assert.deepEqual(P.pourLaPage(o.racine, o.etat), {})
  assert.equal(P.ranger(o.racine, o.etat, o.cle).raison, 'projet')
  assert.ok(P.demarrer(o.racine, o.etat, o.cle, BRUT).ok) // l'équipe est déjà là : personne n'est réembauché
  assert.equal(agents.lireEquipe(o.racine, o.etat).length, 2)
  assert.equal(P.lire(o.racine).length, 2)
})

test('un fichier de projets abîmé ou trafiqué ne bloque rien', () => {
  const o = neuf(), f = path.join(o.racine, P.FICHIER)
  fs.writeFileSync(f, '{ pas du json')
  assert.deepEqual(P.lire(o.racine), [])
  fs.writeFileSync(f, JSON.stringify({ projets: [null, 3, { dossier: 'Budget' }, { dossier: 'Budget', id: 'x', etapes: [{ id: '../e1', titre: 'non' }, { id: 'e1', titre: 'oui', fichiers: [3, 'a.txt'], avec: ['e9', 4] }] }] }))
  const l = P.lire(o.racine)
  assert.equal(l.length, 1)
  assert.deepEqual([l[0].etapes.length, l[0].etapes[0].fichiers, l[0].etapes[0].avec], [1, ['a.txt'], ['e9']])
})

test('une trace qui sortirait du bureau n\'est jamais lue', () => {
  const o = neuf(), { projet } = P.demarrer(o.racine, o.etat, o.cle, BRUT)
  fs.writeFileSync(path.join(o.racine, 'secret.txt'), 'SECRET')
  P.valider(o.racine, o.etat, o.cle, 'e3', { lettre: lettre(o, projet, 'e3', { fichier: 'loupe', reponse: 'la relecture' }).id })
  const f = path.join(o.racine, P.FICHIER), j = JSON.parse(fs.readFileSync(f, 'utf8'))
  j.projets[0].etapes[2].trace = '../secret.txt'
  fs.writeFileSync(f, JSON.stringify(j))
  const t = P.noteComplete(o.racine, o.etat, o.cle, 'e4', 'x')
  assert.ok(!t.includes('SECRET') && t.includes('la relecture'))
})

test('ce qu\'on redonne est limité : une très longue réponse est coupée', () => {
  const o = neuf(), { projet } = P.demarrer(o.racine, o.etat, o.cle, BRUT)
  P.valider(o.racine, o.etat, o.cle, 'e3', { lettre: lettre(o, projet, 'e3', { fichier: 'loupe', reponse: 'mot '.repeat(9000) }).id })
  const t = P.noteComplete(o.racine, o.etat, o.cle, 'e4', 'x')
  assert.ok(t.length < 7000 && t.includes('(la suite est dans le fichier)'))
})
