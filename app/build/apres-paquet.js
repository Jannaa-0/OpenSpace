// Après l'assemblage du paquet, avant l'installeur (crochet « afterPack »
// d'electron-builder). Outil de CONSTRUCTION : n'entre pas dans le paquet.
//
// default_app.asar : la petite appli de démonstration d'Electron. Elle est
// recopiée quand on réutilise l'Electron de node_modules (Windows) ; elle ne
// sert à rien dans OpenSpace, on la retire.
'use strict'
const fs = require('node:fs')
const path = require('node:path')

exports.default = async function apresPaquet(context) {
  const nom = context.packager.appInfo.productFilename
  const ressources = context.electronPlatformName === 'darwin'
    ? path.join(context.appOutDir, `${nom}.app`, 'Contents', 'Resources')
    : path.join(context.appOutDir, 'resources')
  fs.rmSync(path.join(ressources, 'default_app.asar'), { force: true })
}
