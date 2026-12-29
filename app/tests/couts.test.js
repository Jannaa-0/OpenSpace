// Tests : compteur du jour, « comparé à d'habitude », conseils. Lancer : node --test (dans app/)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const C = require('../couts')

const MAINTENANT = new Date('2026-12-16T15:00:00')
const il = (minutes) => new Date(MAINTENANT.getTime() - minutes * 60000).toISOString()
const tache = (o) => ({ id: Math.random().toString(36), zone: 'etudes', fichier: 'redac', ok: true, jetons: 10000, lu: 9700, ecrit: 300, coutUSD: 0.001, avis: '', date: il(10), ...o })
const REDAC = { zone: 'etudes', fichier: 'redac', nom: 'Rédac', modele: 'haiku' }

test('le compteur du jour ne compte que les tâches d\'aujourd\'hui (labo compris)', () => {
  const carnet = { taches: [tache({ date: il(60) }), tache({ date: il(30), labo: true }), tache({ date: il(60 * 24 * 2) })] }
  const j = C.duJour(carnet, MAINTENANT)
  assert.deepEqual([j.taches, j.jetons], [2, 20000])
  assert.equal(C.duJour({ taches: [] }, MAINTENANT).taches, 0)
})

test('« comparé à d\'habitude » : il faut 2 tâches d\'avant, la tâche elle-même et le labo exclus', () => {
  const t1 = tache({ jetons: 10000 }), t2 = tache({ jetons: 20000 }), lab = tache({ jetons: 90000, labo: true })
  assert.equal(C.habitude({ taches: [t1] }, 'etudes', 'redac', 'x', 30000), null)
  const h = C.habitude({ taches: [t1, t2, lab] }, 'etudes', 'redac', 'x', 30000)
  assert.deepEqual([h.moyenne, h.ratio, h.taches], [15000, 2, 2])
})

test('Haiku contre Sonnet : combien de fois plus cher, lequel est plus rapide', () => {
  const r = C.comparer({ coutUSD: 0.0005, duree: 9000 }, { coutUSD: 0.006, duree: 5000 })
  assert.equal(Math.round(r.ratioCout), 12)
  assert.deepEqual([r.plusRapide, r.ecartSecondes], ['sonnet', 4])
})

test('conseil : deux 👎 sur les trois dernières → corriger sa fiche', () => {
  const carnet = { taches: [tache({ avis: 'pasbien', date: il(50) }), tache({ avis: 'bien', date: il(40) }), tache({ avis: 'pasbien', date: il(30) })] }
  const c = C.conseils(carnet, [REDAC], MAINTENANT)
  assert.equal(c[0].cle, 'fiche')
  assert.match(c[0].texte, /2 réponses à revoir sur les \d dernières de Rédac/)
})

test('conseil : 3 petites tâches en moins de 30 min → regrouper, avec SON coût d\'entrée', () => {
  const carnet = { taches: [tache({ date: il(25), lu: 12700 }), tache({ date: il(15), lu: 12900 }), tache({ date: il(5), lu: 13100 })] }
  const c = C.conseils(carnet, [REDAC], MAINTENANT).find(x => x.cle === 'regrouper')
  assert.ok(c)
  assert.match(c.texte, /12\s700 tokens/)
  // espacées d'une heure : pas de conseil « regrouper »
  const lent = { taches: [tache({ date: il(180) }), tache({ date: il(120) }), tache({ date: il(60) })] }
  assert.ok(!C.conseils(lent, [REDAC], MAINTENANT).some(x => x.cle === 'regrouper'))
})

test('conseil : un collègue sur Sonnet à qui tout réussit → essayer Haiku', () => {
  const sonnet = { ...REDAC, modele: 'sonnet' }
  const carnet = { taches: [tache({ avis: 'bien', date: il(300) }), tache({ avis: 'bien', date: il(200) }), tache({ date: il(100) })] }
  assert.ok(C.conseils(carnet, [sonnet], MAINTENANT).some(x => x.cle === 'haiku'))
  assert.ok(!C.conseils(carnet, [REDAC], MAINTENANT).some(x => x.cle === 'haiku'), 'déjà sur Haiku')
})

test('conseil : des tâches espacées de plus d\'une heure → les enchaîner', () => {
  const carnet = { taches: [il(600), il(450), il(300), il(150)].map(d => tache({ date: d })) }
  assert.ok(C.conseils(carnet, [REDAC], MAINTENANT).some(x => x.cle === 'enchainer'))
  const serrees = { taches: [il(40), il(30), il(20), il(10)].map(d => tache({ date: d, ecrit: 900 })) }
  assert.deepEqual(C.conseils(serrees, [REDAC], MAINTENANT), [])
})
