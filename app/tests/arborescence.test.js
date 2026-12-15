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

test('crée le profil, une pièce par chantier, et l\'état', () => {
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

test('un nom de pièce piégé ne sort jamais du dossier', () => {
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

test('tout passer écrit quand même un profil minimal, sans pièce', () => {
  const plan = A.planifier({})
  assert.equal(plan.fichiers.length, 1)
  assert.match(plan.fichiers[0].bloc, /à compléter avec Clawd/)
})

test('« Autre » prend le nom donné, et un doublon ne crée pas deux pièces', () => {
  const plan = A.planifier({ chantiers: ['travail', 'autre'], chantierAutre: 'travail' })
  assert.deepEqual(plan.pieces.map(p => p.dossier), ['Travail'])
  const plan2 = A.planifier({ chantiers: ['autre'], chantierAutre: 'Mon association' })
  assert.deepEqual(plan2.pieces.map(p => p.dossier), ['Mon association'])
})
