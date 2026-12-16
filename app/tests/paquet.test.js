// Tests : l'installeur contient bien tout ce dont l'appli a besoin. Lancer : node --test (dans app/)
// (Le 2026-12-16, cinq modules manquaient à la liste : l'appli installée aurait planté.)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const APP = path.join(__dirname, '..')
const pkg = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8'))

/** Tous les fichiers locaux chargés depuis main.js et preload.js (require), et par index.html (script). */
function necessaires() {
  const vus = new Set()
  const suivre = f => {
    if (vus.has(f)) return
    vus.add(f)
    const texte = fs.readFileSync(path.join(APP, f), 'utf8')
    for (const m of texte.matchAll(/require\(\s*'\.\/([^']+)'\s*\)/g)) suivre(m[1].endsWith('.js') ? m[1] : m[1] + '.js')
  }
  suivre('main.js'); suivre('preload.js')
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8')
  for (const m of html.matchAll(/<script src="([^"]+)"/g)) vus.add(m[1])
  for (const m of html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)) vus.add(m[1])
  vus.add('index.html')
  return [...vus].sort()
}

test('chaque fichier chargé par l\'appli est dans la liste de l\'installeur', () => {
  const manquants = necessaires().filter(f => !pkg.build.files.includes(f))
  assert.deepEqual(manquants, [], 'à ajouter dans build.files de package.json')
})

test('les outils de construction et les tests restent hors de l\'installeur', () => {
  for (const f of pkg.build.files) assert.ok(!/^(tests\/|construire-paquet|preparer-transfert|build\/)/.test(f), f)
})

test('la licence : GPL-3.0, et son texte voyage avec l\'appli installée', () => {
  assert.equal(pkg.license, 'GPL-3.0-or-later')
  assert.ok(fs.readFileSync(path.join(APP, '..', 'LICENSE'), 'utf8').includes('GNU GENERAL PUBLIC LICENSE\n                       Version 3, 29 June 2007'))
  assert.deepEqual(pkg.build.extraResources, [{ from: '../LICENSE', to: 'LICENSE.txt' }])
})
