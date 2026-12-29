// Tests : « l'image qui enseigne ». Lancer : node --test (dans app/)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const D = require('../diagnostic')

const MAINTENANT = new Date('2026-12-16T15:00:00').getTime()
const JOUR = 86400000
const PIECES = [{ cle: 'etudes', nom: 'Études' }, { cle: 'travail', nom: 'Travail' }]
const col = (nom, mission, zone = 'etudes') => ({ zone, fichier: nom.toLowerCase(), nom, mission })
const cles = o => o.map(x => x.cle)

test('équipe vide : Mèche ne dit rien (c\'est l\'accueil qui guide)', () => {
  assert.deepEqual(D.observer({ pieces: PIECES, equipe: [], maintenant: MAINTENANT }), [])
})

test('une zone vide est signalée, avec son panneau « poste à pourvoir »', () => {
  const o = D.observer({ pieces: PIECES, equipe: [col('Rédac', 'Rédiger des textes courts')], maintenant: MAINTENANT })
  assert.deepEqual(cles(o), ['vide'])
  assert.equal(o[0].zone, 'travail')
  assert.equal(o[0].signe, 'pourvoir')
  assert.match(o[0].texte, /Personne ne t'aide pour Travail/)
})

test('deux missions qui se ressemblent → doublon ; des missions différentes → rien', () => {
  const a = col('Rédac', 'Rédiger des textes courts et clairs'), b = col('Plume', 'Rédiger des textes clairs pour mes cours')
  const o = D.observer({ pieces: PIECES.slice(0, 1), equipe: [a, b], maintenant: MAINTENANT })
  assert.deepEqual(cles(o), ['doublon'])
  assert.deepEqual(o[0].collegues.map(c => c.nom), ['Rédac', 'Plume'])
  const c = col('Résix', 'Expliquer les notions de réseau')
  assert.deepEqual(D.observer({ pieces: PIECES.slice(0, 1), equipe: [a, c], maintenant: MAINTENANT }), [])
})

test('3 collègues et aucun qui relit → relecteur ; un relecteur suffit', () => {
  const eq = [col('Rédac', 'Rédiger des textes'), col('Résix', 'Expliquer le réseau'), col('Mathix', 'Résoudre des exercices de maths')]
  assert.ok(cles(D.observer({ pieces: PIECES.slice(0, 1), equipe: eq, maintenant: MAINTENANT })).includes('relecteur'))
  const avec = [...eq.slice(0, 2), col('Vérif', 'Vérifier le travail des autres')]
  assert.ok(!cles(D.observer({ pieces: PIECES.slice(0, 1), equipe: avec, maintenant: MAINTENANT })).includes('relecteur'))
})

test('4 collègues dans une zone, une autre vide → ça déborde', () => {
  const eq = ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((n, i) => col(n, ['Rédiger', 'Calculer', 'Traduire', 'Dessiner'][i] + ' des choses variées ' + i))
  const o = D.observer({ pieces: PIECES, equipe: [...eq, col('Vérif', 'Vérifier le travail')], maintenant: MAINTENANT })
  const d = o.find(x => x.cle === 'deborde')
  assert.ok(d)
  assert.match(d.texte, /5 Lumignons dans la pièce Études \(elle est pleine\), et personne dans la pièce Travail/)
})

test('il dort : 14 jours sans rien, depuis l\'embauche ou la dernière tâche', () => {
  const a = col('Rédac', 'Rédiger des textes')
  const vieux = { 'etudes|rédac': MAINTENANT - 30 * JOUR }
  const o = D.observer({ pieces: PIECES.slice(0, 1), equipe: [a], embauches: vieux, maintenant: MAINTENANT })
  assert.equal(o[0].cle, 'dort')
  assert.match(o[0].texte, /allumé il y a 4 semaines et n'a jamais travaillé/)
  const carnet = { taches: [{ zone: 'etudes', fichier: 'rédac', date: new Date(MAINTENANT - 2 * JOUR).toISOString() }] }
  assert.deepEqual(D.observer({ pieces: PIECES.slice(0, 1), equipe: [a], embauches: vieux, carnet, maintenant: MAINTENANT }), [])
})

test('en difficulté : 2 👎 sur les 3 dernières (le labo ne compte pas), et c\'est le plus urgent', () => {
  const a = col('Rédac', 'Rédiger des textes')
  const t = avis => ({ zone: 'etudes', fichier: 'rédac', avis, date: new Date(MAINTENANT - JOUR).toISOString() })
  const carnet = { taches: [t('pasbien'), t('bien'), t('pasbien'), { ...t('bien'), labo: true }] }
  const o = D.observer({ pieces: PIECES, equipe: [a], carnet, maintenant: MAINTENANT })
  assert.deepEqual(cles(o), ['difficulte', 'vide'])
  assert.equal(o[0].signe, 'nuage')
})
