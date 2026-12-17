// Tests du lien avec Claude Code. Lancer : node --test (dans app/)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const CC = require('../claude-code')

test('connexion : seul le code 0 de « claude auth status » compte, et on ne garde ni e-mail ni organisation', () => {
  const sortie = JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'Pro', email: 'x@y.z', orgName: 'Org' })
  const r = CC.resumerConnexion(0, sortie)
  assert.deepEqual(r, { connecte: true, methode: 'claude.ai', abonnement: 'pro' })
  assert.equal(CC.resumerConnexion(1, sortie).connecte, false)
  assert.equal(CC.resumerConnexion(0, JSON.stringify({ loggedIn: false, authMethod: 'none' })).connecte, false)
  assert.equal(CC.resumerConnexion(1, 'pas du JSON').connecte, false)
})

test('compte : l\'offre gratuite n\'inclut pas Claude Code ; rien à dire tant qu\'on n\'est pas connecté', () => {
  assert.equal(CC.compteAdapte({ connecte: true, abonnement: 'free' }), false)
  assert.equal(CC.compteAdapte({ connecte: true, abonnement: 'max' }), true)
  assert.equal(CC.compteAdapte({ connecte: false, abonnement: '' }), null)
})

test('état : pas installé / installé mais pas connecté / tout est bon — et la clé API est signalée', async () => {
  const absent = await CC.lireEtat({ env: {}, trouver: () => null })
  assert.equal(absent.resume.installe, false)

  const sansConnexion = await CC.lireEtat({
    env: {}, trouver: () => '/x/claude',
    lancer: async (_c, a) => a[0] === '--version' ? { code: 0, sortie: '2.1.326 (Claude Code)' } : { code: 1, sortie: '{"loggedIn":false,"authMethod":"none"}' },
  })
  assert.deepEqual([sansConnexion.resume.installe, sansConnexion.resume.version, sansConnexion.resume.connecte], [true, '2.1.326', false])

  const ok = await CC.lireEtat({
    env: { ANTHROPIC_API_KEY: 'sk-…' }, trouver: () => '/x/claude',
    lancer: async (_c, a) => a[0] === '--version' ? { code: 0, sortie: '2.1.326 (Claude Code)' } : { code: 0, sortie: '{"loggedIn":true,"authMethod":"api_key"}' },
  })
  assert.equal(ok.resume.connecte, true)
  assert.equal(ok.resume.adapte, true)
  assert.equal(ok.resume.cleApi, true)
  assert.ok(!JSON.stringify(ok.resume).includes('sk-'), 'la clé elle-même ne part jamais vers la page')
})

test('un programme trouvé mais qui ne répond pas = pas installé (installation cassée)', async () => {
  const r = await CC.lireEtat({ env: {}, trouver: () => '/x/claude', lancer: async () => ({ code: -1, sortie: '' }) })
  assert.equal(r.resume.installe, false)
  assert.equal(r.chemin, null)
})

test('Windows + npm : on retrouve le vrai claude.exe derrière le raccourci claude.cmd, sans le lancer', () => {
  const W = path.win32 // un PC Windows, même quand le test tourne sur un Mac
  const npm = W.join('C:\\Users\\sam\\AppData\\Roaming', 'npm')
  const exe = W.join(npm, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe')
  const fichiers = new Set([W.join(npm, 'claude.cmd'), exe])
  const lire = () => '@ECHO off\r\n"%~dp0\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe"   %*\r\n'
  assert.equal(CC.exeDuRaccourciNpm({ APPDATA: 'C:\\Users\\sam\\AppData\\Roaming' }, f => fichiers.has(f), lire), exe)
})

test('les commandes officielles d\'installation (doc Anthropic, installeur natif)', () => {
  assert.equal(CC.commandeInstallation('win32'), 'irm https://claude.ai/install.ps1 | iex')
  assert.equal(CC.commandeInstallation('darwin'), 'curl -fsSL https://claude.ai/install.sh | bash')
})

test('fenêtre visible : PowerShell à part sous Windows, fichier .command sur Mac ; la commande est fixe', () => {
  const appels = []
  const lancer = (exe, args, o) => { appels.push({ exe, args, o }); return { unref() {} } }
  CC.installer({ systeme: 'win32', lancer })
  assert.equal(appels[0].exe, 'powershell.exe')
  assert.ok(appels[0].args.at(-1).startsWith('irm https://claude.ai/install.ps1 | iex;'))
  assert.equal(appels[0].o.windowsHide, false)

  const ecrits = {}
  CC.connecter("/Users/sam/.local/bin/cl'aude", { systeme: 'darwin', lancer, ecrire: (f, t) => { ecrits[f] = t }, dossier: '/tmp' })
  const [fichier, texte] = Object.entries(ecrits)[0]
  assert.ok(fichier.endsWith('openspace-claude-code.command'))
  assert.match(texte, /'\/Users\/sam\/\.local\/bin\/cl'\\''aude' auth login/)
  assert.deepEqual(appels[1].args.slice(0, 2), ['-a', 'Terminal'])
})
