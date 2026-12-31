// Tests : corriger, modifier, renvoyer un collègue. Lancer : node --test (dans app/)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const arbo = require('../arborescence')
const A = require('../agents')
const F = require('../fiches')

function bureau(poste = {}) {
  const racine = fs.mkdtempSync(path.join(os.tmpdir(), 'openspace-fiches-'))
  arbo.creer(racine, { prenom: 'Sam', chantiers: ['etudes'], descriptions: {} }, '2026-12-16')
  const etat = arbo.lireEtat(racine)
  const r = A.embaucher(racine, etat, {
    zone: 'etudes', repetition: 'je rédige des petits textes pour mes cours', frequence: 'semaine',
    mission: 'Rédiger des textes courts et clairs', executant: 'claude', interdits: ['inventer', 'fichiers'],
    critere: 'un texte court, sans faute', niveau: 'executer', acces: ['lire'], nom: 'Rédac', ...poste,
  })
  assert.equal(r.ok, true)
  return { racine, etat, t: () => F.trouver(racine, etat, 'etudes', 'redac') }
}

test('la fiche en clair : mission, interdits, critère, cerveau, droits', () => {
  const { t } = bureau()
  const v = F.vue(t().texte)
  assert.equal(v.nom, 'Rédac')
  assert.equal(v.mission, 'Rédiger des textes courts et clairs.')
  assert.equal(v.interdits.length, 2)
  assert.equal(v.critere, 'un texte court, sans faute')
  assert.deepEqual([v.modele, v.ecrit, v.ia], ['haiku', false, 'claude'])
})

test('après un 👎 : une règle ajoutée, une seule fois ; le reste de la fiche intact', () => {
  const { t } = bureau()
  const avant = t().texte
  const r = F.corriger(avant, 'long')
  assert.equal(r.ok, true)
  assert.ok(F.vue(r.texte).facon.includes(F.REGLE.long))
  assert.deepEqual(F.ecart(avant, r.texte), [{ signe: '+', ligne: F.REGLE.long }])
  const droits = F.ecart(avant, F.corriger(avant, 'fichier').texte)
  assert.deepEqual(droits.map(d => d.signe + d.ligne).filter(l => /droits/.test(l)), ['-Ses droits : lire', '+Ses droits : lire, créer des fichiers, modifier des fichiers'])
  assert.equal(F.corriger(r.texte, 'long').raison, 'deja')
  assert.equal(F.corriger(avant, 'n\'importe quoi').raison, 'motif')
  assert.equal(F.corriger(avant, 'autre', 'court').raison, 'floue')
  assert.ok(F.vue(F.corriger(avant, 'autre', 'Cite toujours la page du cours').texte).facon.includes('Cite toujours la page du cours.'))
})

test('« sorti de sa mission » cite sa mission ; « pas assez réfléchi » passe à Sonnet', () => {
  const { t } = bureau()
  const r = F.corriger(t().texte, 'horsMission')
  assert.match(F.vue(r.texte).interdits.at(-1), /« Rédiger des textes courts et clairs »/)
  const s = F.corriger(t().texte, 'leger')
  assert.equal(F.vue(s.texte).modele, 'sonnet')
  assert.ok(F.vue(F.corriger(s.texte, 'leger').texte).facon.includes(F.REGLE.verifier))
})

test('« pas pu créer le fichier » : droit d\'écrire, et la règle « demander d\'abord » enlevée', () => {
  const { t } = bureau()
  const r = F.corriger(t().texte, 'fichier')
  const v = F.vue(r.texte)
  assert.equal(v.ecrit, true)
  assert.ok(!v.interdits.includes(A.PHRASE_INTERDIT.fichiers))
  assert.ok(v.interdits.includes(A.PHRASE_INTERDIT.inventer))
  assert.equal(F.corriger(r.texte, 'fichier').raison, 'deja')
})

test('modifier : mission (et description), critère, interdits, cerveau, droits ; mission floue refusée', () => {
  const { t } = bureau()
  const avant = t().texte
  assert.equal(F.modifier(avant, { mission: 'aide' }).raison, 'mission')
  const r = F.modifier(avant, {
    mission: 'Écrire des fiches de révision de réseau', critere: 'une page, avec un exemple',
    interdits: ['Ne donne jamais la réponse d\'un exercice', ''], modele: 'sonnet', ecrit: true,
  })
  const v = F.vue(r.texte)
  assert.equal(v.mission, 'Écrire des fiches de révision de réseau.')
  assert.match(F.lireEntete(r.texte, 'description'), /^"Écrire des fiches de révision de réseau\. À utiliser quand Sam veut/)
  assert.equal(v.critere, 'une page, avec un exemple')
  assert.deepEqual(v.interdits, ['Ne donne jamais la réponse d\'un exercice.'])
  assert.deepEqual([v.modele, v.ecrit], ['sonnet', true])
  assert.equal(F.lireEntete(r.texte, 'tools'), 'Read, Glob, Grep, Write, Edit')
  // internet se donne et se retire aussi ; ce dont on ne parle pas ne bouge pas
  const web = F.modifier(r.texte, { web: true }).texte
  assert.equal(F.lireEntete(web, 'tools'), 'Read, Glob, Grep, Write, Edit, WebSearch, WebFetch')
  assert.equal(F.lireEntete(F.modifier(web, { ecrit: false }).texte, 'tools'), 'Read, Glob, Grep, WebSearch, WebFetch')
  assert.equal(F.lireEntete(F.modifier(web, { web: false }).texte, 'tools'), 'Read, Glob, Grep, Write, Edit')
  assert.equal(r.attention, '')
  assert.ok(F.modifier(avant, { ecrit: true }).attention, 'écrire + « demander d\'abord » : on prévient')
  assert.ok(r.texte.includes('<!-- openspace:nom=Rédac -->'))
})

test('sur le disque : l\'ancienne version est gardée, « annuler » la remet', () => {
  const { racine, t } = bureau()
  const avant = t().texte
  F.remplacer(racine, t(), F.corriger(avant, 'long').texte)
  assert.notEqual(t().texte, avant)
  assert.equal(F.annuler(racine, t()).ok, true)
  assert.equal(t().texte, avant)
  assert.equal(F.annuler(racine, t()).raison, 'rien')
})

test('renvoyer range la fiche hors de .claude/agents ; réembaucher la remet', () => {
  const { racine, etat, t } = bureau()
  const r = F.renvoyer(racine, t())
  assert.equal(r.archive, 'redac.md')
  assert.equal(A.lireEquipe(racine, etat).length, 0, 'Claude Code ne le charge plus')
  assert.ok(fs.existsSync(path.join(racine, 'Études', F.DOSSIER_ANCIENS, 'redac.md')), 'rien n\'est supprimé')
  assert.equal(F.reembaucher(racine, etat, 'etudes', '../../x.md').raison, 'collegue')
  const back = F.reembaucher(racine, etat, 'etudes', r.archive)
  assert.deepEqual([back.ok, back.fichier, back.nom], [true, 'redac', 'Rédac'])
  assert.equal(A.lireEquipe(racine, etat).length, 1)
})

test('un collègue inconnu n\'est jamais trouvé', () => {
  const { racine, etat } = bureau()
  assert.equal(F.trouver(racine, etat, 'etudes', '../redac').ok, false)
  assert.equal(F.trouver(racine, etat, 'travail', 'redac').ok, false)
})

test('une ancienne fiche Codex passe à --json et apprend à lire la réponse', () => {
  const vieille = [
    '---', 'name: codo', 'tools: PowerShell, Read', 'model: haiku', '---', '',
    '2. Lance-la avec cette commande PowerShell, et aucune autre :',
    '   `& "C:\\outils\\codex.exe" exec --skip-git-repo-check \'ta consigne\'`',
    '3. Codex travaille en LECTURE SEULE : il rend sa réponse en texte et ne modifie aucun fichier.',
    '- Revérifie TOUJOURS ce que Codex rend avant de dire que c\'est fait.',
    '<!-- openspace:nom=Codo -->', '<!-- openspace:ia=codex -->', '',
  ].join('\n')
  const n = F.migrerPasserelle(vieille)
  assert.ok(n.includes("`codex exec --json --skip-git-repo-check 'ta consigne'`"))
  assert.ok(n.includes(A.LECTURE_CODEX.join('\n')))
  assert.equal(F.migrerPasserelle(n), null, 'une seule fois')
})

test('une ancienne fiche passerelle (chemin du PC) est réécrite par le nom de la commande', () => {
  const vieille = [
    '---', 'name: gemix', 'tools: PowerShell, Read', 'model: haiku', '---', '',
    '   `& "C:\\Users\\Sam\\AppData\\Local\\agy\\bin\\agy.exe" -p \'ta consigne\' --output-format json`',
    '   `& "C:\\outils\\codex.exe" exec --skip-git-repo-check \'x\'`',
    '   `"/Users/sam/.local/bin/agy" -p \'x\'`',
    '- Revérifie TOUJOURS ce que Antigravity rend avant de dire que c\'est fait.',
    '<!-- openspace:nom=Gémix -->', '<!-- openspace:ia=antigravity -->', '',
  ].join('\n')
  const n = F.migrerPasserelle(vieille)
  assert.ok(n.includes("`agy -p 'ta consigne' --output-format json`"))
  assert.ok(n.includes("`codex exec --skip-git-repo-check 'x'`"))
  assert.ok(n.includes("`agy -p 'x'`"))
  assert.ok(n.includes(A.REGLE_RENDU), 'il rendra le résultat lui-même')
  assert.equal(F.migrerPasserelle(n), null, 'déjà à jour')
  const { t } = bureau()
  assert.equal(F.migrerPasserelle(t().texte), null, 'un collègue Claude n\'est pas touché')
})
