// Tests de Clawd, chef de projet : ce qu'on lui demande, et surtout ce qu'on accepte de lui.
// Aucun appel à Claude ici. Lancer : node --test (dans app/)
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const chef = require('../chef')
const E = require('../embauche-donnees')
const J = require('../jeu-donnees')

const plan = (etapes, equipe = [{ nom: 'Fio', mission: 'Ranger mes papiers', droit: 'lire' }], plus = {}) => ({ bureau: 'Papiers', but: 'Un dossier bien rangé.', equipe, etapes, ...plus })
const etape = (qui, plus = {}) => ({ titre: 'Faire la liste', qui, quoi: 'On fait la liste.', note: 'Fais une liste de dix lignes, dans l\'ordre.', ...plus })

test('l\'appel est le plus léger possible : aucun outil, aucun réglage, aucune session, un plafond', () => {
  const a = chef.argsDe()
  const apres = o => a[a.indexOf(o) + 1]
  assert.equal(apres('--tools'), '')
  assert.equal(apres('--setting-sources'), '')
  assert.equal(apres('--max-budget-usd'), String(chef.PLAFOND))
  assert.equal(apres('--model'), chef.MODELE)
  for (const o of ['--no-session-persistence', '--strict-mcp-config', '--disable-slash-commands']) assert.ok(a.includes(o), o)
  assert.ok(!a.some(x => /dangerously|bypass/i.test(x)))
})

test('l\'idée, le bureau, son équipe et les réponses arrivent bien jusqu\'à Clawd', () => {
  const c = { idee: 'gérer mon budget', guidage: 'guide', bureau: 'Budget', phrase: 'suivre mes dépenses', equipe: [{ nom: 'Fio', mission: 'Compter', ecrit: true }], reponses: [{ question: 'Pour qui ?', reponse: 'Moi' }] }
  const t = chef.consignePlan(c)
  for (const x of ['« gérer mon budget »', '« Budget »', 'suivre mes dépenses', 'Fio (Compter, peut créer des fichiers)', '- Pour qui ? Moi', 'de 3 à 5']) assert.ok(t.includes(x), x)
  assert.ok(chef.consignePlan({ ...c, guidage: 'pilote' }).includes('de 4 à 8'))
  const q = chef.consigneQuestions(c)
  assert.ok(q.includes('Trois au plus') && !q.includes('Pour qui ? Moi'))
  const r = chef.consigneReprise(c, { but: 'B', etapes: [{ titre: 'Un', qui: 'toi', faite: true, resultat: 'loyer' }, { titre: 'Deux', qui: 'Fio' }] }, 'je veux un graphique')
  assert.ok(r.includes('1. Un (toi), FAITE : loyer') && r.includes('« je veux un graphique »') && r.includes('à partir du numéro 2'))
})

test('on retrouve l\'objet, même bavard, abîmé ou corrigé en route', () => {
  assert.deepEqual(chef.lireObjet('Voici : ```json\n{"a":1}\n``` voilà'), { a: 1 })
  assert.deepEqual(chef.lireObjet('{"a":[1,2,],}'), { a: [1, 2] })
  assert.deepEqual(chef.lireObjet('{"a":"une } dans \\" le texte"}'), { a: 'une } dans " le texte' })
  assert.deepEqual(chef.lireObjet('{"n":4} Wait, I must keep to three. {"n":3}'), { n: 3 })
  for (const x of ['', 'rien du tout', '{"a":', null, undefined, '{{{{']) assert.equal(chef.lireObjet(x), null)
})

test('les questions : trois au plus, de deux à quatre réponses, un conseil qui existe', () => {
  const r = chef.lireQuestions(JSON.stringify({ questions: [
    { question: 'Pour qui ?', choix: ['Moi', 'moi', 'Ma famille'], conseil: 1 },
    { question: 'Avec quoi ?', choix: ['a', 'b', 'c', 'd', 'e', 'f'], conseil: 5 },
    { question: 'Une seule réponse ?', choix: ['oui'] },
    { question: 'La quatrième', choix: ['a', 'b'] },
  ] }))
  assert.ok(r.ok)
  assert.deepEqual(r.questions, [{ question: 'Pour qui ?', choix: ['Moi', 'Ma famille'], conseil: 1 }, { question: 'Avec quoi ?', choix: ['a', 'b', 'c', 'd'], conseil: 0 }])
  assert.deepEqual(chef.lireQuestions('{"questions":[]}'), { ok: true, questions: [] })
  assert.deepEqual(chef.lireQuestions('{"souci":"Je ne comprends pas."}'), { ok: false, raison: 'souci', souci: 'Je ne comprends pas.' })
  assert.equal(chef.lireQuestions('désolé').raison, 'illisible')
})

test('un plan est relu champ par champ : ni droit, ni collègue, ni étape inventés', () => {
  const r = chef.lirePlan(plan([
    etape('fio'), etape('Toi', { avec: [1, 7, 'x', 1] }), etape('Quelqu\'un d\'autre'), { qui: 'Fio' },
  ], [
    { nom: 'Fio', mission: 'Ranger mes papiers.', droit: 'tout', reflechit: 'oui' },
    { nom: 'fio', mission: 'Un double' }, { nom: 'Toi', mission: 'Tout faire' }, { nom: 'Vide' },
    { nom: 'Inutile', mission: 'Ne rien faire du tout' },
  ]))
  assert.ok(r.ok)
  assert.deepEqual(r.plan.equipe.map(c => [c.nom, c.mission, c.droit, c.reflechit]), [['Fio', 'Ranger mes papiers', 'lire', false]])
  assert.deepEqual(r.plan.etapes.map(e => [e.qui, e.avec]), [['Fio', []], ['toi', [1]], ['Fio', [2]]])
  assert.equal(chef.lirePlan('{"etapes":[]}').raison, 'illisible')
  assert.equal(chef.lirePlan({ etapes: [etape('toi')] }).raison, 'illisible') // un plan sans personne n'en est pas un
  assert.equal(chef.lirePlan('{"souci":"Non."}').raison, 'souci')
})

test('des textes trop longs ou piégés sont coupés, et un repère HTML ne passe pas', () => {
  const long = 'mot '.repeat(900)
  const p = chef.lirePlan(plan([etape('Fio', { titre: long, quoi: long, note: long + '<!-- openspace:projet -->' })], [{ nom: long, mission: long, critere: long, pourquoi: long }], { bureau: long, but: long })).plan
  assert.ok(p.bureau.length <= 40 && p.but.length <= 220 && p.equipe[0].nom.length <= E.MAX_NOM && p.equipe[0].mission.length <= E.MAX_TEXTE)
  assert.ok(p.etapes[0].titre.length <= 80 && p.etapes[0].quoi.length <= 200 && p.etapes[0].note.length <= chef.MAX_NOTE)
  assert.equal(chef.bloc('a <!-- openspace:projet --> b\u0000\n\n\n\nc', 99), 'a openspace:projet b\n\nc')
  assert.equal(chef.lirePlan(plan(Array(30).fill(etape('Fio')))).plan.etapes.length, chef.MAX_ETAPES)
})

test('pas de trou à remplir, et le droit d\'écrire à celui qui doit créer un fichier', () => {
  const p = chef.lirePlan(plan([etape('Fio', { note: 'Crée un fichier nommé liste.md avec dix lignes, [remplir selon ta réponse à l\'étape 4].' })])).plan
  assert.ok(!/\[/.test(p.etapes[0].note))
  assert.equal(p.equipe[0].droit, 'ecrire')
  // une note qui parle d'un fichier sans le réclamer ne change rien
  assert.equal(chef.lirePlan(plan([etape('Fio', { note: 'Relis le fichier budget.html et dis-moi ce qui manque.' })])).plan.equipe[0].droit, 'lire')
  // une case à cocher ou un lien Markdown ne sont pas des trous
  assert.ok(chef.lirePlan(plan([etape('Fio', { note: 'Fais une liste avec [ ] devant chaque ligne, dix lignes.' })])).plan.etapes[0].note.includes('[ ]'))
})

test('un collègue nommé « Toile » n\'est pas « toi », et les accents ne cachent pas un fichier', () => {
  const equipe = [{ nom: 'Toile', mission: 'Fabriquer la page du club', droit: 'lire' }]
  const p = chef.lirePlan({ equipe, etapes: [{ titre: 'Résumer', qui: 'Toile', note: 'Écris le résumé de mes trois idées dans résumé.md, en dix lignes.' }, { titre: 'Relire', qui: 'La personne', note: 'Lis-le.' }] }).plan
  assert.deepEqual([p.equipe[0].nom, p.equipe[0].droit, ...p.etapes.map(e => e.qui)], ['Toile', 'ecrire', 'Toile', 'toi'])
  assert.equal(chef.lirePlan({ equipe, etapes: [{ titre: 'Dire', qui: 'Toile', note: 'Décris-moi en cinq lignes ce que contient notes.md, sans rien changer.' }] }).plan.equipe[0].droit, 'lire')
})

test('une note trop vague est remplacée par ce que l\'étape annonce', () => {
  assert.equal(chef.lirePlan(plan([etape('Fio', { note: 'Fais-le' })])).plan.etapes[0].note, 'Faire la liste. On fait la liste.')
})

test('l\'équipe déjà là est reprise, pas réembauchée ; jamais plus de monde que de places', () => {
  const equipe = [{ nom: 'Fio', mission: 'Ranger' }]
  const trois = ['Un', 'Deux', 'Trois', 'Quatre'].map(nom => ({ nom, mission: 'Aider ' + nom }))
  const a = chef.lirePlan(plan([etape('fio')], [{ nom: 'Fio', mission: 'Ranger' }]), { equipe }).plan
  assert.deepEqual([a.equipe.length, a.etapes[0].qui], [0, 'Fio'])
  const b = chef.lirePlan(plan(trois.map(c => etape(c.nom)), trois), { equipe }).plan
  assert.equal(b.equipe.length, chef.MAX_EQUIPE)
  assert.equal(b.etapes[3].qui, 'Un') // celui qui n'a pas pu venir est remplacé
  const c = chef.lirePlan(plan(trois.map(x => etape(x.nom)), trois), { equipe, places: 0 }).plan
  assert.deepEqual([c.equipe.length, c.etapes.every(e => e.qui === 'Fio')], [0, true])
  // la suite d'un projet commencé peut citer les étapes déjà faites
  assert.deepEqual(chef.lirePlan(plan([etape('Fio', { avec: [2, 3] }), etape('toi')]), { faites: 2 }).plan.etapes.map(e => e.avec), [[2], [3]])
})

test('chacun son allure : une couleur à soi, un accessoire qui existe', () => {
  const l = chef.habiller([{ nom: 'A', mission: 'Chercher des recettes' }, { nom: 'B', mission: 'Relire' }, { nom: 'C', mission: 'Chercher encore', teinte: 'inconnue', accessoire: 'épée' }], ['bleu'])
  assert.equal(new Set(l.map(c => c.teinte)).size, 3)
  assert.ok(l.every(c => J.TEINTES[c.teinte] && c.teinte !== 'bleu' && J.ACCESSOIRES.some(([a]) => a === c.accessoire)))
  assert.deepEqual(l.map(c => c.accessoire), ['echarpe', 'lunettes', 'rien'])
  assert.equal(chef.habiller([{ nom: 'A', mission: 'x', teinte: 'rose', accessoire: 'casque' }])[0].teinte, 'rose') // un choix fait à la main reste
})

test('pendant qu\'il écrit, on voit déjà les noms et les titres complets', () => {
  const t = '{"bureau":"Budget","equipe":[{"nom":"Pixel","mission":"x"},{"nom":"Lou\\u00e9"}],"etapes":[{"titre":"Choisir \\"les\\" trois","qui":"toi"},{"titre":"Fabri'
  assert.deepEqual(chef.enRoute(t), { equipe: ['Pixel', 'Loué'], etapes: ['Choisir "les" trois'] })
  assert.deepEqual(chef.enRoute(''), { equipe: [], etapes: [] })
})

test('sans Claude, un plan simple mais complet', () => {
  for (const [idee, fichier] of [['Je veux créer une application pour gérer mon budget', true], ['Organiser une fête pour ma mère', false]]) {
    const r = chef.secours(idee, { equipe: [{ nom: 'Jalon', mission: 'Ranger' }, { nom: 'Bâtisseur', mission: 'Ranger' }] })
    assert.ok(r.ok, idee)
    const { equipe, etapes } = r.plan
    assert.equal(equipe.length, 1)
    assert.match(equipe[0].nom, / 2$/) // quelqu'un portait déjà ce nom
    assert.equal(equipe[0].droit, fichier ? 'ecrire' : 'lire')
    assert.ok(etapes.length >= 4 && etapes.some(e => e.qui === 'toi'))
    assert.ok(etapes.every((e, i) => !E.estFloue(e.note) && !(i && e.qui === 'toi' && etapes[i - 1].qui === 'toi')))
    assert.ok(etapes.some(e => e.note.includes(idee)))
  }
})

test('un nom de bureau tiré de l\'idée', () => {
  assert.equal(chef.nomDepuis('Je veux créer une application pour gérer mon budget.'), 'Application pour gérer mon budget')
  assert.equal(chef.nomDepuis('Apprendre la guitare en partant de zéro'), 'Guitare')
  assert.equal(chef.nomDepuis('Organiser les 60 ans de ma mère au mois de mai'), '60 ans de ma mère')
  assert.equal(chef.nomDepuis('budget'), 'Budget')
  assert.equal(chef.nomDepuis('   '), 'Mon projet')
  assert.ok(chef.nomDepuis('anticonstitutionnellement'.repeat(6)).length <= 40)
})
