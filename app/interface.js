// OpenSpace 3 — les écrans. La maison est au centre ; tout ce qui se lit ou
// s'écrit arrive sur une feuille de papier, à droite.
;(function () {
  'use strict'
  const { $, el, icone, bouton, rond, choix, champ, texte, mettreEnPage, nombre, tasses, dollars, duree, quand } = window.Papier
  const J = window.Jeu, E = window.Embauche, M = window.Monde, S = window.Sons, api = window.openspace

  let D = null                   // ce que main.js sait de la maison
  let feuille = null             // { nom, id } de la feuille ouverte
  let claude = null              // l'état de Claude Code
  const travaux = new Map()      // id → { demande, gestes:[], texte, depart }
  const brouillons = new Map()   // id → texte commencé
  const reponses = new Map()     // id → identifiant d'une note non lue
  const MODELE = { haiku: 'Haiku', sonnet: 'Sonnet' }

  const tous = () => D ? D.equipe : []
  const trouver = id => tous().find(c => c.id === id)
  const piece = cle => D.etat.pieces.find(p => p.cle === cle)
  const nomPiece = cle => cle === 'foyer' ? 'Le coin café' : (piece(cle) || {}).nom || ''

  // ---------------------------------------------------------------------------
  //  Relire le disque, redessiner
  // ---------------------------------------------------------------------------
  async function relire() { D = await api.etat(); reponses.clear(); for (const l of D.nonLues) reponses.set(l.qui, l.id); dessiner(); return D }
  /** Ce qu'il reste dans la réserve, sur 10 tasses dessinées. */
  function reste() {
    const r = D.maison.reglages.reserve
    return r ? Math.max(0, Math.ceil(10 * (1 - J.tasses(D.jour.jetons) / r))) : 9
  }
  function dessiner() {
    if (!D.etat) return
    M.definir({ pieces: D.etat.pieces, ambiances: D.maison.ambiances, souvenirs: Object.keys(D.maison.souvenirs), reste: reste(), courrier: reponses.size })
    M.accueillirGuide()
    M.peupler(tous().map(c => ({ ...c, travaille: travaux.has(c.id) })))
    for (const c of tous()) M.courrier(c.id, reponses.has(c.id) && !travaux.has(c.id))
    barre(); coin(); noms()
  }
  const appliquerReglages = () => { const r = D.maison.reglages; S.regler({ sons: r.sons, musique: r.musique }); M.musique(r.musique > 0); M.calme(r.calme) }

  // ---------------------------------------------------------------------------
  //  Le peu qui reste à l'écran
  // ---------------------------------------------------------------------------
  function barre() {
    const b = (ic, nom, action, plus = {}) => el('button' + (plus.fort ? '.principal' : ''), { type: 'button', onclick: action }, icone(ic, 24), el('span', nom), plus.n ? el('span.pastille', { 'aria-label': plus.n + ' non lues' }, String(plus.n)) : null)
    $('barre').replaceChildren(
      b('bureau', 'Open space', () => ecranMaison()),
      tous().length ? b('plume', 'Écrire', () => ecranEcrire(), { fort: true }) : b('embaucher', 'Embaucher', () => ecranAllumer(), { fort: true }),
      b('lettre', 'Courrier', () => ecranCourrier(), { n: reponses.size }),
      b('etagere', 'Étagère', () => ecranEtagere()),
      b('clawd', 'Clawd', () => ecranClawd()))
  }
  function coin() {
    const r = D.maison.reglages, muet = r.sons === 0 && r.musique === 0
    $('coin').replaceChildren(
      el('button.reserve', { type: 'button', title: 'Ce que tes collègues ont consommé aujourd\'hui', onclick: () => ecranReserve() }, icone('tasse', 21),
        el('span', r.reserve ? `${nombre(J.tasses(D.jour.jetons), 1)} / ${r.reserve}` : tasses(D.jour.jetons))),
      rond(muet ? 'muet' : 'son', muet ? 'Remettre le son' : 'Couper le son', async () => { await regler(muet ? { sons: 0.7, musique: 0.4 } : { sons: 0, musique: 0 }); coin() }),
      rond('reglages', 'Réglages', () => ecranReglages()))
  }
  async function regler(r) { const x = await api.regler(r); if (x.ok) { D.maison = x.maison; appliquerReglages(); M.reserve(reste()) } return x }

  const marques = new Map() // les petites étiquettes au-dessus de la maison
  function noms() {
    for (const m of marques.values()) m.e.remove()
    marques.clear()
    for (const p of D.etat.pieces) poser('p' + p.cle, 'piece', p.cle, el('div.nom-piece', p.nom))
  }
  function poser(cle, type, id, e) { const a = marques.get(cle); if (a) a.e.remove(); $('etiquettes').append(e); marques.set(cle, { e, type, id }) }
  function oter(cle) { const a = marques.get(cle); if (a) { a.e.remove(); marques.delete(cle) } }
  M.surImage(() => {
    for (const m of marques.values()) {
      const p = M.ou(m.type, m.id)
      if (!p) { m.e.style.opacity = 0; continue }
      const l = m.e.offsetWidth, h = m.e.offsetHeight
      const mur = m.type === 'piece', x = mur ? p.x : Math.max(8, Math.min(innerWidth - l - 8, p.x - l / 2)), y = mur ? p.y : Math.max(8, p.y - h)
      m.e.style.transform = `translate(${x}px, ${y}px)`; m.e.style.opacity = ''
    }
  })
  M.surSurvol(s => {
    oter('survol')
    if (s && s.type === 'collegue' && !marques.has('g' + s.id)) { const c = trouver(s.id); if (c) poser('survol', 'collegue', s.id, el('div.nom-collegue', c.nom)) }
    if (s && s.type === 'guide' && !marques.has('clawd')) poser('survol', 'guide', 'clawd', el('div.nom-collegue', 'Clawd'))
  })
  M.surClic(s => {
    if (!s || !D || !D.etat || !$('recit').hidden) return
    S.jouer('clic')
    if (s.type === 'collegue') ouvrirCollegue(s.id)
    else if (s.type === 'guide') { M.sauter('clawd'); ecranClawd() } else if (s.type === 'cafe') ecranReserve()
    else if (s.type === 'etagere') ecranEtagere()
    else if (s.type === 'boite') ecranCourrier()
    else if (s.type === 'radio') regler({ musique: D.maison.reglages.musique > 0 ? 0 : 0.4 }).then(() => { coin(); mot(D.maison.reglages.musique ? 'La radio joue tout bas.' : 'La radio s\'est tue.') })
    else if (s.type === 'piece' && s.id !== 'foyer') { if (feuille && feuille.nom === 'piece' && feuille.id === s.id) fermer(); else ecranPiece(s.id) } else if (feuille) fermer()
  })
  /** Toucher un collègue : ce qui a le plus de sens maintenant. */
  function ouvrirCollegue(id) {
    M.sauter(id)
    if (travaux.has(id)) ecranDirect(id)
    else if (reponses.has(id)) ecranLettre(reponses.get(id))
    else ecranEcrire(id)
  }

  let minuterieMot = 0
  function mot(phrase, action, nomAction) {
    const m = $('mot'); clearTimeout(minuterieMot)
    m.replaceChildren(el('span', phrase), action ? el('button', { type: 'button', onclick() { m.hidden = true; action() } }, nomAction) : '')
    m.hidden = true; void m.offsetWidth; m.hidden = false
    minuterieMot = setTimeout(() => { m.hidden = true }, action ? 9000 : 4200)
  }
  /** Clawd dit quelque chose, au-dessus de sa tête. Une fois, pas dix. */
  function direClawd(phrase, action, nomAction) {
    poser('clawd', 'guide', 'clawd', el('div.dit-clawd', { role: 'status' }, phrase, action && el('div', bouton(nomAction, () => { oter('clawd'); action() }, { sorte: 'fort' }))))
    M.sauter('clawd')
  }

  // ---------------------------------------------------------------------------
  //  Les souvenirs
  // ---------------------------------------------------------------------------
  const file = []
  async function souvenir(cle) {
    if (D.maison.souvenirs[cle]) return
    const r = await api.decouvrir(cle)
    if (!r.ok || !r.nouveau) return
    D.maison.souvenirs[cle] = new Date().toISOString()
    M.souvenir(Object.keys(D.maison.souvenirs), cle)
    file.push(cle); if (file.length === 1) offrir()
  }
  function offrir() {
    const s = J.SOUVENIRS.find(x => x.cle === file[0]), c = $('cadeau')
    if (!s) return
    const suite = () => { clearTimeout(m); c.hidden = true; file.shift(); if (file.length) setTimeout(offrir, 500) }
    c.replaceChildren(el('img', { src: M.photoSouvenir(s.cle), alt: '' }), el('div', el('small', 'Posé sur l\'étagère'), el('b', s.nom), el('p', s.appris)), rond('fermer', 'Fermer', suite))
    c.hidden = false; S.jouer('souvenir')
    const m = setTimeout(suite, 13000)
  }

  // ---------------------------------------------------------------------------
  //  La feuille
  // ---------------------------------------------------------------------------
  function ouvrir({ nom, id = '', titre, sous = '', portrait = null, corps, pied = null, vue = ['maison'], serre = false, avant = null }) {
    const f = $('feuille'), meme = feuille && feuille.nom === nom && !f.hidden
    feuille = { nom, id }
    oter('clawd')
    const c = el('div.f-corps' + (serre ? '.serre' : ''), corps)
    f.replaceChildren(
      el('header.f-tete', avant && rond('retour', 'Retour', avant), portrait && el('img.portrait', { src: portrait, alt: '' }),
        el('div.f-titres', el('h2', { id: 'feuille-titre', tabIndex: -1 }, titre), sous && el('p', sous)), rond('fermer', 'Fermer', fermer)),
      c, ...(pied ? [el('footer.f-pied', pied)] : []))
    f.classList.remove('part')
    if (!meme) { f.hidden = true; void f.offsetWidth; S.jouer('papier') }
    f.hidden = false
    regarder(...vue)
    $('barre').classList.add('range'); $('coin').classList.add('range')
    setTimeout(() => { const a = f.querySelector('[data-viser]') || $('feuille-titre'); if (a && feuille && feuille.nom === nom) a.focus({ preventScroll: true }) }, 60)
    return c
  }
  /** La caméra se décale pour laisser la place à la feuille. */
  function regarder(type, cle) {
    M.vue(type, cle, { decal: innerWidth > 760 ? Math.min(0.27, 243 / innerWidth) : 0 })
    for (const m of marques.values()) if (m.type === 'piece') m.e.style.display = type === 'maison' ? '' : 'none'
  }
  function fermer() {
    if (!feuille) return
    feuille = null; $('feuille').hidden = true
    M.imaginer(''); M.vue('maison')
    for (const m of marques.values()) m.e.style.display = ''
    $('barre').classList.remove('range'); $('coin').classList.remove('range')
  }
  const surFeuille = (nom, id) => feuille && feuille.nom === nom && (id === undefined || feuille.id === id)
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && feuille) { e.preventDefault(); fermer() } })

  const portraitDe = c => M.portrait({ ...c.allure, ia: c.ia })
  const nomIA = cle => (E.EXECUTANTS.find(([k]) => k === cle) || [])[1] || 'une autre IA'
  // la silhouette dit quelle IA fait le travail
  const SILHOUETTE = { antigravity: 'C\'est pour ça qu\'il flotte.', codex: 'C\'est pour ça qu\'il a la forme d\'un livre : le codex est l\'ancêtre du livre.' }
  const visageIA = (cle, allure) => el('span.quelle-ia', el('img', { src: M.portrait({ teinte: allure.teinte, accessoire: allure.accessoire, ia: cle }), alt: '' }), nomIA(cle))
  const ligneDe = (c, fin, action) => el('button.ligne' + (reponses.has(c.id) ? '.neuve' : ''), { type: 'button', onclick: action },
    el('img', { src: portraitDe(c), alt: '' }), el('span.l-textes', el('b', c.nom), el('small', travaux.has(c.id) ? 'Travaille en ce moment' : reponses.has(c.id) ? 'T\'a répondu' : c.mission || 'Sa fiche n\'a pas de mission')), fin)

  // ---------------------------------------------------------------------------
  //  L'open space : toutes les zones, toute l'équipe (et le clavier suffit)
  // ---------------------------------------------------------------------------
  function ecranMaison() {
    ouvrir({
      nom: 'maison', titre: 'Ton open space', sous: `${D.etat.pieces.length} zone${D.etat.pieces.length > 1 ? 's' : ''}, ${tous().length} collègue${tous().length > 1 ? 's' : ''}`,
      corps: D.etat.pieces.map(p => el('section', el('div.rangee', { style: { 'justify-content': 'space-between' } }, el('span.intertitre', p.nom), bouton('Entrer', () => ecranPiece(p.cle), { sorte: 'nu' })),
        el('div.liste', tous().filter(c => c.zone === p.cle).map(c => ligneDe(c, null, () => ouvrirCollegue(c.id))),
          !tous().some(c => c.zone === p.cle) && el('p.ligne.aide', 'Personne ici pour l\'instant.')))),
      pied: [bouton('Embaucher un collègue', () => ecranAllumer(), { sorte: 'fort', ic: 'embaucher' }), D.etat.pieces.length < Math.min(12, M.piecesMax) && bouton('Ajouter une zone', () => ecranNouvellePiece(), { ic: 'plus' })],
    })
  }

  const decorChoix = cle => choix(Object.entries(J.AMBIANCES).map(([k, a]) => [k, el('span', el('i', { style: { background: `linear-gradient(${a.mur} 62%, ${a.bois} 62%)` } }), a.nom)]),
    D.maison.ambiances[cle] || J.AMBIANCE_DEPART[cle] || Object.keys(J.AMBIANCES)[(D.etat.pieces.findIndex(p => p.cle === cle) * 2) % 6],
    async v => { const r = await api.decorer(cle, v); if (r.ok) { D.maison = r.maison; dessiner(); regarder('piece', cle) } }, { sorte: 'ambiances', nom: 'Ambiance' })

  function ecranPiece(cle) {
    const p = piece(cle); if (!p) return
    const la = tous().filter(c => c.zone === cle), pleine = la.length >= M.posteMax
    ouvrir({
      nom: 'piece', id: cle, titre: p.nom, sous: la.length ? `${la.length} collègue${la.length > 1 ? 's' : ''}` : 'Personne ici pour le moment', vue: ['piece', cle],
      corps: [
        la.length ? el('div.liste', la.map(c => ligneDe(c, null, () => ouvrirCollegue(c.id)))) : el('p.aide', 'Personne ici, et ça peut rester comme ça. Si une tâche revient souvent, un collègue peut s\'en charger.'),
        el('section.champ', el('span.champ-titre', 'Le décor'), decorChoix(cle)),
        el('div.rangee', bouton('Ouvrir le dossier', () => api.ouvrirChantier(cle), { ic: 'dossier' }), !la.length && D.etat.pieces.length > 1 && bouton('Fermer la zone', () => fermerLaPiece(p), { sorte: 'nu' })),
      ],
      pied: [bouton('Embaucher ici', () => ecranAllumer(cle), { sorte: 'fort', ic: 'embaucher', disabled: pleine }), pleine && el('small', 'La zone est pleine : 5 au maximum.')],
    })
  }
  async function fermerLaPiece(p) {
    const r = await api.fermerPiece(p.cle)
    if (!r.ok) return mot(r.raison === 'habitee' ? 'Quelqu\'un travaille encore ici.' : 'Je n\'ai pas réussi à fermer cette zone.')
    fermer(); await relire(); mot(`La zone « ${p.nom} » a quitté l'open space. Son dossier n'a pas bougé.`, async () => { const x = await api.ajouterPiece(p.nom, ''); if (x.ok) await relire() }, 'La remettre')
  }
  function ecranNouvellePiece() {
    let nom = '', quoi = ''
    const erreur = el('p.avis.rouge', { hidden: true })
    const ajouter = async () => {
      const r = await api.ajouterPiece(nom, quoi)
      if (!r.ok) { erreur.hidden = false; erreur.textContent = { nom: 'Il me faut un nom de zone, sans signe spécial.', existe: 'Cette zone existe déjà.', plein: 'L\'open space est plein : 12 zones au maximum.' }[r.raison] || 'Je n\'ai pas pu construire la zone.'; return }
      S.jouer('pousse'); await relire(); ecranPiece(r.piece.cle)
    }
    ouvrir({ nom: 'nouvelle', titre: 'Une nouvelle zone', sous: 'Un chantier, une zone, un vrai dossier sur ton ordinateur.', avant: ecranMaison,
      corps: [champ('Son nom', texte('', v => { nom = v }, { max: 40, exemple: 'Voyage, Musique, Association…', 'data-viser': true, onkeydown: e => { if (e.key === 'Enter') ajouter() } })), champ('Ce que tu y fais', texte('', v => { quoi = v }, { lignes: 2, max: 200, exemple: 'Je prépare un voyage de deux semaines au Japon' }), 'Tes collègues liront cette phrase avant de travailler.'), erreur],
      pied: bouton('Construire', ajouter, { sorte: 'fort', ic: 'plus' }) })
  }

  // ---------------------------------------------------------------------------
  //  Écrire une note
  // ---------------------------------------------------------------------------
  const CONSEIL_SCEAU = { quoi: ['Quoi', 'Commence par un verbe : résume, compare, corrige…'], surQuoi: ['Sur quoi', 'Le sujet, un texte collé, ou un document joint'], attendu: ['Ce que j\'attends', 'La forme : 5 lignes, un tableau, 3 idées…'] }

  function ecranEcrire(id, { suite = null, document: joint = '', demande } = {}) {
    if (!tous().length) return ecranAllumer()
    const libre = tous().find(c => !travaux.has(c.id)) || tous()[0]
    const c = trouver(id) || libre
    if (travaux.has(c.id)) return ecranDirect(c.id)
    let t = demande !== undefined ? demande : brouillons.get(c.id) || '', doc = joint, avis = null
    const sceaux = {}
    const verifier = () => {
      const r = J.reperes(t, Boolean(doc))
      for (const k in sceaux) { const mis = suite ? true : r[k]; if (mis && !sceaux[k].classList.contains('mis') && t) S.jouer('tampon'); sceaux[k].classList.toggle('mis', mis); sceaux[k].lastChild.textContent = mis ? '' : CONSEIL_SCEAU[k][1] }
      return r
    }
    const zoneDoc = el('div.rangee')
    const peindreDoc = () => zoneDoc.replaceChildren(doc
      ? el('span.jointe', icone('fichier', 18), el('span', doc.split('/').pop()), rond('fermer', 'Retirer le document', () => { doc = ''; peindreDoc(); verifier() }))
      : bouton('Joindre un document', async () => {
        const r = await api.choisirDocument(c.zone)
        if (r.ok) { doc = r.nom; peindreDoc(); verifier(); S.jouer('papier') } else if (r.raison !== 'annule') dire({ gros: 'Ce document est trop gros : 20 Mo au maximum.', format: 'Je ne sais pas lire ce format. Un PDF, une image ou un texte, oui. Pour un Word, enregistre-le d\'abord en PDF.' }[r.raison] || 'Je n\'ai pas pu lire ce document.')
      }, { ic: 'trombone' }))
    const dire = (phrase, ...boutons) => { alerte.replaceChildren(el('p', phrase), boutons.length ? el('div.rangee', { style: { 'margin-top': '10px' } }, boutons) : ''); alerte.hidden = false; alerte.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }
    const alerte = el('div.avis', { hidden: true, role: 'alert' })
    const zone = texte(t, v => { t = v; if (!suite) brouillons.set(c.id, v); verifier(); alerte.hidden = true }, { lignes: 6, max: 2000, 'aria-label': 'Ta demande', 'data-viser': true, exemple: suite ? 'Plus court, et avec un exemple de plus.' : exemplePour(c) })
    zone.className = ''
    zone.addEventListener('keydown', e => { if (e.key === 'Enter' && e.ctrlKey) envoyer() })
    const envoyer = async (quandMeme = false) => {
      const refus = await poster(c, { demande: t, document: doc, suite, quandMeme })
      if (!refus) return
      if (refus === 'reserve') return dire('La réserve de café est vide pour aujourd\'hui. C\'est toi qui as choisi cette limite, alors c\'est toi qui décides.', bouton('Envoyer quand même', () => envoyer(true), { sorte: 'fort' }), bouton('Attendre demain', fermer))
      dire(PHRASE_REFUS[refus] || PHRASE_REFUS.erreur, refus === 'absent' && bouton('Regarder ça avec Clawd', ecranClaude, { sorte: 'fort' }))
    }
    const autres = tous().filter(x => !travaux.has(x.id))
    const corps = [
      suite && el('details', el('summary', 'Tu réponds à sa dernière note'), el('p', suite.reponse.slice(0, 700) + (suite.reponse.length > 700 ? '…' : ''))),
      el('div.lettre', el('p.cher', suite ? 'Merci. Et maintenant :' : `Cher collègue,`), zone, el('p.signe', D.etat.prenom || 'Moi')),
      alerte,
      !suite && el('div.sceaux', Object.entries(CONSEIL_SCEAU).map(([k, [n, a]]) => (sceaux[k] = el('div.sceau', el('i', icone('bien', 20)), el('b', n), el('span', a))))),
      zoneDoc,
    ]
    ouvrir({ nom: 'ecrire', id: c.id, titre: suite ? `Répondre à ${c.nom}` : `Une note pour ${c.nom}`, sous: c.mission, portrait: portraitDe(c), vue: ['collegue', c.id], corps,
      pied: [bouton('Envoyer', () => envoyer(), { sorte: 'fort', ic: 'lettre' }),
        el('small', `${MODELE[c.modele] || MODELE.haiku}. Il s'arrête tout seul à ${c.modele === 'sonnet' ? '0,50' : '0,10'} $ (prix API).`),
        !suite && el('span.pousse.rangee', { style: { gap: 0 } }, autres.length > 1 && bouton('Un autre', () => ecranDestinataire(), { sorte: 'nu' }), bouton('Sa fiche', () => ecranFiche(c.id), { sorte: 'nu' }))] })
    const cher = document.querySelector('.cher'); if (cher && !suite) cher.textContent = `Bonjour ${c.nom},`
    peindreDoc(); verifier()
  }
  function exemplePour(c) {
    const i = J.IDEES.find(x => x.nom === c.nom)
    return { Fichou: 'Résume mon cours sur les sous-réseaux en une fiche d\'une page, avec 3 exemples.', Quizia: 'Pose-moi 5 questions sur ce chapitre, de la plus facile à la plus dure.', Plume: 'Écris un mail de 8 lignes à mon tuteur pour décaler notre rendez-vous de jeudi.' }[i && i.nom] || 'Résume ce document en 5 points, avec des mots simples.'
  }
  function ecranDestinataire() {
    ouvrir({ nom: 'destinataire', titre: 'À qui écris-tu ?', corps: el('div.liste', tous().map(c => ligneDe(c, el('span.l-fin', nomPiece(c.zone)), () => ouvrirCollegue(c.id)))) })
  }
  const PHRASE_REFUS = {
    vide: 'La feuille est encore blanche.', longue: 'C\'est trop long pour une note : 2 000 caractères au maximum. Joins plutôt le texte en document.',
    floue: 'C\'est encore un peu flou, et une demande floue vide la cafetière pour rien. Que doit-il faire, et sur quoi ? Par exemple : « Résume ce cours en 5 points ».',
    occupe: 'Ce collègue travaille déjà. Attends sa réponse, ou écris à un autre.', complet: 'Trois collègues travaillent déjà en même temps. Laisse l\'un d\'eux finir.',
    piece: 'Quelqu\'un travaille déjà dans cette zone. Un à la fois : ainsi, on sait toujours qui a créé quel fichier.', absent: 'Je ne trouve pas Claude Code, qui fait vivre les collègues.',
    passerelle: 'Ce collègue travaille avec une autre IA, et elle n\'est plus reliée. Regarde dans les réglages.', collegue: 'Je ne retrouve plus la fiche de ce collègue.', document: 'Je ne retrouve plus le document joint. Joins-le de nouveau.',
    suite: 'Je ne retrouve plus la note à laquelle tu réponds.', erreur: 'Quelque chose a coincé. Rien n\'est perdu : ta note est toujours là, réessaie.',
  }

  /** Poste. Rend une raison si la note n'est pas partie (la feuille reste ouverte), sinon rien. */
  function poster(c, { demande, document: doc = '', suite = null, quandMeme = false }) {
    return new Promise(rendre => {
      const reperes = J.reperes(demande, Boolean(doc)), id = c.id
      let partie = false
      travaux.set(id, { demande, document: doc, gestes: ['lit ta note'], texte: '', depart: Date.now() })
      const partir = () => {
        if (partie) return; partie = true
        S.jouer('poste'); brouillons.delete(id); $('feuille').classList.add('part')
        M.courrier(id, false); M.travailler(id, true); marquerGeste(id)
        setTimeout(() => { if (travaux.has(id) && surFeuille('ecrire', id)) ecranDirect(id) }, 640)
        if (travaux.size >= 2) souvenir('engrenages')
        if (reperes.quoi && reperes.surQuoi && reperes.attendu && !suite) souvenir('boussole')
        if (doc) souvenir('loupe')
        if (suite) souvenir('talkie')
        rendre('')
      }
      // un refus arrive tout de suite ; passé ce délai, la note est bien partie
      const m = setTimeout(partir, 420)
      api.poster({ zone: c.zone, fichier: c.fichier, demande, document: doc, suiteDe: suite ? suite.id : '', quandMeme }).then(async r => {
        clearTimeout(m)
        if (!r.ok) {
          travaux.delete(id); oter('g' + id)
          if (!partie) return rendre(r.raison || 'erreur')
          M.travailler(id, false); await relire(); brouillons.set(id, demande)
          if (surFeuille('direct', id) || surFeuille('ecrire', id)) { ecranEcrire(id, { suite, document: doc, demande }); const a = document.querySelector('.f-corps [role=alert]'); a.textContent = PHRASE_REFUS[r.raison] || PHRASE_REFUS.erreur; a.hidden = false } else mot(PHRASE_REFUS[r.raison] || PHRASE_REFUS.erreur)
          return
        }
        partir(); await arrivee(id, r)
      })
    })
  }
  async function arrivee(id, r) {
    const regardait = surFeuille('direct', id) || surFeuille('ecrire', id)
    travaux.delete(id); oter('g' + id); M.travailler(id, false)
    await relire()
    if (r.lettre.raison === 'arret') { S.jouer('eteindre'); if (regardait) ecranLettre(r.lettre.id); return }
    S.jouer(r.lettre.ok ? 'carillon' : 'triste')
    if (regardait) ecranLettre(r.lettre.id, r)
    else mot(r.lettre.ok ? `${r.lettre.nom} t'a répondu.` : `${r.lettre.nom} n'a pas pu finir.`, () => ecranLettre(r.lettre.id, r), 'Ouvrir')
    if (r.lettre.ok) souvenir('enveloppe')
  }
  function marquerGeste(id) {
    const c = trouver(id), t = travaux.get(id); if (!c || !t) return
    const g = t.texte ? 'écrit sa réponse' : t.gestes[t.gestes.length - 1]
    const a = marques.get('g' + id)
    if (a) a.e.lastChild.textContent = g; else { oter('survol'); poser('g' + id, 'collegue', id, el('div.geste', el('b', c.nom), el('span', g))) }
  }
  api.surDirect(d => {
    const t = travaux.get(d.id); if (!t) return
    if (d.type === 'geste' && t.gestes[t.gestes.length - 1] !== d.texte) { t.gestes.push(d.texte); if (t.gestes.length > 40) t.gestes.splice(1, 1) }
    if (d.type === 'debut') t.texte = ''
    if (d.type === 'texte') t.texte = (t.texte + d.texte).slice(-60000)
    if (!t.prevu) { t.prevu = true; requestAnimationFrame(() => { t.prevu = false; if (travaux.get(d.id) === t) { marquerGeste(d.id); if (t.montrer) t.montrer() } }) }
  })

  function ecranDirect(id) {
    const c = trouver(id), t = travaux.get(id); if (!c || !t) return
    const etapes = el('ul.etapes'), ecrit = el('div'), temps = el('small')
    t.montrer = () => {
      if (!surFeuille('direct', id)) return
      const cadre = etapes.closest('.f-corps'), bas = cadre && cadre.scrollHeight - cadre.scrollTop - cadre.clientHeight < 60
      etapes.replaceChildren(...t.gestes.slice(-6).map(g => el('li', g[0].toUpperCase() + g.slice(1))))
      ecrit.replaceChildren(t.texte ? mettreEnPage(t.texte) : '')
      if (t.texte && ecrit.firstChild.lastChild) ecrit.firstChild.lastChild.classList.add('ecrit-encore')
      if (bas) cadre.scrollTop = cadre.scrollHeight
    }
    const horloge = setInterval(() => { if (!surFeuille('direct', id) || !travaux.has(id)) return clearInterval(horloge); temps.textContent = `Depuis ${duree(Date.now() - t.depart)}. Tu peux fermer et faire autre chose.` }, 1000)
    ouvrir({ nom: 'direct', id, titre: `${c.nom} travaille`, sous: 'En direct', portrait: portraitDe(c), vue: ['collegue', id],
      corps: [el('details', el('summary', 'Ta note'), el('p', t.demande)), etapes, ecrit],
      pied: [bouton('Arrêter', async e => { e.currentTarget.disabled = true; const r = await api.arreter(c.zone, c.fichier); if (r.ok) souvenir('sablier') }, { ic: 'arret' }), temps] })
    t.montrer()
  }

  // ---------------------------------------------------------------------------
  //  Lire une réponse
  // ---------------------------------------------------------------------------
  const POURQUOI = {
    arret: 'Tu as arrêté ce travail en route. Ce qui était déjà consommé est compté, le reste est économisé.',
    delai: 'Dix minutes ont passé sans réponse : j\'ai arrêté pour ne pas vider toute la réserve. Essaie de couper la demande en deux.',
    plafond: 'Le collègue a atteint la limite prévue pour une seule note. Demande quelque chose de plus petit, ou en plusieurs fois.',
    absent: 'Je n\'ai pas trouvé Claude Code sur ton ordinateur.', illisible: 'Claude Code n\'a pas répondu normalement. Vérifie ta connexion, puis réessaie.', erreur: 'Claude Code a rencontré un problème.',
  }
  async function ecranLettre(id, bilan = null) {
    const l = await api.lettre(id)
    if (!l || l.ok === undefined) return mot('Je ne retrouve plus cette note.')
    const qui = l.zone + '|' + l.fichier, c = trouver(qui)
    if (reponses.get(qui) === l.id) { reponses.delete(qui); M.courrier(qui, false); M.lettres(reponses.size); barre() }
    const jugement = el('div.rangee')
    const juger = async v => {
      await api.avis(l.id, v); l.avis = v; peindre()
      if (v === 'bien') { S.jouer('pousse'); if (c) M.sauter(c.id) } else if (c) ecranRevoir(c, l)
    }
    const peindre = () => jugement.replaceChildren(...(l.avis === 'bien' ? [el('small', 'Tu as aimé cette réponse.')] : [bouton('C\'est bien', () => juger('bien'), { ic: 'bien' }), c && c.ia === 'claude' ? bouton('À revoir', () => juger('pasbien'), { ic: 'revoir' }) : '']))
    peindre()
    const copie = bouton('Copier', async () => { try { await navigator.clipboard.writeText(l.reponse); copie.lastChild.textContent = 'Copié' } catch { mot('La copie n\'a pas marché.') } }, { sorte: 'nu', ic: 'copier' })
    const h = bilan && bilan.habitude
    ouvrir({ nom: 'lettre', id: l.id, titre: l.ok ? `La réponse de ${l.nom}` : `${l.nom} n'a pas fini`, sous: quand(l.date), portrait: c && portraitDe(c), vue: c ? ['collegue', c.id] : ['maison'],
      corps: [
        el('details', el('summary', 'Ta note'), el('p', l.demande), l.document && el('p.aide', 'Document joint : ' + l.document.split('/').pop())),
        !l.ok && el('p.avis.rouge', POURQUOI[l.raison] || POURQUOI.erreur),
        l.reponse && mettreEnPage(l.reponse, u => api.ouvrirLien(l.id, u)),
        l.fichiers.length > 0 && el('section', el('span.intertitre', 'Dans le dossier de la zone'), el('div.liste', l.fichiers.map(f => el('button.ligne', { type: 'button', onclick: async () => { const r = await api.ouvrirFichier(l.zone, f.chemin || f); if (!r.ok) mot('Ce fichier n\'est plus là.') } }, icone('fichier'), el('span.l-textes', el('b', f.chemin || f), f.action && el('small', f.action)))))),
        l.refus.length > 0 && el('p.avis', 'Il a voulu faire une chose que sa fiche ne permet pas. C\'est toi qui décides de ses droits : ouvre sa fiche si tu veux les élargir.'),
        el('details', el('summary', `${tasses(l.jetons)}, ${duree(l.duree)}`),
          el('p', `${nombre(l.lu)} tokens lus (sa fiche, ta note, les fichiers) et ${nombre(l.ecrit)} écrits.${l.coutUSD ? ` Au prix de l'API : ${dollars(l.coutUSD)}. Avec un abonnement, tu ne paies pas cette somme : la note use un peu de ton quota.` : ''}${h ? `\nC'est ${h.ratio > 1.3 ? nombre(h.ratio, 1) + ' fois plus que' : h.ratio < 0.75 ? 'moins que' : 'comme'} d'habitude pour lui.` : ''}`),
          l.autre && el('p', `L'autre IA a utilisé ${nombre(l.autre.jetons || 0)} tokens de son côté.`)),
      ],
      pied: [c && l.reponse && bouton('Répondre', () => ecranEcrire(c.id, { suite: l }), { sorte: 'fort', ic: 'repondre' }), c && !l.reponse && bouton('Réécrire', () => ecranEcrire(c.id, { demande: l.demande }), { sorte: 'fort', ic: 'plume' }), l.ok && jugement, l.reponse && el('span.pousse', copie)] })
  }

  const montrerEcart = e => el('div.ecart', e.map(x => el('div.' + (x.signe === '+' ? 'plus' : 'moins'), x.ligne)))
  async function ecranRevoir(c, l) {
    const f = await api.ficheCollegue(c.zone, c.fichier); if (!f.ok) return
    let motif = '', autre = ''
    const suite = el('div'), saisie = champ('Ce qu\'il doit savoir', texte('', v => { autre = v; proposer() }, { max: 160, exemple: 'Toujours tutoyer dans les mails' })); saisie.hidden = true
    const renvoyer = bouton('Corriger et renvoyer', () => ecrire(true), { sorte: 'fort', disabled: true }), seul = bouton('Corriger seulement', () => ecrire(false), { disabled: true })
    const ecrire = async encore => {
      const r = await api.corrigerFiche(c.zone, c.fichier, motif, autre, true); if (!r.ok) return
      souvenir('gomme'); await relire()
      if (encore) ecranEcrire(c.id, { demande: l.demande, document: l.document ? l.document.split('/').pop() : '' }); else { fermer(); mot(`La fiche de ${c.nom} est corrigée.`) }
    }
    const proposer = async () => {
      const r = await api.corrigerFiche(c.zone, c.fichier, motif, autre, false), ok = r.ok && r.ecart.length > 0
      renvoyer.disabled = seul.disabled = !ok
      suite.replaceChildren(ok ? el('div.champ', el('span.champ-titre', 'Ce qui change dans sa fiche'), montrerEcart(r.ecart), el('p.aide', r.explication))
        : r.raison === 'deja' ? el('p.avis', 'Sa fiche le dit déjà. Le mieux est de lui répondre, en précisant ce qui manque.') : '')
    }
    ouvrir({ nom: 'revoir', id: c.id, titre: 'Qu\'est-ce qui n\'allait pas ?', sous: `Ce n'est pas la faute de ${c.nom} : un collègue fait ce que dit sa fiche.`, portrait: portraitDe(c), vue: ['collegue', c.id], avant: () => ecranLettre(l.id),
      corps: [choix(f.motifs, '', v => { motif = v; saisie.hidden = v !== 'autre'; proposer() }, { nom: 'Ce qui n\'allait pas' }), saisie, suite], pied: [renvoyer, seul] })
  }

  async function ecranCourrier() {
    const l = await api.courrier(), liste = el('div.liste')
    if (!Array.isArray(l)) return
    const montrer = q => {
      const s = q.trim().toLowerCase(), v = l.filter(x => !s || (x.nom + ' ' + x.demande + ' ' + x.reponse).toLowerCase().includes(s))
      liste.replaceChildren(...v.slice(0, 120).map(x => { const c = trouver(x.zone + '|' + x.fichier); return el('button.ligne' + (x.lue ? '' : '.neuve'), { type: 'button', onclick: () => ecranLettre(x.id) }, c ? el('img', { src: portraitDe(c), alt: '' }) : icone('lettre', 30), el('span.l-textes', el('b', x.nom), el('small', x.demande)), el('time', quand(x.date))) }))
      if (!v.length) liste.append(el('p.ligne.aide', l.length ? 'Aucune note ne parle de ça.' : 'La boîte est vide. Les réponses de tes collègues arriveront ici.'))
    }
    ouvrir({ nom: 'courrier', titre: 'Le courrier', sous: l.length ? `${l.length} note${l.length > 1 ? 's' : ''}, gardée${l.length > 1 ? 's' : ''} sur ton ordinateur` : '', corps: [l.length > 6 && texte('', montrer, { exemple: 'Chercher dans les notes', max: 60, 'aria-label': 'Chercher' }), liste],
      pied: tous().length ? bouton('Écrire', () => ecranEcrire(), { sorte: 'fort', ic: 'plume' }) : null })
    montrer('')
  }

  // ---------------------------------------------------------------------------
  //  Embaucher un collègue
  // ---------------------------------------------------------------------------
  function ecranAllumer(zone) {
    const places = D.etat.pieces.filter(p => tous().filter(c => c.zone === p.cle).length < M.posteMax)
    if (!places.length) return mot('Toutes les zones sont pleines. Ajoute une zone, ou laisse partir un collègue.')
    const p = { zone: places.some(x => x.cle === zone) ? zone : places[0].cle, mission: '', critere: '', interdits: ['inventer'], interditAutre: '', niveau: 'executer', acces: ['lire'], executant: 'claude', nom: '', teinte: 'ocre', accessoire: 'rien', idee: null }
    const imaginer = () => { M.imaginer(p.zone, { teinte: p.teinte, accessoire: p.accessoire, ia: p.executant }); regarder('creation', p.zone) }
    const feuilleDe = o => ouvrir({ nom: 'allumer', vue: ['creation', p.zone], ...o })
    const choisirPiece = () => places.length > 1 && champ('Dans quelle zone ?', choix(places.map(x => [x.cle, x.nom]), p.zone, v => { p.zone = v; imaginer() }, { nom: 'Zone' }))
    // « Qui fait le travail ? » : seulement si une autre IA est reliée. La silhouette change avec elle.
    const choisirIA = apres => { const v = D.passerelles; if (!v.length) return null
      const boite = el('div'), peindre = () => boite.replaceChildren(champ('Qui fait le travail ?', choix(E.EXECUTANTS.filter(([k]) => k === 'claude' || v.includes(k)).map(([k]) => [k, visageIA(k, p)]), p.executant, x => { p.executant = x; imaginer(); apres() }, { sorte: 'ias', nom: 'IA' })))
      peindre(); boite.repeindre = peindre; return boite }
    const erreur = phrase => { const e = document.querySelector('.f-corps .avis.rouge'); e.textContent = phrase; e.hidden = false; e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }
    const alerte = () => el('p.avis.rouge', { hidden: true, role: 'alert' })

    function idees() {
      const aides = D.etat.aides || [], pris = new Set(tous().map(c => c.nom))
      const triees = J.IDEES.filter(i => !pris.has(i.nom)).sort((a, b) => b.pour.some(x => aides.includes(x)) - a.pour.some(x => aides.includes(x)))
      feuilleDe({ titre: 'Un nouveau collègue', sous: 'Un collègue a une seule mission. C\'est ce qui le rend bon.', corps: [choisirPiece(),
        el('div.idees', triees.map(i => el('button.idee', { type: 'button', onclick() { Object.assign(p, { ...i, interdits: [...i.interdits], acces: [...i.acces], idee: i }); allure() } }, el('img', { src: M.portrait(i), alt: '' }), el('b', i.nom), el('small', i.titre))),
          el('button.idee.libre', { type: 'button', onclick() { p.idee = null; mission() } }, icone('plus', 30), el('b', 'Mon idée'), el('small', 'J\'invente le mien')))] })
      M.imaginer('')
    }
    function mission() {
      feuilleDe({ titre: 'Sa mission', sous: 'Deux phrases, et il saura quoi faire.', avant: idees, corps: [
        champ('Que fait-il ?', texte(p.mission, v => { p.mission = v }, { lignes: 2, exemple: 'Résumer mes cours en fiches d\'une page', 'data-viser': true }), 'Une phrase qui commence par un verbe.'),
        champ('À quoi verras-tu que c\'est réussi ?', texte(p.critere, v => { p.critere = v }, { lignes: 2, exemple: 'Une page maximum, avec 3 exemples' }), 'Quelque chose qui se voit : une longueur, un nombre, une forme.'), alerte()],
        pied: bouton('Continuer', () => {
          if (E.estFloue(p.mission)) return erreur('Il fait quoi, et pour quel résultat ? Par exemple : « Résumer mes cours en fiches d\'une page ».')
          if (!E.commenceParVerbe(p.mission)) return erreur('Commence par un verbe, comme une consigne : « Résumer… », « Relire… », « Préparer… ».')
          if (E.estFloue(p.critere)) return erreur('Comment le verras-tu, concrètement ? Par exemple : « une page maximum » ou « 3 exemples ».')
          limites()
        }, { sorte: 'fort' }) })
      imaginer()
    }
    function limites() {
      const suite = el('div.champ')
      const autre = texte(p.interditAutre, v => { p.interditAutre = v }, { max: 60, exemple: 'Parler de politique', 'aria-label': 'Autre interdit' }); autre.hidden = !p.interdits.includes('autre')
      const peindre = () => suite.replaceChildren(...(p.executant !== 'claude' ? [el('p.avis', `Il confie le travail à ${nomIA(p.executant)}, sur son quota à elle, puis relit le résultat avant de te répondre. ${SILHOUETTE[p.executant] || ''}`)] : [
        champ('Son modèle', choix([['executer', 'Haiku', 'Vif et économe, pour les tâches simples'], ['reflechir', 'Sonnet', 'Réfléchit mieux, coûte 10 à 30 fois plus']], p.niveau, v => { p.niveau = v }, { sorte: 'cartes', nom: 'Modèle' })),
        champ('Ses droits', choix([['ecrire', 'Créer des fichiers'], ['web', 'Chercher sur internet']], p.acces.filter(a => a !== 'lire'), v => { p.acces = ['lire', ...v] }, { multiple: true, nom: 'Droits' }), 'Il peut toujours lire sa zone. N\'ajoute que le nécessaire : moins il a de droits, plus il est sûr.')]))
      peindre()
      feuilleDe({ titre: 'Ses limites', sous: 'Elles comptent plus que ses talents.', avant: mission, corps: [
        champ('Ce qu\'il ne doit jamais faire', choix(E.INTERDITS, p.interdits, v => { p.interdits = v; autre.hidden = !v.includes('autre') }, { multiple: true, nom: 'Interdits' })), autre,
        choisirIA(peindre), suite],
        pied: bouton('Continuer', allure, { sorte: 'fort' }) })
      imaginer()
    }
    function allure() {
      const contradiction = p.interdits.includes('fichiers') && p.acces.includes('ecrire')
      // une idée toute prête n'est pas passée par « Ses limites » : on choisit l'IA ici
      const resume = el('p'), resumer = () => { resume.textContent = `C'est réussi quand : ${p.critere}.\n` + (p.executant !== 'claude' ? `Il confie le travail à ${nomIA(p.executant)}, sur son quota à elle, puis relit le résultat. ${SILHOUETTE[p.executant] || ''}`
        : `Il travaille avec ${MODELE[p.niveau === 'reflechir' ? 'sonnet' : 'haiku']}. Il peut ${['lire sa zone', p.acces.includes('ecrire') && 'créer des fichiers', p.acces.includes('web') && 'chercher sur internet'].filter(Boolean).join(', ')}.`) }
      const ias = p.idee ? choisirIA(resumer) : null; resumer()
      feuilleDe({ titre: 'Son allure', sous: p.idee ? p.mission + '.' : 'Le voilà, dans la zone.', avant: p.idee ? idees : limites, corps: [
        champ('Son nom', texte(p.nom, v => { p.nom = v }, { max: 30, exemple: 'Pépin, Biscotte, Le relecteur…', 'data-viser': !p.nom })),
        champ('Sa couleur', choix(Object.entries(J.TEINTES).map(([k, h]) => [k, el('i', { style: { background: h }, title: k })]), p.teinte, v => { p.teinte = v; imaginer(); if (ias) ias.repeindre() }, { sorte: 'teintes', nom: 'Couleur' })),
        champ('Il porte', choix(J.ACCESSOIRES, p.accessoire, v => { p.accessoire = v; imaginer(); if (ias) ias.repeindre() }, { nom: 'Accessoire' })),
        ias, p.idee && el('details', el('summary', 'Sa mission et ses limites'), resume, el('div', { style: { 'margin-top': '9px' } }, bouton('Tout changer', mission, { sorte: 'nu' }))),
        contradiction && el('p.avis', 'Il a le droit de créer des fichiers, mais aussi l\'interdiction de le faire sans demander. Comme personne ne peut lui répondre pendant qu\'il travaille, il n\'écrira rien.'), alerte()],
        pied: bouton('Voir sa fiche', () => { if (!p.nom.trim()) return erreur('Il lui faut un nom.'); fiche() }, { sorte: 'fort' }) })
      imaginer()
    }
    async function fiche() {
      const r = await api.apercuAgent(p)
      if (!r.ok) return erreur('Je n\'ai pas pu préparer sa fiche. Vérifie sa zone et ses limites.')
      if (r.existe) return erreur('Quelqu\'un porte déjà ce nom dans cette zone. Trouve-lui un autre nom.')
      feuilleDe({ titre: p.nom, sous: `S'installe dans « ${nomPiece(p.zone)} »`, avant: allure, portrait: M.portrait({ teinte: p.teinte, accessoire: p.accessoire, ia: p.executant }), corps: [
        el('div.redige', el('p', el('strong', 'Sa mission. '), p.mission + '.'), el('p', el('strong', 'C\'est réussi quand. '), p.critere + '.')),
        el('details', el('summary', 'Le fichier qui sera créé'), el('p.aide', r.chemin), el('pre', r.contenu)),
        el('p.aide', 'C\'est un vrai agent Claude Code : un simple fichier texte, rangé chez toi. Tu pourras le changer quand tu veux.'), alerte()],
        pied: bouton('L\'embaucher', embaucher, { sorte: 'fort', ic: 'embaucher' }) })
      imaginer()
    }
    async function embaucher() {
      const r = await api.embaucher(p)
      if (!r.ok) return erreur(r.raison === 'existe' ? 'Quelqu\'un porte déjà ce nom dans cette zone.' : 'Je n\'ai pas pu écrire sa fiche.')
      const c = r.equipe.find(x => x.zone === p.zone && r.chemin.replace(/\\/g, '/').endsWith('/' + x.fichier + '.md'))
      if (c) await api.habiller(c.zone, c.fichier, { teinte: p.teinte, accessoire: p.accessoire })
      S.jouer('tampon'); setTimeout(() => S.jouer('pousse'), 500)
      M.imaginer(''); await relire()
      const id = c && c.zone + '|' + c.fichier
      if (id) { ouvrir({ nom: 'ne', id, titre: `${p.nom} est là`, sous: 'Il ne se souvient de rien entre deux notes : dis-lui toujours ce qu\'il doit savoir.', portrait: M.portrait({ teinte: p.teinte, accessoire: p.accessoire, ia: p.executant }), vue: ['collegue', id], corps: [], pied: [bouton('Lui écrire', () => ecranEcrire(id), { sorte: 'fort', ic: 'plume' }), bouton('Plus tard', fermer)] }); M.sauter(id) } else fermer()
      if (p.executant === 'claude' && p.acces.length === 1) souvenir('cadenas')
      if (/reli|relecture|v[eé]rif|corrig|contr[oô]l/i.test(p.mission)) souvenir('lunettes')
    }
    idees()
  }

  // ---------------------------------------------------------------------------
  //  La fiche d'un collègue
  // ---------------------------------------------------------------------------
  async function ecranFiche(id) {
    const c = trouver(id); if (!c) return
    const [f, dep] = await Promise.all([api.ficheCollegue(c.zone, c.fichier), api.depenses()])
    if (!f.ok) return mot(PHRASE_REFUS.collegue)
    const v = f.vue, n = { mission: v.mission, critere: v.critere, interdits: v.interdits.join('\n'), modele: v.modele, ecrit: v.ecrit }, depart = JSON.stringify(n)
    const cumul = (dep.equipe.find(x => x.zone === c.zone && x.fichier === c.fichier) || {}).cumul || {}
    const garder = bouton('Enregistrer', async () => {
      const r = await api.modifierFiche(c.zone, c.fichier, { ...n, interdits: n.interdits.split('\n') })
      if (!r.ok) return mot('Sa mission est trop courte pour qu\'il la comprenne.')
      await relire(); fermer(); mot(r.attention || (r.ecart.length ? `La fiche de ${c.nom} est à jour.` : 'Rien n\'a changé.'), r.ecart.length ? () => annuler() : null, 'Annuler')
    }, { sorte: 'fort', disabled: true })
    const annuler = async () => { const r = await api.annulerFiche(c.zone, c.fichier); await relire(); mot(r.ok ? 'Sa fiche est revenue comme avant.' : 'Il n\'y a pas de version plus ancienne.') }
    const touche = () => { garder.disabled = JSON.stringify(n) === depart }
    let a = { ...c.allure }
    const habiller = async () => { const r = await api.habiller(c.zone, c.fichier, a); if (r.ok) { c.allure = { ...a }; D.maison = r.maison; M.peupler(tous().map(x => ({ ...x, travaille: travaux.has(x.id) }))); const im = document.querySelector('.f-tete .portrait'); if (im) im.src = portraitDe(c) } }
    ouvrir({ nom: 'fiche', id, titre: c.nom, sous: cumul.taches ? `${cumul.taches} note${cumul.taches > 1 ? 's' : ''}, ${tasses(cumul.jetons)} depuis le début` : 'N\'a pas encore travaillé', portrait: portraitDe(c), vue: ['collegue', id], avant: () => ouvrirCollegue(id), corps: [
      champ('Sa mission', texte(n.mission, x => { n.mission = x; touche() }, { lignes: 2 })),
      champ('C\'est réussi quand', texte(n.critere, x => { n.critere = x; touche() }, { lignes: 2 })),
      champ('Il ne doit jamais', texte(n.interdits, x => { n.interdits = x; touche() }, { lignes: 3, max: 900 }), 'Une règle par ligne.'),
      v.ia === 'claude' ? [champ('Son modèle', choix([['haiku', 'Haiku', 'Vif et économe'], ['sonnet', 'Sonnet', 'Réfléchit mieux']], n.modele, x => { n.modele = x; touche() }, { sorte: 'cartes', nom: 'Modèle' })),
        champ('Ses droits', choix([['ecrire', 'Créer des fichiers dans sa zone']], n.ecrit ? ['ecrire'] : [], x => { n.ecrit = x.includes('ecrire'); touche() }, { multiple: true, nom: 'Droits' }), v.web ? 'Il peut aussi chercher sur internet.' : '')] : el('p.avis', `Il confie son travail à ${nomIA(v.ia)}, puis le relit. ${SILHOUETTE[v.ia] || ''}`),
      champ('Sa couleur', choix(Object.entries(J.TEINTES).map(([k, h]) => [k, el('i', { style: { background: h }, title: k })]), a.teinte, x => { a = { ...a, teinte: x }; habiller() }, { sorte: 'teintes', nom: 'Couleur' })),
      champ('Il porte', choix(J.ACCESSOIRES, a.accessoire, x => { a = { ...a, accessoire: x }; habiller() }, { nom: 'Accessoire' })),
      el('details', el('summary', 'Le fichier'), el('p.aide', f.chemin), el('pre', f.contenu)),
      el('div.rangee', v.ia === 'claude' && bouton('Comparer les deux modèles', () => ecranBalance(id), { ic: 'balance' }), bouton('Le laisser partir', () => laisserPartir(c), { sorte: 'nu' }))],
      pied: [garder, bouton('Revenir à la version d\'avant', annuler, { sorte: 'nu' })] })
  }
  async function laisserPartir(c) {
    if (travaux.has(c.id)) return mot('Il travaille encore. Arrête-le d\'abord.')
    const r = await api.renvoyer(c.zone, c.fichier); if (!r.ok) return mot(PHRASE_REFUS.erreur)
    S.jouer('eteindre'); fermer(); await relire()
    mot(`${c.nom} est parti. Sa fiche est gardée.`, async () => { const x = await api.reembaucher(c.zone, r.archive); if (x.ok) { S.jouer('pousse'); await relire() } }, 'Le reprendre')
  }

  // ---------------------------------------------------------------------------
  //  La balance : la même demande, deux modèles
  // ---------------------------------------------------------------------------
  function ecranBalance(id) {
    const c = trouver(id); let t = ''
    const alerte = el('p.avis', { hidden: true, role: 'alert' })
    const peser = async quandMeme => {
      if (travaux.has(id)) return
      const refus = r => { alerte.hidden = false; alerte.replaceChildren(PHRASE_REFUS[r] || (r === 'reserve' ? 'La réserve de café est vide pour aujourd\'hui. ' : PHRASE_REFUS.erreur), r === 'reserve' ? bouton('Peser quand même', () => peser(true)) : '') }
      travaux.set(id, { demande: t, gestes: ['pèse les deux réponses'], texte: '', depart: Date.now() })
      b.disabled = true; alerte.hidden = false; alerte.textContent = 'Haiku répond d\'abord, puis Sonnet. Environ une minute.'
      M.travailler(id, true); marquerGeste(id)
      const r = await api.comparer({ zone: c.zone, fichier: c.fichier, demande: t, quandMeme: quandMeme === true })
      travaux.delete(id); oter('g' + id); M.travailler(id, false); b.disabled = false
      const la = surFeuille('balance', id)
      if (!r.ok) { if (la) refus(r.raison); return }
      await relire(); S.jouer('carillon'); souvenir('balance')
      const cote = (nom, x) => el('div', el('b', nom), el('small.aide', `${tasses(x.jetons)}, ${duree(x.duree)}, ${dollars(x.coutUSD)}`), x.ok ? mettreEnPage(x.texte) : el('p.aide', POURQUOI[x.raison] || POURQUOI.erreur))
      ouvrir({ nom: 'balance', id, titre: 'La balance', sous: 'Lis les deux, puis choisis.', portrait: portraitDe(c), vue: ['collegue', id], corps: [
        r.comparaison.ratioCout > 0 && el('p.avis', `Sur cette demande, Sonnet a coûté ${nombre(r.comparaison.ratioCout, 1)} fois le prix de Haiku. Est-ce que ça se voit dans la réponse ?`),
        el('div.deux', cote('Haiku', r.haiku), cote('Sonnet', r.sonnet))],
        pied: ['haiku', 'sonnet'].map(m => bouton(`Garder ${MODELE[m]}`, async () => { await api.modifierFiche(c.zone, c.fichier, { modele: m }); await relire(); fermer(); mot(`${c.nom} garde ${MODELE[m]}.`) }, { sorte: '' })) })
    }
    const b = bouton('Peser', () => peser(false), { sorte: 'fort', ic: 'balance' })
    ouvrir({ nom: 'balance', id, titre: 'La balance', sous: 'La même demande à Haiku et à Sonnet, pour voir si le plus cher en vaut la peine.', portrait: portraitDe(c), vue: ['collegue', id], avant: () => ecranFiche(id),
      corps: [champ('Ta demande', texte('', v => { t = v }, { lignes: 4, max: 2000, exemple: exemplePour(c), 'data-viser': true })), alerte], pied: [b, el('small', 'Deux vraies réponses : elles comptent dans tes tasses.')] })
  }

  // ---------------------------------------------------------------------------
  //  La machine à café : ce qui est vraiment consommé
  // ---------------------------------------------------------------------------
  async function ecranReserve() {
    const d = await api.depenses(), R = D.maison.reglages.reserve, bu = J.tasses(d.jour.jetons)
    const jauge = (v, nom) => el('div.champ', el('span', `${nom} : ${nombre(v * 100)} %`), el('div.jauge' + (v >= 0.85 ? '.pleine' : ''), el('i', { style: { width: Math.min(100, v * 100) + '%' } })))
    const equipe = d.equipe.filter(x => x.cumul.taches).sort((a, b) => b.cumul.jetons - a.cumul.jetons)
    ouvrir({ nom: 'reserve', titre: 'La machine à café', sous: 'Une tasse, ce sont 10 000 tokens : les petits morceaux de mots qu\'une IA lit et écrit.', vue: ['cafe'], corps: [
      el('div', el('p.gros', tasses(d.jour.jetons), R ? el('small', ` sur ${R} aujourd'hui`) : el('small', ' aujourd\'hui')), R > 0 && el('div.jauge' + (bu >= R ? '.pleine' : ''), { style: { 'margin-top': '10px' } }, el('i', { style: { width: Math.min(100, bu / R * 100) + '%' } })),
        d.jour.coutUSD > 0 && el('p.aide', { style: { 'margin-top': '8px' } }, `Environ ${dollars(d.jour.coutUSD)} au prix de l'API. Avec un abonnement, tu ne paies pas cette somme.`)),
      champ('Ta réserve du jour', choix(J.RESERVES.map(r => [r, r ? `${r} tasses` : 'Sans limite']), R, async v => { await regler({ reserve: v }); if (v) souvenir('cafe'); coin(); ecranReserve() }, { nom: 'Réserve' }), 'Quand la réserve est vide, je te demande avant d\'aller plus loin. Une note courte consomme environ une demi-tasse, et bien plus s\'il y a un long document à lire.'),
      d.quota && el('div.champ', el('span.champ-titre', 'Ton forfait Claude'), jauge(d.quota.session, 'Session de 5 heures'), d.quota.semaine !== null && jauge(d.quota.semaine, 'Semaine'), el('small.aide', `Vu ${quand(d.quota.vu)}, à ta dernière note.`)),
      equipe.length > 0 && el('section', el('span.intertitre', 'Depuis le début'), el('div.liste', equipe.map(x => { const c = trouver(x.zone + '|' + x.fichier); return ligneDe(c, el('span.l-fin', tasses(x.cumul.jetons)), () => ecranFiche(c.id)) })))] })
  }

  function ecranEtagere(choisi) {
    const eus = D.maison.souvenirs, s = J.SOUVENIRS.find(x => x.cle === choisi)
    ouvrir({ nom: 'etagere', titre: 'L\'étagère', sous: 'Un objet pour chaque bon réflexe avec une IA. Ils arrivent tout seuls, sans se presser.', vue: ['etagere'], corps: [
      el('div.vitrine', J.SOUVENIRS.map(x => el('button' + (eus[x.cle] ? '' : '.absent') + (x.cle === choisi ? '.pris' : ''), { type: 'button', onclick: () => ecranEtagere(x.cle) }, el('img', { src: M.photoSouvenir(x.cle), alt: '' }), el('span', eus[x.cle] ? x.nom : 'Pas encore')))),
      s && el('div.avis', { role: 'status' }, eus[s.cle] ? [el('b', s.nom), el('p', s.appris)] : [el('b', 'Pour le trouver'), el('p', s.geste)])] })
  }

  // ---------------------------------------------------------------------------
  //  Clawd : un tour de la maison, sans IA
  // ---------------------------------------------------------------------------
  async function ecranClawd() {
    const [obs, dep] = await Promise.all([api.diagnostic(), api.depenses()])
    const liste = [...obs.filter(o => o.cle !== 'vide' && o.cle !== 'difficulte'), ...dep.conseils]
    const action = o => {
      const id = o.collegues ? o.collegues[0] && o.collegues[0].zone + '|' + o.collegues[0].fichier : o.zone && o.zone + '|' + o.fichier
      if (o.cle === 'relecteur') return bouton('En embaucher un', () => ecranAllumer(o.zone))
      return id && trouver(id) && bouton('Voir sa fiche', () => ecranFiche(id))
    }
    const astuces = ['Colle le texte dans la note, ou joins le document : une IA qui a la source sous les yeux invente beaucoup moins.', 'Dis toujours la forme que tu attends : « en 5 lignes », « dans un tableau ». C\'est le repère qu\'on oublie le plus.', 'Ne mets jamais un mot de passe dans une note. Une IA n\'en a pas besoin pour t\'aider.', 'Avant d\'utiliser une réponse importante, vérifie un chiffre ou un nom au hasard. S\'il est faux, vérifie tout.', 'Une réponse presque bonne ? Réponds en une phrase plutôt que de tout recommencer.']
    ouvrir({ nom: 'clawd', titre: 'Clawd', sous: 'Fait tourner l\'open space', portrait: M.portrait({}, true), vue: ['guide'], corps: [
      el('p.redige', !tous().length ? 'Le café est prêt, mais il n\'y a encore personne. Embauche un collègue pour une chose que tu refais souvent.' : liste.length ? 'J\'ai fait le tour des zones. Voilà ce que j\'ai remarqué.' : 'J\'ai fait le tour des zones : tout va bien. Va prendre un café.'),
      liste.slice(0, 4).map(o => el('div.avis', el('p', o.texte), action(o) && el('div', { style: { 'margin-top': '9px' } }, action(o)))),
      el('details', el('summary', 'Une astuce à la pause café'), el('p', astuces[new Date().getDate() % astuces.length]))],
      pied: tous().length ? null : bouton('Embaucher un collègue', () => ecranAllumer(), { sorte: 'fort', ic: 'embaucher' }) })
  }

  // ---------------------------------------------------------------------------
  //  Claude Code : ce qui fait vivre les collègues
  // ---------------------------------------------------------------------------
  async function ecranClaude() {
    ouvrir({ nom: 'claude', titre: 'Claude Code', sous: 'C\'est lui qui fait vivre les collègues.', portrait: M.portrait({}, true), vue: ['guide'], corps: el('p.aide', 'Je regarde s\'il est là…') })
    claude = await window.claude.etat()
    if (!surFeuille('claude')) return
    const c = claude, pret = c.installe && c.connecte && c.adapte !== false
    const encore = bouton('Vérifier de nouveau', ecranClaude)
    ouvrir({ nom: 'claude', titre: pret ? 'Tout est prêt' : 'Il manque une étape', sous: 'Claude Code fait vivre les collègues.', portrait: M.portrait({}, true), vue: ['guide'], corps: [
      !c.installe ? [el('p', 'Claude Code n\'est pas installé sur cet ordinateur. C\'est un programme gratuit d\'Anthropic, à utiliser avec un compte Claude payant. Si tu cliques, une fenêtre s\'ouvre et lance la commande officielle :'), el('details', { open: true }, el('summary', 'La commande'), el('pre', c.commande)), el('div.rangee', bouton('Installer Claude Code', () => window.claude.installer(), { sorte: 'fort' }), bouton('Lire l\'aide officielle', () => window.claude.aide(), { sorte: 'nu' }))]
        : !c.connecte ? [el('p', 'Claude Code est installé, mais pas encore relié à ton compte. Si tu cliques, ton navigateur s\'ouvre sur la page officielle. OpenSpace ne voit jamais ton mot de passe.'), el('div', bouton('Me connecter', () => window.claude.connecter(), { sorte: 'fort' }))]
          : c.adapte === false ? [el('p', 'Le compte relié est gratuit : il ne permet pas d\'utiliser Claude Code. Il faut un abonnement Pro ou Max, ou un compte API.'), el('div', bouton('Voir les offres', () => window.claude.offres()))]
            : [el('p', `Version ${c.version}, connecté${c.abonnement ? ` avec l'offre ${c.abonnement}` : ''}. Tes collègues peuvent travailler.`), c.cleApi && el('p.avis', 'Une clé API est enregistrée sur cet ordinateur : tes notes peuvent être facturées sur cette clé plutôt que sur ton abonnement.')]],
      pied: pret ? [bouton(tous().length ? 'Écrire une note' : 'Embaucher un collègue', () => tous().length ? ecranEcrire() : ecranAllumer(), { sorte: 'fort' }), encore] : [encore, bouton('Plus tard', fermer, { sorte: 'nu' })] })
  }

  async function ecranReglages() {
    const r = D.maison.reglages, ia = await api.ia(), P = { prenom: D.etat.prenom, niveau: D.etat.niveau, style: D.etat.style }
    const curseur = (nom, cle) => el('label.curseur', el('span', nom), el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: r[cle], oninput: e => { S.regler({ [cle]: Number(e.target.value) }) }, onchange: async e => { await regler({ [cle]: Number(e.target.value) }); S.jouer('carillon') } }))
    let m = 0; const profil = () => { clearTimeout(m); m = setTimeout(async () => { const x = await api.profil(P); if (x.ok) D.etat = x.etat }, 500) }
    const trouvees = ia.filter(x => x.trouve)
    ouvrir({ nom: 'reglages', titre: 'Réglages', corps: [
      champ('Ton prénom', texte(P.prenom, v => { P.prenom = v; profil() }, { max: 40 })),
      champ('On t\'explique', choix(window.Accueil.STYLES, P.style, v => { P.style = v; profil() }, { nom: 'Style' }), 'Tes collègues lisent ça avant chaque note.'),
      champ('L\'IA et toi', choix(window.Accueil.NIVEAUX, P.niveau, v => { P.niveau = v; profil() }, { nom: 'Niveau' })),
      el('div.champ', el('span.champ-titre', 'L\'ambiance'), curseur('Sons', 'sons'), curseur('Musique', 'musique'), choix([['calme', 'Sans neige ni feuilles qui tombent']], r.calme ? ['calme'] : [], v => regler({ calme: v.includes('calme') }), { multiple: true, nom: 'Calme' })),
      el('div.champ', el('span.champ-titre', 'Les voisins'), trouvees.length ? choix(trouvees.map(x => [x.cle, visageIA(x.cle, { teinte: 'ocre', accessoire: 'rien' })]), trouvees.filter(x => x.actif).map(x => x.cle), async v => { for (const x of trouvees) if (x.actif !== v.includes(x.cle)) { x.actif = !x.actif; await api.activerIA(x.cle, x.actif) } await relire() }, { multiple: true, sorte: 'ias', nom: 'Autres IA' }) : null,
        el('small.aide', trouvees.length ? 'Ces IA sont installées sur ton ordinateur. Coche celles à qui un collègue peut confier du travail : sa silhouette change selon l\'IA.' : 'Aucune autre IA trouvée sur cet ordinateur. Antigravity et Codex peuvent se relier ici.')),
      el('div.rangee', bouton('Claude Code', ecranClaude, { ic: 'clawd' }), bouton('Ouvrir mon dossier', () => api.ouvrirDossier(), { ic: 'dossier' })),
      el('p.aide', `OpenSpace ${D.version}, logiciel libre (GPL-3.0). Tout reste dans ${D.racine}. Projet indépendant, sans lien avec Anthropic.`)] })
  }

  // ---------------------------------------------------------------------------
  //  Entrer dans la maison
  // ---------------------------------------------------------------------------
  async function entrer() {
    await relire(); appliquerReglages()
    $('barre').hidden = $('coin').hidden = false
    M.vue('maison')
  }
  window.Interface = { relire, entrer, souvenir, direClawd, mot, fermer, ecranAllumer, ecranClaude, ecranEcrire, ecranReserve, ecranEtagere, ecranClawd, ecranReglages, ecranCourrier, ecranMaison, ecranPiece, ecranFiche, ecranBalance, ecranLettre, ouvrirCollegue, donnees: () => D, travaux }
})()
