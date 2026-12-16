// Tests du catalogue des autres IA. Lancer : node --test (dans app/)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const C = require('../connecteurs')

const dossierTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'openspace-ia-'))

test('on trouve un .exe dans le PATH ; un .cmd est ignoré sous Windows (pas de console)', () => {
  // dossiers absolus valides sur tout système (« C:\\a » sous Windows, « /a » sur Mac) :
  // un « C: » couperait le PATH en deux sur Mac, où le séparateur est « : »
  const [A, B] = [path.resolve('/a'), path.resolve('/b')]
  const presents = new Set([path.join(A, 'codex.cmd'), path.join(B, 'agy.exe')])
  const existe = f => presents.has(f)
  const env = { PATH: [A, B].join(path.delimiter) }
  assert.equal(C.trouverExe('agy', env, existe, [], true), path.join(B, 'agy.exe'))
  assert.equal(C.trouverExe('codex', env, existe, [], true), null)
})

test('le dossier de l\'installeur officiel de Codex est connu', () => {
  const c = C.CATALOGUE.find(x => x.cle === 'codex')
  assert.deepEqual(c.dossiers({ LOCALAPPDATA: 'C:\\L' }), [require('node:path').join('C:\\L', 'Programs', 'OpenAI', 'Codex', 'bin')])
})

test('les dossiers connus complètent le PATH (installeur officiel d\'agy)', () => {
  const f = path.join('C:\\L', 'agy', 'bin', 'agy.exe')
  assert.equal(C.trouverExe('agy', { PATH: '' }, x => x === f, [path.join('C:\\L', 'agy', 'bin')], true), f)
})

test('rien n\'est actif sans l\'accord de l\'utilisateur', () => {
  const racine = dossierTemp()
  const trouves = { antigravity: { mode: 'officiel', chemin: 'x' } }
  assert.deepEqual(C.disponibles(trouves, C.lireChoix(racine)), {})
  C.activer(racine, 'antigravity', true)
  assert.deepEqual(Object.keys(C.disponibles(trouves, C.lireChoix(racine))), ['antigravity'])
  C.activer(racine, 'antigravity', false)
  assert.deepEqual(C.disponibles(trouves, C.lireChoix(racine)), {})
  assert.deepEqual(C.lireChoix(racine).vues, ['antigravity'])
})

test('une IA acceptée mais pas installée n\'est pas proposée', () => {
  assert.deepEqual(C.disponibles({}, { actives: ['codex'], vues: [] }), {})
})

test('une clé inconnue ou un fichier trafiqué ne donnent rien', () => {
  const racine = dossierTemp()
  C.activer(racine, '../../evil', true)
  fs.writeFileSync(path.join(racine, C.FICHIER_CHOIX), JSON.stringify({ actives: ['codex', 'rm -rf', 42], vues: 'x' }))
  assert.deepEqual(C.lireChoix(racine), { actives: ['codex'], vues: [] })
})

test('la passerelle perso ne sert que si le CLI officiel est absent', async () => {
  const perso = path.join('C:\\Docs', 'agy.ps1')
  const r = await C.detecter({ env: { PATH: '' }, existe: f => f === perso, passerellePerso: perso })
  assert.deepEqual(r, { antigravity: { mode: 'perso', chemin: perso } })
})

test('Mac : on cherche aussi dans ~/.local/bin et Homebrew (le Finder ne donne pas le PATH)', () => {
  const d = C.dossiersCommuns({ HOME: '/Users/sam' }, false)
  assert.ok(d.includes(path.join('/Users/sam', '.local', 'bin')))
  assert.ok(d.includes('/opt/homebrew/bin'))
  const agy = path.join('/Users/sam', '.local', 'bin', 'agy')
  assert.equal(C.trouverExe('agy', { PATH: '/usr/bin' }, f => f === agy, d, false), agy)
})

test('Mac : l\'appli récupère le PATH du Terminal (sinon claude et Node sont invisibles depuis le Finder)', () => {
  const vus = []
  const faux = (shell, args) => { vus.push(shell, args[0]); return 'Bienvenue !\n__OPENSPACE_PATH__/Users/sam/.nvm/versions/node/v26/bin:/opt/homebrew/bin:/usr/bin__OPENSPACE_PATH__' }
  const env = { SHELL: '/bin/zsh', PATH: '/usr/bin:/bin' }
  assert.equal(C.heriterPathDuTerminal(env, faux, 'darwin'), true)
  assert.deepEqual(vus, ['/bin/zsh', '-ilc'])
  assert.equal(env.PATH, '/Users/sam/.nvm/versions/node/v26/bin:/opt/homebrew/bin:/usr/bin:/bin')
})

test('PATH du Terminal : rien sous Windows, et un shell muet ou en panne ne casse rien', () => {
  const env = { PATH: 'C:\\Windows' }
  assert.equal(C.heriterPathDuTerminal(env, () => { throw new Error('jamais appelé') }, 'win32'), false)
  assert.equal(C.heriterPathDuTerminal(env, () => { throw new Error('délai dépassé') }, 'darwin'), false)
  assert.equal(C.heriterPathDuTerminal(env, () => 'rien', 'darwin'), false)
  assert.equal(env.PATH, 'C:\\Windows')
})
