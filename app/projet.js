// OpenSpace 3 — Clawd, chef de projet. On arrive avec une idée ; il pose deux ou
// trois questions, propose une équipe et des étapes, puis on avance une étape
// après l'autre. Trois façons de faire : il décide, on décide ensemble, ou il se
// tait. Rien ne part et rien ne s'écrit sans un clic.
;(function () {
  'use strict'
  const { el, icone, bouton, rond, choix, champ, texte, mettreEnPage, tasses, typo } = window.Papier
  const J = window.Jeu, E = window.Embauche, M = window.Monde, S = window.Sons, I = window.Interface, api = window.openspace

  const NIVEAUX = [
    ['guide', 'Guide-moi', 'Débutant', 'Tu donnes ton idée. Je choisis l\'équipe et les étapes, et je te dis quoi faire à chaque fois.'],
    ['ensemble', 'On décide ensemble', 'Normal', 'Je propose un plan. Tu changes ce que tu veux avant de dire oui.'],
    ['pilote', 'Je pilote', 'Expert', 'Tu composes tes bureaux, ton équipe et ton plan. Je ne parle que si tu m\'appelles.'],
  ]
  const D = () => I.donnees()
  const guidage = () => I.guidage()
  const projet = cle => (D().projets || {})[cle] || null
  const bureau = cle => (D().etat.pieces.find(p => p.cle === cle) || {}).nom || ''
  const prochaine = p => p && p.etapes.find(e => !e.faite)
  const minuscule = t => t ? t[0].toLocaleLowerCase('fr') + t.slice(1) : ''
  const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`
  const DROITS = [['lire', 'Seulement lire'], ['ecrire', 'Créer des fichiers'], ['web', 'Chercher sur internet']]
  const PEUT = { lire: 'peut lire les fichiers du bureau', ecrire: 'peut créer des fichiers', web: 'peut chercher sur internet' }
  /** Entrée envoie, Maj + Entrée passe à la ligne. */
  const entree = action => e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); action() } }

  // ---------------------------------------------------------------------------
  //  Les trois niveaux : plus il y en a dans l'image, moins Clawd s'en mêle
  // ---------------------------------------------------------------------------
  const FIGURANTS = [{ teinte: 'bleu', accessoire: 'casque' }, { teinte: 'olive', accessoire: 'lunettes' }, { teinte: 'prune', accessoire: 'rien' }]
  const visages = n => el('span.troupe', (n === 'guide' ? [M.portrait({}, true)] : n === 'ensemble' ? [M.portrait(FIGURANTS[0]), M.portrait({}, true)] : FIGURANTS.map(a => M.portrait(a))).map(src => el('img', { src, alt: '' })))
  const choisirNiveau = (valeur, change) => choix(NIVEAUX.map(([k, nom, mot, quoi]) => [k, el('span.niveau', visages(k), el('span', el('b', nom), el('em', mot), el('small', quoi)))]), valeur, change, { sorte: 'niveaux', nom: 'Comment avancer' })

  function ecranNiveau({ suite = null } = {}) {
    let v = D().maison.reglages.guidage || 'ensemble'
    I.ouvrir({
      nom: 'niveau', titre: 'Jusqu\'où je t\'aide ?', sous: 'Tu peux changer d\'avis quand tu veux.', portrait: M.portrait({}, true), vue: ['guide'], corps: choisirNiveau(v, x => { v = x }),
      pied: bouton(suite ? 'Continuer' : 'C\'est bon', async () => { await I.regler(J.changerNiveau(guidage(), v)); I.dessiner(); if (suite && v !== 'pilote') suite(); else { I.fermer(); I.mot({ guide: 'Je m\'occupe de tout, tu n\'as qu\'à dire oui.', ensemble: 'Je propose, et on décide ensemble.', pilote: 'Tu as les commandes. Je suis près de la machine à café.' }[v]) } }, { sorte: 'fort' }),
    })
  }

  // ---------------------------------------------------------------------------
  //  Une carte sur la feuille. L'arrivée a la sienne, avec la même signature :
  //  toute la préparation marche des deux côtés.
  // ---------------------------------------------------------------------------
  function surLaFeuille({ titre, sous, corps, suite = 'Continuer', suivre, retour = null, note = '', autres = null, vue = ['guide'] }) {
    const alerte = el('p.avis.rouge', { hidden: true, role: 'alert' })
    const dire = x => { alerte.textContent = typo(x || ''); alerte.hidden = !x }
    const fort = suite && bouton(suite, () => dire.avancer(), { sorte: 'fort' })
    dire.avancer = async () => { if (!fort || fort.disabled) return; fort.disabled = true; const x = await suivre(); fort.disabled = false; dire(x) }
    dire.nommer = t => { if (fort) fort.lastChild.textContent = t }
    const c = I.ouvrir({ nom: 'prepare', titre, sous, portrait: M.portrait({}, true), avant: retour, vue, corps, pied: [alerte, fort, autres, note && el('small', note)] })
    dire.visible = () => c.isConnected && I.surFeuille('prepare')
    return dire
  }

  // ---------------------------------------------------------------------------
  //  Préparer : l'idée, les questions, le plan
  // ---------------------------------------------------------------------------
  let ecoute = null // qui veut voir le plan s'écrire
  api.surDirect(d => { if (d.id === 'clawd' && ecoute) ecoute(d) })

  const ECHEC = {
    occupe: 'Je réfléchis déjà à une autre idée. Laisse-moi finir, puis réessaie.', delai: 'Deux minutes ont passé sans réponse : j\'ai arrêté.',
    plafond: 'Cette idée m\'a demandé plus de réflexion que prévu : je me suis arrêté à ma limite.', illisible: 'Je me suis emmêlé dans mes notes.',
  }
  /** Le plan de la page : des liens entre étapes plutôt que des numéros, pour pouvoir les déplacer. */
  function lier(plan, faites = []) { const toutes = [...faites, ...plan.etapes]; for (const e of plan.etapes) e.liens = (e.avec || []).map(n => toutes[n - 1]).filter(Boolean); return plan }
  function numeroter(plan, faites = []) {
    const toutes = [...faites, ...plan.etapes]
    return {
      bureau: plan.bureau, but: plan.but,
      equipe: plan.equipe.map(({ nom, mission, critere, droit, reflechit, pourquoi, teinte, accessoire }) => ({ nom, mission, critere, droit, reflechit, pourquoi, teinte, accessoire })),
      etapes: plan.etapes.map((e, i) => ({ id: e.id, titre: e.titre, qui: e.qui, quoi: e.quoi, note: e.note, avec: e.liens.map(x => toutes.indexOf(x) + 1).filter(n => n > 0 && n <= faites.length + i).sort((a, b) => a - b) })),
    }
  }

  /**
   * Toute la préparation, d'une carte à l'autre.
   * carte : où l'afficher. cle : un bureau qui existe déjà. projet : on change la suite d'un projet commencé.
   * accepter(s) rend une phrase si ça coince ; libre : l'issue de secours (« juste un bureau »).
   */
  function preparer({ carte = surLaFeuille, cle = '', idee = '', niveau = guidage(), enCours = null, retour = null, libre = null, accepter, chemin = false }) {
    const s = { cle, idee, reponses: [], questions: null, plan: null, source: '' }
    const faites = enCours ? enCours.etapes.filter(e => e.faite) : []
    const chezLui = cle ? D().equipe.filter(c => c.zone === cle) : []
    const vue = cle ? ['piece', cle] : ['guide']
    const fil = n => I.preparer(enCours ? null : { noms: ['Ton idée', 'Quelques questions', 'Le plan', 'Première étape'], ici: n })
    let pourQuestions = '', pourPlan = '', quandMeme = false, relance = false, tour = 0, repeindre = () => {}, repeindreEtapes = () => {}

    // ---- 1. L'idée ----
    function demander(probleme = '') {
      fil(0); I.apercevoir(null)
      const saisie = texte(s.idee, v => { s.idee = v; relance = false; if (c) c('') }, { lignes: 3, max: 400, exemple: 'Je veux créer une application pour gérer mon budget', 'aria-label': 'Ton idée', 'data-viser': true, onkeydown: entree(() => c.avancer()) })
      const c = carte({
        titre: cle ? `Que veux-tu faire dans « ${bureau(cle)} » ?` : 'C\'est quoi, ton idée ?', sous: 'Une phrase suffit, même floue. Le reste, on le trouve ensemble.', vue, retour,
        corps: [saisie,
          el('div.exemples', el('div', { role: 'group', 'aria-label': 'Des exemples' }, el('small', 'Par exemple'), J.PROJETS.map(([court, long]) => el('button', { type: 'button', onclick: () => { saisie.value = long; saisie.dispatchEvent(new Event('input')); saisie.focus() } }, court)))),
          chemin && el('ol.chemin.serre', [['Deux ou trois questions', 'Pour bien comprendre ce que tu veux.'], ['Un plan', 'Combien de collègues, qui fait quoi, et dans quel ordre.'], ['On avance', 'Une étape à la fois. Tu valides, je prépare la suivante.']].map(([t, d], i) => el('li', el('i', String(i + 1)), el('div', el('b', t), el('p', d)))))],
        autres: libre && bouton('Je veux juste un bureau', () => { fil(-1); libre() }, { sorte: 'nu' }),
        note: niveau === 'guide' ? 'Je réfléchis avec Claude. Compte une tasse : ici, ton forfait se mesure en tasses de café.' : 'Je réfléchis avec Claude : en tout, environ une tasse de ton forfait.',
        suivre: () => {
          if (s.idee.trim().length < 3) { saisie.focus(); return 'Écris quelques mots, ou prends un exemple.' }
          if (E.estFloue(s.idee) && !relance) { relance = true; saisie.focus(); return 'Dis-m\'en un tout petit peu plus : tu veux fabriquer quelque chose, apprendre, organiser ?' }
          return interroger()
        },
      })
      if (probleme) c(probleme)
      return ''
    }

    /** Clawd réfléchit : on voit ce qu'il écrit, et on peut l'arrêter. Rend null si on est parti ailleurs. */
    async function reflechir(titre, appel, suite) {
      const moi = ++tour, liste = el('ul.etapes', el('li', 'Je relis ton idée')), attente = el('p.aide', 'Souvent moins d\'une minute.')
      const c = carte({ titre, sous: `« ${s.idee.trim()} »`, corps: [liste, attente], suite: null, vue: ['guide'], autres: bouton('Arrêter', e => { e.currentTarget.disabled = true; api.chefArreter() }, { ic: 'arret' }) })
      ecoute = d => {
        const l = [...d.equipe.map((n, i) => (i ? 'et ' : 'J\'appelle ') + n), ...d.etapes.map((t, i) => `Étape ${faites.length + i + 1} : ${minuscule(t)}`)]
        if (l.length) liste.replaceChildren(...l.map(t => el('li', t)))
      }
      M.reflechir(true); S.jouer('clic')
      const r = await appel()
      M.reflechir(false); ecoute = null
      if (moi !== tour) return null
      if (c.visible && !c.visible()) { // la feuille a été fermée pendant ce temps : on ne la rouvre pas de force
        if (r.ok) I.direClawd('J\'ai fini de réfléchir.', () => suite(r), 'Voir ça'); else I.preparer(null)
        return null
      }
      return r
    }
    /** Ça n'a pas marché : dire quoi, et laisser le choix. */
    const debut = x => enCours ? changer(x) : demander(x)
    function echec(r, encore) {
      if (r.raison === 'absent') return relier(encore)
      if (r.raison === 'arret') return s.plan && s.plan.etapes.length && !enCours ? montrer() : debut()
      if (r.raison === 'souci') return debut(r.souci)
      if (r.raison === 'reserve') carte({ titre: 'La réserve de café est vide', sous: 'Tu as choisi une limite pour aujourd\'hui. C\'est donc toi qui décides.', corps: el('p.aide', 'Réfléchir à ton idée prend environ une tasse.'), suite: 'Continuer quand même', suivre: () => { quandMeme = true; return encore() }, retour: () => debut(), vue: ['cafe'], autres: !enCours && bouton('Un plan simple, sans IA', simple, { sorte: 'nu' }) })
      else carte({ titre: 'Je n\'y suis pas arrivé', sous: ECHEC[r.raison] || 'Claude n\'a pas répondu normalement.', corps: el('p.aide', enCours ? 'Rien n\'a changé dans ton plan. Tu peux réessayer.' : 'Tu peux réessayer. Je peux aussi te donner un plan simple tout de suite : le même pour tout le monde, mais il fait démarrer.'), suite: 'Réessayer', suivre: encore, retour: () => debut(), vue: ['guide'], autres: !enCours && bouton('Un plan simple', simple, { sorte: 'nu' }) })
      return ''
    }
    /** Sans Claude, pas de vraies réflexions : on le relie, ou on part d'un plan tout prêt. */
    function relier(encore) {
      const corps = el('div.champ', I.corpsClaude())
      carte({
        titre: 'Relier Claude', sous: 'C\'est le programme qui fait vivre tes collègues. C\'est aussi avec lui que je réfléchis.', corps, suite: 'C\'est fait', vue: ['guide'], retour: () => debut(),
        suivre: async () => { if (await I.voirClaude()) return encore(); corps.replaceChildren(I.corpsClaude()); return 'Je ne le vois pas encore. Termine dans l\'autre fenêtre, puis reviens ici.' },
        autres: !enCours && bouton('Continuer sans', simple, { sorte: 'nu' }),
      })
      return ''
    }
    async function simple() {
      const r = await api.chefSecours({ idee: s.idee, cle, guidage: niveau })
      if (!r.ok) return demander('Je n\'ai pas réussi à préparer ce plan.')
      s.plan = lier(r.plan); s.source = 'secours'; pourPlan = ''
      return montrer()
    }

    // ---- 2. Les questions, une par une ----
    async function interroger() {
      const idee1 = s.idee.trim()
      if (s.questions && pourQuestions === idee1) return s.questions.length ? question(0) : planifier()
      fil(1)
      const suite = r => { s.questions = r.questions; s.reponses = []; pourQuestions = idee1; return r.questions.length ? question(0) : planifier() }
      const r = await reflechir('Je réfléchis à ton idée', async () => (I.claudePret() || await I.voirClaude()) ? api.chefQuestions({ idee: idee1, guidage: niveau, cle, quandMeme }) : { ok: false, raison: 'absent' }, suite)
      if (!r) return ''
      return r.ok ? suite(r) : echec(r, interroger)
    }
    function question(i) {
      const q = s.questions[i]; if (!q) return planifier()
      fil(1)
      const la = s.reponses[i] ? s.reponses[i].reponse : '', connue = q.choix.includes(la); let libre = connue ? '' : la
      const repondre = v => { S.jouer('clic'); s.reponses[i] = { question: q.question, reponse: v }; return question(i + 1) }
      const nommer = () => c.nommer(libre.trim() ? 'Continuer' : 'Choisis pour moi')
      const c = carte({
        titre: q.question, sous: `Question ${i + 1} sur ${s.questions.length}`, vue, retour: i ? () => question(i - 1) : () => demander(),
        corps: [choix(q.choix.map((x, k) => [x, el('b', x), k === q.conseil ? 'C\'est ce que je te conseille' : null]), connue ? la : null, v => setTimeout(() => repondre(v), 170), { sorte: 'colonne', nom: q.question }),
          champ('Ou avec tes mots', texte(libre, v => { libre = v; nommer() }, { max: 200, exemple: 'Ta réponse', onkeydown: entree(() => c.avancer()) }))],
        suivre: () => repondre(libre.trim() || q.choix[q.conseil]),
      })
      nommer()
      return ''
    }

    // ---- 3. Le plan ----
    async function planifier(changement = '') {
      const signature = JSON.stringify([s.idee.trim(), s.reponses])
      if (!changement && s.plan && pourPlan === signature) return montrer()
      fil(2)
      const suite = r => {
        // un plan refait garde l'allure de ceux qui restent
        const avant = s.plan ? s.plan.equipe : []
        for (const c of r.plan.equipe) { const a = avant.find(x => x.nom === c.nom); if (a) Object.assign(c, { teinte: a.teinte, accessoire: a.accessoire }) }
        s.plan = lier(r.plan, faites); s.source = 'clawd'; pourPlan = signature
        return montrer()
      }
      const envoi = { idee: s.idee.trim(), guidage: niveau, cle, reponses: s.reponses, quandMeme, ...(changement ? { changement } : {}), ...(changement && !enCours ? { plan: numeroter(s.plan) } : {}) }
      const r = await reflechir(changement ? 'Je revois le plan' : 'Je prépare ton plan', () => api.chefPlan(envoi), suite)
      if (!r) return ''
      return r.ok ? suite(r) : echec(r, () => planifier(changement))
    }
    /** Dire ce qui ne va pas, avec ses mots : Clawd refait le plan. */
    function changer(probleme = '') {
      let t = ''
      const IDEES = enCours ? ['Propose-moi la suite la plus utile', 'Des étapes plus petites', 'C\'est trop long'] : ['C\'est trop long', 'Moins de collègues', 'Des étapes plus petites', 'Je n\'ai que le week-end']
      const saisie = texte('', v => { t = v; if (c) c('') }, { lignes: 3, max: 400, exemple: enCours ? 'Ajouter un graphique avec les dépenses du mois' : 'Je voudrais voir un exemple avant de choisir', 'aria-label': 'Ce que tu veux changer', 'data-viser': true, onkeydown: entree(() => c.avancer()) })
      const c = carte({
        titre: enCours ? 'Et ensuite ?' : 'Qu\'est-ce que tu veux changer ?', sous: enCours ? 'Ce qui est fait ne bouge pas. Dis-moi ce que tu veux, ou laisse-moi proposer.' : 'Dis-le avec tes mots, je refais le plan.', vue, retour: () => s.plan && s.plan.etapes.length ? montrer() : retour ? retour() : I.fermer(),
        corps: [saisie, el('div.exemples', el('div', { role: 'group', 'aria-label': 'Des exemples' }, IDEES.map(x => el('button', { type: 'button', onclick: () => { saisie.value = x; saisie.dispatchEvent(new Event('input')); saisie.focus() } }, x))))],
        suite: 'Revoir le plan', note: 'Un peu moins d\'une tasse.', suivre: () => t.trim().length < 3 ? (saisie.focus(), 'Dis-le-moi en quelques mots.') : planifier(t.trim()),
      })
      if (probleme) c(probleme)
      return ''
    }

    // ---- Le plan, à lire (et à changer, si on veut décider) ----
    const visage = c => el('img', { src: M.portrait(c.allure ? { ...c.allure, ia: c.ia } : { teinte: c.teinte, accessoire: c.accessoire }), alt: '' })
    const quiEst = nom => s.plan.equipe.find(c => c.nom === nom) || chezLui.find(c => c.nom === nom)
    const pastille = nom => nom === 'toi' ? el('span.qui.toi', 'À toi') : el('span.qui', quiEst(nom) ? visage(quiEst(nom)) : null, nom || '…')
    function montrer() {
      fil(s.source === 'toi' ? -1 : 2)
      const p = s.plan, modifiable = niveau !== 'guide', nouveau = !cle
      if (p.cle) I.apercevoir(p)
      const equipe = el('div.equipe'), etapes = el('ol.plan'), entete = el('span.intertitre'), combien = el('span.intertitre')
      if (!modifiable && p.etapes.length && !p.etapes.some(e => e.ouvert)) p.etapes[0].ouvert = true // les autres s'ouvrent d'un clic : on lit d'abord les titres
      let signe = ''
      const plusUn = bouton('Ajouter un collègue', () => {
        const n = p.equipe.length, c = { nom: '', mission: '', critere: '', droit: 'lire', reflechit: false, pourquoi: '', teinte: Object.keys(J.TEINTES)[(chezLui.length + n * 3 + 1) % 7], accessoire: 'rien', ouvert: true }
        p.equipe.push(c); peindre(); viser(equipe, p.equipe.indexOf(c))
      }, { sorte: 'nu', ic: 'plus' })
      const plusUne = bouton('Ajouter une étape', () => {
        const d = p.etapes[p.etapes.length - 1] || faites[faites.length - 1]
        p.etapes.push({ titre: '', qui: (p.equipe[0] || chezLui[0] || {}).nom || 'toi', quoi: '', note: '', liens: d ? [d] : [], ouvert: true }); peindre(); viser(etapes, faites.length + p.etapes.length - 1)
      }, { sorte: 'nu', ic: 'plus' })
      const viser = (liste, i) => { const x = liste.children[i], t = x && x.querySelector('.dedans .texte'); if (x) x.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); if (t) t.focus({ preventScroll: true }) }
      const peindreEtapes = () => etapes.replaceChildren(...faites.map(e => el('li.faite', el('i', icone('bien', 16)), el('div', el('b', e.titre)))), ...p.etapes.map((e, i) => ligneEtape(e, faites.length + i, modifiable)))
      const peindre = () => {
        const nb = p.equipe.length, anciens = chezLui.filter(c => p.etapes.some(e => e.qui === c.nom))
        entete.textContent = !nb ? (anciens.length ? 'Ton équipe suffit' : 'L\'équipe') : enCours || anciens.length ? pluriel(nb, 'nouveau collègue', 'nouveaux collègues') : nb === 1 ? 'Un seul collègue suffit' : `Il te faut ${nb} collègues`
        combien.textContent = enCours ? 'La suite' : pluriel(p.etapes.length, 'étape', 'étapes')
        equipe.replaceChildren(...p.equipe.map(c => ligneCollegue(c, modifiable)), ...anciens.map(c => el('div.membre', visage(c), el('span', el('b', c.nom), el('small', c.mission)))))
        peindreEtapes()
        const x = [p.etapes.length, ...p.equipe.map(c => c.nom + c.teinte)].join() // le tableau et l'équipe suivent, dans le décor
        if (p.cle && signe && x !== signe) I.apercevoir(p); signe = x
        plusUn.hidden = !modifiable || nb >= 3 || chezLui.length + nb >= 5; plusUne.hidden = !modifiable || p.etapes.length >= 8
      }
      repeindre = peindre; repeindreEtapes = peindreEtapes; peindre()
      const toi = s.source === 'toi'
      const c = carte({
        titre: enCours ? 'La suite du plan' : s.source === 'secours' ? 'Un plan simple' : toi ? 'Ton plan' : 'Voilà mon plan', sous: toi ? 'Une étape donne un seul résultat, qu\'on peut voir.' : enCours ? 'Ce qui est fait ne bouge pas.' : `« ${s.idee.trim()} »`, vue: p.cle ? ['piece', p.cle] : vue,
        retour: enCours || toi ? retour : () => s.questions && s.questions.length ? question(s.questions.length - 1) : demander(),
        corps: [
          modifiable ? el('label.but', el('small', 'À la fin, tu auras'), texte(p.but, v => { p.but = v }, { lignes: 2, max: 200, exemple: 'Une page où noter ses dépenses et voir où part l\'argent' })) : p.but && el('div.but', el('small', 'À la fin, tu auras'), el('p', p.but)),
          s.source === 'secours' && el('p.avis', `Celui-ci est le même pour tout le monde. ${I.claudePret() ? 'Tu pourras me demander de le changer en cours de route.' : 'Quand Claude sera relié, je pourrai t\'en faire un vrai.'}`),
          modifiable && nouveau && champ('Le bureau', texte(p.bureau, v => { p.bureau = v; if (p.cle) I.apercevoir(p) }, { max: 40, exemple: 'Budget' })),
          el('section', entete, equipe, plusUn), el('section', combien, etapes, plusUne),
          !enCours && el('details', el('summary', 'Ce qui sera créé'), el('p', `${nouveau ? `Un dossier « ${p.bureau || 'Mon projet'} » sur ton ordinateur. Dedans, le plan` : 'Dans le dossier de ce bureau, le plan'}${p.equipe.length ? ' et une fiche par nouveau collègue : un simple fichier texte, que tu peux lire et changer' : ''}. Rien d'autre, et rien ne part tout seul.`), p.equipe.length > 0 && !modifiable && el('p', p.equipe.map(c => `${c.nom} ${PEUT[c.droit]}.`).join(' '))),
        ],
        suite: enCours ? 'Garder ce plan' : 'On y va', autres: (s.source === 'clawd' || s.source === 'projet') && bouton('Demander un changement', () => changer(), { sorte: 'nu' }), note: enCours ? '' : 'Chaque étape attend ton accord avant de partir.',
        suivre: async () => { const x = relirePlan(p); if (x) return x; s.envoi = numeroter(p, faites); const y = await accepter(s); if (!y) { gardees.delete(cle); I.preparer(null) } return y },
      })
      return ''
    }
    /** Ce qui manque dans un plan changé à la main ; une phrase, ou rien. */
    function relirePlan(p) {
      if (!p.etapes.length) return 'Il faut au moins une étape.'
      if (!p.equipe.length && !chezLui.length) return 'Il faut au moins un collègue : sans lui, rien ne se fait.'
      for (const c of p.equipe) {
        if (!c.nom.trim()) return montrerLa(c, 'Un collègue n\'a pas de nom.')
        if (E.estFloue(c.mission)) return montrerLa(c, `Que fait ${c.nom}, et pour quel résultat ?`)
        if ([...p.equipe, ...chezLui].filter(x => x.nom.trim().toLowerCase() === c.nom.trim().toLowerCase()).length > 1) return montrerLa(c, `Deux collègues s'appellent ${c.nom}.`)
      }
      for (const [i, e] of p.etapes.entries()) {
        const n = faites.length + i + 1
        if (!e.titre.trim()) return montrerLa(e, `L'étape ${n} n'a pas de titre.`)
        if (e.qui !== 'toi' && !quiEst(e.qui)) return montrerLa(e, `Qui fait l'étape ${n} ?`)
        if (e.qui !== 'toi' && E.estFloue(e.note)) return montrerLa(e, `Que demandes-tu à ${e.qui} à l'étape ${n} ? Quoi faire, et sous quelle forme.`)
      }
      for (const c of p.equipe) if (!p.etapes.some(e => e.qui === c.nom)) return `${c.nom} n'a rien à faire. Donne-lui une étape, ou retire-le.`
      if (!enCours && p.etapes.every(e => e.qui === 'toi')) return 'Toutes les étapes sont pour toi. Confies-en au moins une à un collègue.'
      return ''
    }
    const montrerLa = (x, phrase) => { x.ouvert = true; repeindre(); return phrase }

    function ligneCollegue(c, modifiable) {
      if (!modifiable) return el('div.membre', visage(c), el('span', el('b', c.nom), el('small', `${(c.pourquoi || c.mission).replace(/[.\s]+$/, '')}.`)))
      const nom = el('b'), quoi = el('small'), droit = el('small.droit')
      const dire = () => { // la ligne suit ce qu'on tape en dessous
        nom.textContent = c.nom || 'Un nouveau collègue'; quoi.textContent = c.mission.trim() ? `${c.mission.trim().replace(/[.\s]+$/, '')}.` : 'Il attend sa mission.'
        droit.textContent = `${PEUT[c.droit][0].toUpperCase()}${PEUT[c.droit].slice(1)}${c.reflechit ? ', réfléchit plus (Sonnet)' : ''}`
      }
      dire()
      const tete = [visage(c), el('span', nom, quoi, droit)]
      const boite = el('div.membre.ouvrable' + (c.ouvert ? '.ouvert' : ''), el('button', { type: 'button', 'aria-expanded': String(Boolean(c.ouvert)), onclick: () => ouvrirLigne(c, '.equipe > *', s.plan.equipe.indexOf(c)) }, tete, icone('suite', 18)))
      if (c.ouvert) {
        const renommer = v => { const avant = c.nom; c.nom = v; for (const e of s.plan.etapes) if (e.qui === avant) e.qui = v; dire(); repeindreEtapes() }
        boite.append(el('div.dedans',
          champ('Son nom', texte(c.nom, renommer, { max: 30, exemple: 'Pixel' })),
          champ('Sa mission', texte(c.mission, v => { c.mission = v; dire() }, { lignes: 2, max: 160, exemple: 'Fabriquer et améliorer la page' })),
          niveau === 'pilote' && champ('C\'est réussi quand', texte(c.critere, v => { c.critere = v }, { max: 160, exemple: 'La page s\'ouvre d\'un double-clic' })),
          champ('Ses droits', choix(DROITS, c.droit, v => { c.droit = v; dire() }, { nom: 'Droits' })),
          champ('Son modèle', choix([['non', 'Haiku', 'Vif et économe'], ['oui', 'Sonnet', 'Réfléchit mieux, coûte bien plus']], c.reflechit ? 'oui' : 'non', v => { c.reflechit = v === 'oui'; dire() }, { sorte: 'cartes', nom: 'Modèle' })),
          el('div.rangee', bouton('C\'est bon', () => { c.ouvert = false; repeindre() }), bouton('Sans ce collègue', () => { s.plan.equipe.splice(s.plan.equipe.indexOf(c), 1); const autre = (s.plan.equipe[0] || chezLui[0] || {}).nom || 'toi'; for (const e of s.plan.etapes) if (e.qui === c.nom) e.qui = autre; repeindre(); if (s.plan.cle) I.apercevoir(s.plan) }, { sorte: 'nu' }))))
      }
      return boite
    }
    /** Ouvrir ou refermer une ligne, sans la perdre des yeux. */
    const ouvrirLigne = (x, liste, i) => { x.ouvert = !x.ouvert; repeindre(); const l = x.ouvert && document.querySelectorAll(liste)[i]; if (l) l.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }
    function ligneEtape(e, n, modifiable) {
      const l = s.plan.etapes, i = l.indexOf(e)
      const tete = [el('i', String(n + 1)), el('div', el('b', e.titre || 'Une nouvelle étape'), e.quoi && Boolean(e.ouvert) !== modifiable && el('p', e.quoi)), pastille(e.qui)]
      const li = el('li.ouvrable' + (e.ouvert ? '.ouvert' : ''), el('button', { type: 'button', 'aria-expanded': String(Boolean(e.ouvert)), onclick: () => ouvrirLigne(e, '.plan > li', n) }, tete))
      if (e.ouvert && modifiable) {
        const avant = [...faites, ...l.slice(0, i)], qui = [['toi', 'Toi'], ...[...s.plan.equipe, ...chezLui].filter(c => c.nom).map(c => [c.nom, c.nom])]
        const note = champ(e.qui === 'toi' ? 'Ce que tu fais' : 'La note qu\'il recevra', texte(e.note, v => { e.note = v }, { lignes: 4, max: 1200, exemple: 'Quoi faire, sur quoi, et la forme que j\'attends.' }))
        const bouger = d => { l.splice(i, 1); l.splice(i + d, 0, e); repeindre() }
        li.append(el('div.dedans',
          champ('Titre', texte(e.titre, v => { e.titre = v; e.quoi = '' }, { max: 80, exemple: 'Créer la première page' })),
          champ('Qui s\'en charge ?', choix(qui, e.qui, v => { e.qui = v; e.quoi = ''; repeindre() }, { nom: 'Qui' })), note,
          niveau === 'pilote' && avant.length > 0 && champ('Il aura sous les yeux', choix(avant.map((x, k) => [x, `Étape ${k + 1}`]), e.liens.filter(x => avant.includes(x)), v => { e.liens = v }, { multiple: true, nom: 'Étapes jointes' })),
          el('div.rangee', bouton('C\'est bon', () => { e.ouvert = false; repeindre() }), i > 0 && rond('monter', 'Plus tôt', () => bouger(-1)), i < l.length - 1 && rond('descendre', 'Plus tard', () => bouger(1)), l.length > 1 && bouton('Retirer', () => { l.splice(i, 1); repeindre() }, { sorte: 'nu' }))))
      }
      return li
    }

    const moi = {
      demander, changer, aUnPlan: () => Boolean(s.plan),
      /** Là où on s'était arrêté : le plan, ou l'idée. */
      reprise: () => s.plan ? montrer() : demander(),
      /** Écrire son plan soi-même, sans Clawd : une étape vide, et c'est parti. */
      soiMeme() { s.source = 'toi'; s.plan = { bureau: cle ? bureau(cle) : '', cle, but: '', equipe: [], etapes: [{ titre: '', qui: (chezLui[0] || {}).nom || 'toi', quoi: '', note: '', liens: [], ouvert: true }] }; return montrer() },
      /** Reprendre la suite d'un projet commencé : à la main, ou en le disant à Clawd. */
      suite(parClawd) {
        const nom = f => f === 'toi' ? 'toi' : (chezLui.find(c => c.fichier === f) || {}).nom || ''
        const reste = enCours.etapes.filter(e => !e.faite).map(({ id, titre, qui, quoi, note, avec }) => ({ id, titre, qui: nom(qui), quoi, note, liens: avec })), toutes = [...faites, ...reste]
        for (const e of reste) e.liens = e.liens.map(id => toutes.find(x => x.id === id)).filter(Boolean)
        s.source = 'projet'; s.plan = { bureau: bureau(cle), cle, but: enCours.but, equipe: [], etapes: reste }
        return parClawd ? changer() : montrer()
      },
    }
    if (carte === surLaFeuille && !enCours) gardees.set(cle, moi)
    return moi
  }
  // fermer la feuille par erreur ne doit pas perdre un plan : on le retrouve ici
  const gardees = new Map()
  /** Un plan préparé, mais pas encore accepté : la barre le propose. */
  const enAttente = () => { for (const [cle, m] of gardees) if (m.aUnPlan() && !projet(cle) && (!cle || D().etat.pieces.some(p => p.cle === cle))) return { cle }; return null }

  // ---------------------------------------------------------------------------
  //  Les portes d'entrée
  // ---------------------------------------------------------------------------
  const REFUS = {
    existe: 'Un bureau porte déjà ce nom. Change-le un peu.', nom: 'Ce nom ne peut pas devenir un dossier. Essaie avec des lettres et des chiffres.',
    plein: 'L\'open space est plein : 12 bureaux au maximum.', illisible: 'Il manque quelque chose dans ce plan : au moins une étape, et quelqu\'un pour la faire.',
  }
  /** On a dit oui : le bureau, les fiches, le projet. Rend une phrase si ça coince. */
  async function lancer(s) {
    if (!s.cle) {
      const r = await api.ajouterPiece(s.envoi.bureau, s.idee.trim().slice(0, 200))
      if (!r.ok) return REFUS[r.raison] || 'Je n\'ai pas pu installer ce bureau.'
      s.cle = r.piece.cle
    }
    const r = await api.demarrerProjet(s.cle, { idee: s.idee.trim(), reponses: s.reponses.filter(Boolean), source: s.source, plan: s.envoi })
    if (!r.ok) return r.raison === 'existe' ? 'Ce bureau a déjà un projet en cours. Range-le d\'abord, ou choisis un autre bureau.' : REFUS[r.raison] || 'Je n\'ai pas pu tout installer. Rien n\'est perdu : réessaie.'
    return ''
  }
  /** Le projet commence : l'équipe est là, et la première étape attend. */
  async function commencer(cle, debut = 'Tout est en place.') {
    I.oublier(); S.jouer('tampon'); I.suivre(cle)
    await I.relire(); I.fermer()
    const e = prochaine(projet(cle)); if (!e) return
    if (!D().maison.reglages.visite && guidage() !== 'pilote') await I.regler({ visite: true })
    I.fil()
    for (const c of D().equipe.filter(x => x.zone === cle)) M.sauter(c.id)
    I.direClawd(`${debut} Première étape : ${minuscule(e.titre)}. ${pourQui(cle, e)}`, () => ecranEtape(cle, e.id), 'C\'est parti')
  }
  const pourQui = (cle, e) => e.qui === 'toi' ? 'Elle est pour toi.' : `Elle est pour ${nomDe(cle, e.qui)}, et sa note est déjà écrite.`
  /** Au retour : où l'on en était, une fois par ouverture. À qui pilote, on ne dit rien. */
  function reprendre() {
    const cle = I.suivi(), p = cle && projet(cle), e = p && prochaine(p)
    if (!e || guidage() === 'pilote') return
    const n = p.etapes.indexOf(e) + 1, bonjour = `Bonjour${D().etat.prenom ? ' ' + D().etat.prenom : ''}.`
    I.direClawd(e.attend ? `${bonjour} ${nomDe(cle, e.qui)} t'a répondu pour l'étape ${n}, « ${e.titre} ». À toi de juger.` : `${bonjour} On en était à l'étape ${n} sur ${p.etapes.length} : ${minuscule(e.titre)}. ${pourQui(cle, e)}`, () => ecranEtape(cle, e.id), e.attend ? 'Voir sa réponse' : 'Reprendre')
  }
  function ecranIdee({ cle = '', idee = '', retour = null } = {}) {
    if (gardees.has(cle) && !idee) return gardees.get(cle).reprise()
    if (!cle && D().etat.pieces.length >= 12) return I.mot(REFUS.plein)
    const p = preparer({ cle, idee, retour, accepter: async s => { const x = await lancer(s); if (!x) commencer(s.cle); return x }, libre: !cle && !retour ? () => I.ecranBureauVide() : null })
    return p.demander()
  }
  /** Son plan à soi, sans passer par Clawd. */
  const ecranPlanVide = (cle = '', retour = null) => preparer({ cle, retour, accepter: async s => { const x = await lancer(s); if (!x) commencer(s.cle); return x } }).soiMeme()

  /** Changer la suite d'un projet : à la main, ou en le disant à Clawd. */
  function changerLaSuite(cle, parClawd = guidage() === 'guide') {
    const p = projet(cle); if (!p) return
    const x = preparer({ cle, enCours: p, idee: p.idee, retour: () => ecranProjet(cle), accepter: async s => {
      const r = await api.modifierProjet(cle, s.envoi)
      if (!r.ok) return REFUS[r.raison] || 'Je n\'ai pas pu changer ce plan.'
      S.jouer('tampon'); await I.relire(); ecranProjet(cle); return ''
    } })
    x.suite(parClawd)
  }

  // ---------------------------------------------------------------------------
  //  Avancer, une étape après l'autre
  // ---------------------------------------------------------------------------
  const nomDe = (cle, fichier) => fichier === 'toi' ? 'toi' : (I.trouver(cle + '|' + fichier) || {}).nom || 'Quelqu\'un qui est parti'
  const numero = (p, e) => p.etapes.indexOf(e) + 1
  /** Où en est une étape, en quelques mots. */
  function etatDe(cle, e) {
    if (e.passee) return 'Passée'
    if (e.faite) return ''
    if (I.travaux.has(cle + '|' + e.qui) && (I.travaux.get(cle + '|' + e.qui).etape || {}).id === e.id) return `${nomDe(cle, e.qui)} y travaille`
    return e.attend ? 'Une réponse t\'attend' : ''
  }

  /** `refaire` : une réponse attend, mais elle ne convient pas. On repart de la note. */
  function ecranEtape(cle, id, refaire = false) {
    const p = projet(cle), e = p && p.etapes.find(x => x.id === id); if (!e) return ecranProjet(cle)
    I.suivre(cle)
    if (e.faite) return ecranFaite(cle, e)
    const qui = cle + '|' + e.qui, t = I.travaux.get(qui)
    if (t && t.etape && t.etape.id === id) return I.ecranDirect(qui)
    if (e.attend && !refaire) return I.ecranLettre(e.attend)
    if (e.qui === 'toi') return ecranToi(cle, e)
    if (!I.trouver(qui)) return ecranRemplacer(cle, e)
    const joints = p.etapes.filter(x => e.avec.includes(x.id))
    return I.ecranEcrire(qui, { etape: { cle, id, projet: p.id, titre: e.titre, quoi: e.quoi, note: e.note, sous: `Étape ${numero(p, e)} sur ${p.etapes.length}`,
      joints: joints.filter(x => x.faite && !x.passee).map(x => x.qui === 'toi' ? `ta réponse à l'étape ${numero(p, x)}` : x.fichiers.length ? x.fichiers.join(', ') : `le résultat de l'étape ${numero(p, x)}`),
      manque: joints.filter(x => !x.faite).map(x => numero(p, x)) } })
  }

  const brouillons = new Map() // ce qu'on a commencé à répondre
  /** Ce dont on a besoin pour cette étape : les fichiers, ou la réponse d'avant. */
  async function matiere(cle, p, e) {
    const l = []
    for (const x of p.etapes.filter(y => e.avec.includes(y.id) && y.faite && !y.passee)) {
      if (x.fichiers.length) l.push(...x.fichiers.map(f => I.ligneFichier(cle, f, `Étape ${numero(p, x)}, par ${nomDe(cle, x.qui)}`)))
      else if (x.qui !== 'toi' && x.lettre) { const r = await api.lettre(x.lettre); if (r && r.reponse) l.push(el('details', el('summary', `La réponse de ${r.nom}`), mettreEnPage(r.reponse, u => api.ouvrirLien(r.id, u)))) }
    }
    return l
  }
  /** Une réponse sans fichier : elle se relit ici, bien mise en page. Le texte est aussi gardé dans le dossier. */
  const ligneReponse = (cle, p, e) => el('button.ligne.fichier', { type: 'button', onclick: async () => { if (await api.lettre(e.lettre)) I.ecranLettre(e.lettre); else I.ouvrirFichier(cle, e.trace) } }, icone('lettre'), el('span.l-textes', el('b', e.titre), el('small', `Étape ${numero(p, e)}, la réponse de ${nomDe(cle, e.qui)}`)), el('span.l-fin', 'Lire'))

  /** Une étape pour la personne : quoi faire, avec quoi, et sa réponse. */
  async function ecranToi(cle, e) {
    const p = projet(cle), n = numero(p, e), b = p.id + e.id
    let t = brouillons.get(b) || '', relance = false
    const lecteurs = p.etapes.filter(x => x.avec.includes(e.id) && x.qui !== 'toi'), l = await matiere(cle, p, e)
    const alerte = el('p.avis', { hidden: true, role: 'alert' })
    const finir = async passee => {
      if (!passee && !t.trim() && lecteurs.length && !relance) { relance = true; alerte.textContent = typo(`Écris au moins quelques mots : ${nomDe(cle, lecteurs[0].qui)} s'en sert à l'étape ${numero(p, lecteurs[0])}.`); alerte.hidden = false; saisie.focus(); return }
      const r = await api.validerEtape(cle, e.id, passee ? { passee: true } : { texte: t })
      if (!r.ok) return I.mot('Je n\'ai pas pu garder ta réponse. Réessaie.')
      brouillons.delete(b); avancer(cle)
    }
    const saisie = texte(t, v => { t = v; brouillons.set(b, v); alerte.hidden = true }, { lignes: 4, max: 2000, exemple: 'Ce que tu as choisi, ou ce que tu as remarqué', 'data-viser': true })
    I.ouvrir({
      nom: 'etape', id: cle, titre: e.titre, sous: `Étape ${n} sur ${p.etapes.length}. C'est à toi.`, vue: ['tableau', cle], avant: () => ecranProjet(cle),
      corps: [el('div.redige', el('p', e.note || e.quoi)), l.length > 0 && el('section', el('span.intertitre', 'Pour ça, tu as'), el('div.liste', l)),
        champ('Ta réponse', saisie, lecteurs.length ? `${lecteurs.length > 1 ? 'Tes collègues la liront' : nomDe(cle, lecteurs[0].qui) + ' la lira'} avant de travailler.` : 'Pour t\'en souvenir. Elle reste sur ton ordinateur.'), alerte],
      pied: [bouton('C\'est fait', () => finir(false), { sorte: 'fort', ic: 'bien' }), bouton('Passer cette étape', () => finir(true), { sorte: 'nu' })],
    })
  }

  /** Le collègue prévu n'est plus là : quelqu'un d'autre, ou un autre plan. */
  function ecranRemplacer(cle, e) {
    const p = projet(cle), la = D().equipe.filter(c => c.zone === cle)
    const donner = async nom => {
      const reste = p.etapes.filter(x => !x.faite).map(x => ({ id: x.id, titre: x.titre, qui: x.qui === e.qui ? nom : nomDe(cle, x.qui), quoi: x.qui === e.qui ? '' : x.quoi, note: x.note, avec: x.avec.map(id => p.etapes.findIndex(y => y.id === id) + 1).filter(Boolean) }))
      const r = await api.modifierProjet(cle, { but: p.but, etapes: reste })
      if (!r.ok) return I.mot('Je n\'ai pas pu changer ce plan.')
      await I.relire(); ecranEtape(cle, e.id)
    }
    I.ouvrir({
      nom: 'etape', id: cle, titre: e.titre, sous: `Étape ${numero(p, e)} sur ${p.etapes.length}`, vue: ['piece', cle], avant: () => ecranProjet(cle),
      corps: [el('p.avis', 'Le collègue prévu pour cette étape n\'est plus dans ce bureau. Qui prend la suite ?'), el('div.liste', la.map(c => I.ligneDe(c, null, () => donner(c.nom))), el('button.ligne', { type: 'button', onclick: () => donner('toi') }, el('span.qui.toi', 'Toi'), el('span.l-textes', el('b', 'Je m\'en charge'))))],
      pied: bouton('Embaucher quelqu\'un', () => I.ecranAllumer(cle), { ic: 'embaucher' }),
    })
  }

  /** Une étape déjà cochée : ce qu'elle a donné, et de quoi revenir dessus. */
  function ecranFaite(cle, e) {
    const p = projet(cle), n = numero(p, e)
    const reprendre = bouton('La refaire', async () => { const r = await api.rouvrirEtape(cle, e.id); if (r.ok) { if (e.qui === 'toi' && e.texte) brouillons.set(p.id + e.id, e.texte); await I.relire(); ecranEtape(cle, e.id) } }, { ic: 'revoir' })
    I.ouvrir({
      nom: 'etape', id: cle, titre: e.titre, sous: `Étape ${n} sur ${p.etapes.length}, ${e.passee ? 'passée' : 'faite'}`, vue: ['tableau', cle], avant: () => ecranProjet(cle),
      corps: [e.texte && el('div.redige', el('p', e.texte)), e.fichiers.length + (e.trace ? 1 : 0) > 0 && el('div.liste', e.fichiers.map(f => I.ligneFichier(cle, f)), e.trace && ligneReponse(cle, p, e)),
        !e.texte && !e.fichiers.length && !e.trace && el('p.aide', e.passee ? 'Tu as choisi de passer cette étape.' : 'Tu n\'as rien écrit pour cette étape.')],
      pied: [reprendre, e.lettre && bouton('Relire la note', () => I.ecranLettre(e.lettre), { sorte: 'nu' })],
    })
  }

  /** Une étape vient d'être cochée. On montre la suite, sans rien lancer. */
  async function avancer(cle) {
    S.jouer('tampon')
    await I.relire()
    const p = projet(cle), e = prochaine(p)
    if (!e) return finir(cle)
    if (guidage() === 'pilote') { I.fermer(); return I.mot('Étape cochée.', () => ecranEtape(cle, e.id), 'La suivante') }
    if (guidage() === 'guide') return ecranEtape(cle, e.id)
    ecranProjet(cle)
  }
  /** La réponse d'un collègue convient : l'étape est faite. */
  async function valider(l) {
    const r = await api.validerEtape(l.zone, l.etape, { lettre: l.id })
    if (!r.ok) return I.mot('Je n\'ai pas pu cocher cette étape. Réessaie.')
    if (!l.avis) api.avis(l.id, 'bien')
    M.sauter(l.zone + '|' + l.fichier)
    avancer(l.zone)
  }
  /** Cette note fait-elle partie d'une étape encore ouverte ? */
  function pas(l) {
    const p = l && l.etape && projet(l.zone), e = p && p.id === l.projet && p.etapes.find(x => x.id === l.etape)
    return e ? { ouverte: !e.faite, titre: e.titre, sous: `Étape ${numero(p, e)} sur ${p.etapes.length}`, derniere: p.etapes.filter(x => !x.faite).length <= 1, reprendre: () => ecranEtape(l.zone, e.id, true), retour: () => ecranProjet(l.zone) } : null
  }

  // ---------------------------------------------------------------------------
  //  Le projet d'un bureau
  // ---------------------------------------------------------------------------
  function ecranProjet(cle) {
    const p = projet(cle); if (!p) return I.ecranPiece(cle)
    const e = prochaine(p); if (!e) return ecranFini(cle)
    I.suivre(cle)
    const ligne = (x, i) => {
      const etat = etatDe(cle, x), c = I.trouver(cle + '|' + x.qui)
      return el('li.ouvrable' + (x.faite ? '.faite' : x === e ? '.ici' : ''), { 'aria-current': x === e ? 'step' : null }, el('button', { type: 'button', onclick: () => ecranEtape(cle, x.id) }, el('i', x.faite ? icone('bien', 16) : String(i + 1)),
        el('div', el('b', x.titre), etat ? el('p.etat', etat) : x === e && x.quoi ? el('p', x.quoi) : null), x.qui === 'toi' ? el('span.qui.toi', 'À toi') : el('span.qui', c && el('img', { src: I.portraitDe(c), alt: '' }), nomDe(cle, x.qui))))
    }
    const occupe = etatDe(cle, e)
    I.ouvrir({
      nom: 'projet', id: cle, titre: bureau(cle), sous: p.but, vue: ['tableau', cle],
      corps: [el('ol.plan', p.etapes.map(ligne)),
        (p.idee || p.reponses.length > 0) && el('details', el('summary', 'Ce que tu m\'avais dit'), el('p', p.idee), p.reponses.map(r => el('p.aide', `${r.question} ${r.reponse}`))),
        el('div.rangee', bouton('Changer la suite', () => changerLaSuite(cle), { ic: 'revoir' }), guidage() !== 'guide' && bouton('Demander à Clawd', () => changerLaSuite(cle, true), { sorte: 'nu' }), bouton('Ranger ce projet', () => ranger(cle), { sorte: 'nu' }))],
      pied: [bouton(occupe && e.attend ? 'Lire la réponse' : occupe ? 'Regarder' : `Faire l'étape ${numero(p, e)}`, () => ecranEtape(cle, e.id), { sorte: 'fort', ic: 'suite' }), el('small', e.attend || occupe ? occupe + '.' : e.qui === 'toi' ? 'C\'est à toi.' : `${nomDe(cle, e.qui)} n'attend que ton feu vert.`)],
    })
  }
  async function ranger(cle) {
    const nom = bureau(cle), r = await api.rangerProjet(cle)
    if (!r.ok) return I.mot('Je n\'ai pas pu ranger ce projet.')
    S.jouer('papier'); I.suivre(''); await I.relire(); I.fermer()
    I.mot(`Le plan de « ${nom} » est rangé. Tes fichiers n'ont pas bougé.`, () => ecranIdee({ cle }), 'Une autre idée')
  }

  function finir(cle) {
    I.boucler(cle)
    for (const c of D().equipe.filter(x => x.zone === cle)) M.sauter(c.id)
    M.sauter('clawd'); S.jouer('souvenir')
    ecranFini(cle)
  }
  /** C'est fini : ce qu'on a, et ce qu'on peut en faire. */
  function ecranFini(cle) {
    const p = projet(cle); if (!p) return
    const fichiers = new Map(), page = f => /\.html?$/i.test(f)
    for (const e of p.etapes) for (const f of e.fichiers) fichiers.set(f, e) // refait deux fois, un fichier ne compte qu'une fois
    const l = [...[...fichiers].sort(([a], [b]) => page(b) - page(a)).map(([f, e]) => I.ligneFichier(cle, f, `Étape ${numero(p, e)}, par ${nomDe(cle, e.qui)}`)), ...p.etapes.filter(e => e.trace).map(e => ligneReponse(cle, p, e))].slice(0, 12)
    I.ouvrir({
      nom: 'projet', id: cle, titre: 'C\'est fait !', sous: p.but || bureau(cle), vue: ['tableau', cle],
      corps: [
        l.length > 0 && el('section', el('span.intertitre', 'Ce que vous avez fait'), el('div.liste', l)),
        el('p.aide', `${pluriel(p.etapes.length, 'étape', 'étapes')}, ${pluriel(p.notes || 0, 'note', 'notes')}, ${tasses(p.jetons || 0)}. Tout est dans le dossier de ce bureau.`),
        el('p.avis', 'Et maintenant ? Tu peux t\'en servir tel quel, aller plus loin, ou ranger ce plan pour en commencer un autre ici. Rien ne presse.'),
        el('div.rangee', bouton('Ouvrir le dossier', () => api.ouvrirChantier(cle), { ic: 'dossier' }), bouton('Revoir les étapes', () => ecranEtapes(cle), { sorte: 'nu' }))],
      pied: [bouton('Aller plus loin', () => changerLaSuite(cle, true), { sorte: 'fort', ic: 'suite' }), bouton('Ranger ce projet', () => ranger(cle), { sorte: 'nu' })],
    })
  }
  function ecranEtapes(cle) {
    const p = projet(cle)
    I.ouvrir({ nom: 'projet', id: cle, titre: bureau(cle), sous: p.but, vue: ['tableau', cle], avant: () => ecranFini(cle),
      corps: el('ol.plan', p.etapes.map(x => el('li.ouvrable.faite', el('button', { type: 'button', onclick: () => ecranFaite(cle, x) }, el('i', icone('bien', 16)), el('div', el('b', x.titre), etatDe(cle, x) && el('p.etat', etatDe(cle, x))), x.qui === 'toi' ? el('span.qui.toi', 'Toi') : el('span.qui', nomDe(cle, x.qui)))))) })
  }

  /** La suite du projet dont on s'occupe : le gros bouton de la barre. */
  function laSuite() {
    const cle = I.suivi(), e = cle && prochaine(projet(cle))
    return e ? ecranEtape(cle, e.id) : ecranIdee()
  }
  /** Une ligne pour dire où en est un projet. */
  function resume(cle) {
    const p = projet(cle), e = prochaine(p)
    return { p, e, n: e ? numero(p, e) : p.etapes.length, total: p.etapes.length, phrase: !e ? 'Toutes les étapes sont faites' : etatDe(cle, e) || `Étape ${numero(p, e)} sur ${p.etapes.length} : ${minuscule(e.titre)}${e.qui === 'toi' ? '. C\'est à toi' : ''}` }
  }

  window.Projet = { NIVEAUX, choisirNiveau, ecranNiveau, preparer, commencer, reprendre, lancer, ecranIdee, ecranPlanVide, ecranEtape, ecranProjet, ecranFini, changerLaSuite, laSuite, resume, valider, pas, projet, prochaine, enAttente }
})()
