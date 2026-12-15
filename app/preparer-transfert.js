// Prépare le colis à emporter sur un Mac pour y fabriquer l'installeur Mac.
// Lancer : node preparer-transfert.js (dans app/)
// → livrables/openspace-sources-<version>.zip
//
// Le colis contient UNIQUEMENT de quoi reconstruire : le code, les tests, les
// outils de fabrication, l'icône, la mémoire du projet et le mode d'emploi.
// Pas de node_modules (le Mac télécharge ses propres versions, pour Mac),
// pas de livrables, pas de maquettes, rien de personnel.
// Outil de CONSTRUCTION : ce fichier n'entre pas dans le paquet (voir build.files).
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const APP = __dirname
const RACINE = path.join(APP, '..')
const { version, build } = require('./package.json')

const AUSSI = ['package-lock.json', '.gitignore', 'construire-paquet.js', 'preparer-transfert.js', 'tests', 'build']
const fichiersApp = [...new Set([...build.files, ...AUSSI])].filter(f => fs.existsSync(path.join(APP, f)))

// on assemble dans un dossier temporaire « openspace/ », puis on zippe
const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'openspace-colis-'))
const colis = path.join(tmp, 'openspace')
for (const f of fichiersApp) fs.cpSync(path.join(APP, f), path.join(colis, 'app', f), { recursive: true })
// noms sans accent dans le colis : un .zip garde mal les accents d'un système à l'autre
for (const [f, dans] of [['mémoireOpenSpace.md', 'memoire-OpenSpace.md'], ['LISEZMOI-MAC.md', 'LISEZMOI-MAC.md']]) {
  if (fs.existsSync(path.join(RACINE, f))) fs.cpSync(path.join(RACINE, f), path.join(colis, dans))
}

const sortie = path.join(RACINE, 'livrables', `openspace-sources-${version}.zip`)
fs.mkdirSync(path.dirname(sortie), { recursive: true })
fs.rmSync(sortie, { force: true })
// tar (fourni avec Windows 10+ et macOS) fabrique un .zip grâce à -a.
// Sous Windows, on vise celui de Windows : un autre tar (Git Bash) lirait
// « C: » comme une adresse réseau.
const TAR = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar'
execFileSync(TAR, ['-a', '-c', '-f', sortie, 'openspace'], { cwd: tmp })
fs.rmSync(tmp, { recursive: true, force: true })

console.log('Colis prêt : ' + sortie)
console.log('Contenu : ' + fichiersApp.join(', ') + ', memoire-OpenSpace.md, LISEZMOI-MAC.md')
