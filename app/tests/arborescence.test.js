// Lancer : node --test   (depuis OpenSpace/app)
'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const A = require('../arborescence')

const REPONSES = {
  prenom: 'Sam',
  niveau: 'jamais',
  chantiers: ['etudes', 'travail'],
  descriptions: { etudes: 'Je prépare un examen', travail: 'Comptable' },
  aides: ['ecrire', 'apprendre'],
  style: 'exemples',
}

function dossierTemporaire() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'openspace-test-'))
}

test('crée le profil, une zone par chantier, et l\'état', () => {
  const racine = dossierTemporaire()
  try {
    const { fait } = A.creer(racine, REPONSES, '2026-12-15')
    assert.deepEqual(fait.map(f => f.action), ['créé', 'créé', 'créé'])

    const profil = fs.readFileSync(path.join(racine, 'CLAUDE.md'), 'utf8')
    assert.match(profil, /Je m'appelle Sam\./)
    assert.match(profil, /Je débute avec l'IA/)
    assert.match(profil, /Mes chantiers : Études, Travail\./)

    const etudes = fs.readFileSync(path.join(racine, 'Études', 'CLAUDE.md'), 'utf8')
    assert.match(etudes, /Ce que j'y fais : Je prépare un examen/)

    const etat = A.lireEtat(racine)
    assert.deepEqual(etat.pieces.map(p => p.dossier), ['Études', 'Travail'])
    assert.deepEqual(etat.aides, ['ecrire', 'apprendre'])
  } finally {
    fs.rmSync(racine, { recursive: true, force: true })
  }
})

test('un CLAUDE.md existant n\'est jamais écrasé', () => {
  const racine = dossierTemporaire()
  try {
    const avant = '# Mes notes à moi\nNe pas toucher.\n'
    fs.writeFileSync(path.join(racine, 'CLAUDE.md'), avant)
    const { fait } = A.creer(racine, REPONSES, '2026-12-15')
    assert.equal(fait[0].action, 'complété')
    const apres = fs.readFileSync(path.join(racine, 'CLAUDE.md'), 'utf8')
    assert.ok(apres.startsWith(avant.trimEnd()), 'le contenu d\'origine reste en tête')
    assert.match(apres, /Je m'appelle Sam/)
  } finally {
    fs.rmSync(racine, { recursive: true, force: true })
  }
})

test('refaire l\'accueil remplace notre bloc, sans le dupliquer', () => {
  const racine = dossierTemporaire()
  try {
    A.creer(racine, REPONSES, '2026-12-15')
    A.creer(racine, { ...REPONSES, prenom: 'Alex' }, '2026-12-16')
    const profil = fs.readFileSync(path.join(racine, 'CLAUDE.md'), 'utf8')
    assert.equal(profil.split(A.PROFIL[0]).length - 1, 1, 'un seul bloc')
    assert.match(profil, /Alex/)
    assert.doesNotMatch(profil, /Sam/)
  } finally {
    fs.rmSync(racine, { recursive: true, force: true })
  }
})

test('un nom de zone piégé ne sort jamais du dossier', () => {
  for (const piege of ['../../Windows', '..\\..\\x', 'C:\\pirate', '/etc', 'CON', '...', '<>:"|?*']) {
    const nom = A.nomDossierSur(piege)
    if (nom !== null) {
      assert.doesNotMatch(nom, /[\\/:]/, `« ${piege} » → « ${nom} »`)
      assert.notEqual(nom, '..')
    }
  }
  const plan = A.planifier({ chantiers: ['autre'], chantierAutre: '../../Windows' })
  for (const f of plan.fichiers) {
    assert.doesNotThrow(() => A.dansRacine('C:/racine', f.chemin))
  }
  assert.throws(() => A.dansRacine('C:/racine', '../dehors.md'))
})

test('les réponses inventées par la page sont ignorées', () => {
  const r = A.normaliser({
    prenom: 'Sam\n<!-- openspace:profil -->',
    niveau: 'pirate',
    chantiers: ['etudes', 'inconnu', 'etudes'],
    style: 42,
  })
  assert.doesNotMatch(r.prenom, /<!--|-->|\n/, 'un repère glissé ne peut pas casser le fichier')
  assert.equal(r.niveau, '')
  assert.deepEqual(r.chantiers, ['etudes'])
  assert.equal(r.style, '')
})

test('tout passer écrit quand même un profil minimal, sans zone', () => {
  const plan = A.planifier({})
  assert.equal(plan.fichiers.length, 1)
  assert.match(plan.fichiers[0].bloc, /à compléter avec Clawd/)
})

test('« Autre » prend le nom donné, et un doublon ne crée pas deux zones', () => {
  const plan = A.planifier({ chantiers: ['travail', 'autre'], chantierAutre: 'travail' })
  assert.deepEqual(plan.pieces.map(p => p.dossier), ['Travail'])
  const plan2 = A.planifier({ chantiers: ['autre'], chantierAutre: 'Mon association' })
  assert.deepEqual(plan2.pieces.map(p => p.dossier), ['Mon association'])
})

test('des bureaux tapés librement : chacun son dossier, et une clé stable', () => {
  const racine = dossierTemporaire()
  try {
    const bureaux = [{ nom: 'Études', description: 'Mes cours du soir' }, { nom: 'Site web du club', description: 'Une page par match' }, { nom: 'Jardin : nord/sud', description: '' }]
    const { etat } = A.creer(racine, { prenom: 'Sam', bureaux, chantiers: ['travail'] }, '2026-12-31')
    assert.deepEqual(etat.pieces, [
      { cle: 'etudes', nom: 'Études', dossier: 'Études' },
      { cle: 'piece1', nom: 'Site web du club', dossier: 'Site web du club' },
      { cle: 'piece2', nom: 'Jardin : nord/sud', dossier: 'Jardin - nord - sud' },
    ])
    assert.match(fs.readFileSync(path.join(racine, 'Site web du club', 'CLAUDE.md'), 'utf8'), /Une page par match/)
    assert.match(fs.readFileSync(path.join(racine, 'CLAUDE.md'), 'utf8'), /Études, Site web du club, Jardin : nord\/sud/)
    // les mêmes règles pour un bureau ajouté plus tard
    assert.equal(A.ajouterPiece(racine, 'jardin - nord / sud').raison, 'existe')
    assert.deepEqual(A.ajouterPiece(racine, 'Voyage').piece, { cle: 'piece3', nom: 'Voyage', dossier: 'Voyage' })
  } finally {
    fs.rmSync(racine, { recursive: true, force: true })
  }
})

test('des bureaux tapés librement : la page sait lesquels comptent', () => {
  assert.deepEqual(A.planifier({ bureaux: [{ nom: 'Jeu' }, { nom: '' }, { nom: 'Études' }, { nom: 'jeu' }, { nom: 'Voyage' }, { nom: 'CON' }] }).cles, ['piece1', '', 'etudes', '', 'piece2'])
  assert.deepEqual(A.planifier({ chantiers: ['etudes'] }).cles, [])
})

test('un bureau remis en place garde sa phrase et tout le reste de son fichier', () => {
  const racine = dossierTemporaire(), lire = () => fs.readFileSync(path.join(racine, 'Jeu', 'CLAUDE.md'), 'utf8')
  try {
    A.creer(racine, { bureaux: [{ nom: 'Jeu', description: 'Un jeu de plateforme' }, { nom: 'Voyage' }] }, '2026-12-31')
    fs.appendFileSync(path.join(racine, 'Jeu', 'CLAUDE.md'), '\nMes notes à moi.\n')
    A.fermerPiece(racine, 'piece1')
    assert.ok(A.ajouterPiece(racine, 'Jeu', '').ok)
    assert.match(lire(), /Un jeu de plateforme[\s\S]*Mes notes à moi/)
    // … et une nouvelle phrase remplace l'ancienne, sans toucher au reste
    A.fermerPiece(racine, 'piece1'); A.ajouterPiece(racine, 'Jeu', 'Un jeu de cartes')
    assert.match(lire(), /Un jeu de cartes[\s\S]*Mes notes à moi/); assert.doesNotMatch(lire(), /plateforme/)
    // refaire l'arrivée sans phrase : pareil
    A.creer(racine, { bureaux: [{ nom: 'Jeu' }] }, '2026-12-31')
    assert.match(lire(), /Un jeu de cartes[\s\S]*Mes notes à moi/)
  } finally {
    fs.rmSync(racine, { recursive: true, force: true })
  }
})

test('des bureaux tapés librement : ni piège, ni doublon, douze au plus', () => {
  const noms = b => A.planifier({ bureaux: b.map(nom => ({ nom })) }).pieces.map(p => p.dossier)
  assert.deepEqual(noms(['Jeu', 'JEU', ' jeu ', '', '..', '.claude', '///', 'CON', 'CLAUDE.md', '<!-- x -->']), ['Jeu', 'x'])
  assert.equal(noms(Array.from({ length: 40 }, (_, i) => 'Projet ' + i)).length, A.MAX_PIECES)
  assert.deepEqual(A.planifier({ bureaux: [null, 4, 'x', { nom: {} }, { nom: 'Ok', description: ['a'] }] }).pieces.map(p => p.nom), ['Ok'])
  for (const f of A.planifier({ bureaux: [{ nom: '../../Windows' }, { nom: 'C:\\pirate' }, { nom: '\\\\serveur\\x' }] }).fichiers) {
    const c = A.dansRacine('C:/racine', f.chemin)
    assert.ok(path.relative(path.resolve('C:/racine'), c).split(path.sep).length <= 2, f.chemin)
  }
})

test('ce que je veux qu\'on sache de moi : une ligne du profil, gardée quand il change', () => {
  const racine = dossierTemporaire(), lire = () => fs.readFileSync(path.join(racine, 'CLAUDE.md'), 'utf8')
  try {
    A.creer(racine, { prenom: 'Sam', bureaux: [{ nom: 'Jeu' }] }, '2026-12-31')
    assert.doesNotMatch(lire(), /À savoir/)
    A.modifierProfil(racine, { style: 'direct', precision: 'Des phrases courtes,\nsans mots compliqués' })
    A.ajouterPiece(racine, 'Voyage')
    assert.match(lire(), /- À savoir : Des phrases courtes, sans mots compliqués/)
    assert.equal(A.modifierProfil(racine, { precision: '' }).etat.style, 'direct')
    assert.doesNotMatch(lire(), /À savoir/)
  } finally {
    fs.rmSync(racine, { recursive: true, force: true })
  }
})

test('renommer un bureau, changer sa phrase : son dossier ne bouge pas, ce qu\'on a écrit à la main non plus', () => {
  const racine = dossierTemporaire(), fiche = () => fs.readFileSync(path.join(racine, 'Site', 'CLAUDE.md'), 'utf8')
  try {
    A.creer(racine, { bureaux: [{ nom: 'Site', description: 'Une page' }, { nom: 'Voyage' }] }, '2026-12-31')
    const p = A.lireEtat(racine).pieces
    assert.equal(A.phraseDe(racine, p[0]), 'Une page'); assert.equal(A.phraseDe(racine, p[1]), '')
    // une ligne ajoutée à la main, DANS notre bloc
    fs.writeFileSync(path.join(racine, 'Site', 'CLAUDE.md'), fiche().replace('Une page', 'Une page\nHébergeur : chez moi'))
    assert.deepEqual(A.modifierPiece(racine, 'piece1', { description: 'La page est en ligne, reste le menu $1' }).piece, { cle: 'piece1', nom: 'Site', dossier: 'Site' })
    assert.match(fiche(), /reste le menu \$1\nHébergeur : chez moi/)
    assert.deepEqual(A.modifierPiece(racine, 'piece1', { nom: 'Site du club' }).piece, { cle: 'piece1', nom: 'Site du club', dossier: 'Site' })
    assert.match(fiche(), /## Chantier : Site du club\nCe que j'y fais : La page est en ligne, reste le menu \$1\nHébergeur/)
    assert.match(fs.readFileSync(path.join(racine, 'CLAUDE.md'), 'utf8'), /Site du club, Voyage/)
    assert.equal(A.phraseDe(racine, A.lireEtat(racine).pieces[0]), 'La page est en ligne, reste le menu $1')
    assert.equal(A.modifierPiece(racine, 'piece1', { nom: 'voyage' }).raison, 'existe')
    assert.equal(A.modifierPiece(racine, 'piece1', { nom: '///' }).raison, 'nom')
    assert.equal(A.modifierPiece(racine, '../x', { nom: 'x' }).raison, 'bureau')
    // le fichier a disparu : on le refait
    fs.rmSync(path.join(racine, 'Voyage', 'CLAUDE.md')); A.modifierPiece(racine, 'piece2', { description: 'Au Japon' })
    assert.equal(A.phraseDe(racine, A.lireEtat(racine).pieces[1]), 'Au Japon')
  } finally {
    fs.rmSync(racine, { recursive: true, force: true })
  }
})
