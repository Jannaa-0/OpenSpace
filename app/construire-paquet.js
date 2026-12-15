// Fabrique l'installeur d'OpenSpace pour le système sur lequel on est.
// Lancer : npm run paquet (dans app/)
//   - sous Windows → livrables/OpenSpace-Setup-<version>.exe
//   - sur un Mac   → livrables/OpenSpace-<version>-mac.dmg (Intel + Apple)
// Un installeur Mac ne se fabrique QUE sur un Mac (refus d'electron-builder).
// Outil de CONSTRUCTION : ce fichier n'entre pas dans le paquet (voir build.files).
'use strict'
const path = require('node:path')
const fs = require('node:fs')
process.env.ELECTRON_BUILDER_CACHE = path.join(__dirname, '..', '.cache-construction')

const builder = require('electron-builder')
const mac = process.platform === 'darwin'
const LIVRABLES = path.join(__dirname, '..', 'livrables')
const ATELIER_MAC = path.join(LIVRABLES, 'fabrication-mac.nosync')

if (!fs.existsSync(path.join(__dirname, 'build', 'icon.png'))) {
  console.warn('⚠️  Pas d\'icône (build/icon.png) : l\'icône d\'Electron sera utilisée.')
}

const options = mac
  ? {
      // universal: sans ce drapeau, la liste ['dmg'] écrase l'arch « universal » de
      // package.json et on obtient un .dmg pour le seul processeur du Mac qui fabrique
      mac: ['dmg'], universal: true, publish: 'never',
      // sans ça, le moteur Electron téléchargé irait dans ~/Library/Caches/electron :
      // on le garde dans le dossier du projet, comme le reste
      config: {
        electronDownload: { cache: path.join(process.env.ELECTRON_BUILDER_CACHE, 'electron') },
        // fabrication dans un dossier « .nosync » : si le projet est dans un Documents
        // synchronisé par iCloud, iCloud marque les .app/.framework (info Finder) et
        // codesign refuse alors de signer. Le .dmg fini est ensuite rangé dans livrables/.
        directories: { output: ATELIER_MAC },
      },
    }
  : {
      win: ['nsis'], publish: 'never',
      // sous Windows, on réutilise l'Electron déjà installé : aucun téléchargement.
      // S'il manque (npm récent qui n'a pas lancé l'installation d'Electron),
      // l'outil télécharge le sien, rangé lui aussi dans .cache-construction.
      config: fs.existsSync(path.join(__dirname, 'node_modules', 'electron', 'dist', 'electron.exe'))
        ? { electronDist: 'node_modules/electron/dist' }
        : { electronDownload: { cache: path.join(process.env.ELECTRON_BUILDER_CACHE, 'electron') } },
    }

// Le suffixe .nosync ne suffit plus (macOS 14+) : on pose en plus l'attribut officiel
// qui exclut un dossier d'iCloud Drive. Sans effet si le projet n'est pas dans iCloud.
if (mac) {
  fs.mkdirSync(ATELIER_MAC, { recursive: true })
  require('node:child_process').execFileSync('xattr', ['-w', 'com.apple.fileprovider.ignore#P', '1', ATELIER_MAC])
}

// sur Mac, on sort le .dmg (et sa carte .blockmap) de l'atelier vers livrables/
const ranger = fichiers => !mac ? fichiers : fichiers.map(f => {
  if (path.dirname(f) !== ATELIER_MAC) return f
  const dest = path.join(LIVRABLES, path.basename(f))
  fs.rmSync(dest, { force: true })
  fs.renameSync(f, dest)
  return dest
})

builder.build(options)
  .then(ranger)
  .then(fichiers => console.log('\nPaquet prêt :\n' + fichiers.map(f => '  ' + f).join('\n')))
  .catch(e => { console.error('Échec de la fabrication :', e.message); process.exit(1) })
