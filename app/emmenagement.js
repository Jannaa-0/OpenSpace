// OpenSpace 3 — l'arrivée. La première fois : des bureaux dans le noir, un
// interrupteur, et un open space qui pousse avec les réponses. Aucun token n'est utilisé.
;(async function () {
  'use strict'
  const { $, el, icone, bouton, choix, texte } = window.Papier
  const A = window.Accueil, M = window.Monde, S = window.Sons, I = window.Interface, api = window.openspace
  const recit = $('recit')
  const attendre = ms => new Promise(r => setTimeout(r, ms))
  document.addEventListener('pointerdown', () => S.reveiller()); document.addEventListener('keydown', () => S.reveiller())

  M.demarrer($('scene'))
  const D = await api.etat()
  S.regler({ sons: D.maison.reglages.sons, musique: D.maison.reglages.musique }); M.calme(D.maison.reglages.calme)
  // les lumières sont déjà allumées : on entre, simplement
  if (D.etat && D.maison.souvenirs.interrupteur) { await I.entrer(); return }

  // ---- Il fait nuit ----
  M.definir({ pieces: [], ambiances: {}, souvenirs: [], reste: 9, courrier: 0 })
  M.eteindre(true); M.vue('intro')
  await new Promise(allume => {
    const disque = el('button.interrupteur', { type: 'button', 'aria-label': 'Allumer les lumières' }, icone('allumer', 44))
    let k = 0, tenu = false, fini = false
    const finir = () => { if (fini) return; fini = true; allume() }
    const tourner = () => { if (fini) return; k = Math.max(0, Math.min(100, k + (tenu ? 2.1 : -3))); disque.style.setProperty('--k', k); if (k >= 100) return finir(); requestAnimationFrame(tourner) }
    disque.addEventListener('pointerdown', () => { tenu = true; S.reveiller() })
    for (const e of ['pointerup', 'pointerleave', 'pointercancel']) disque.addEventListener(e, () => { tenu = false })
    disque.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); S.reveiller(); finir() } })
    recit.replaceChildren(el('div.murmure', el('p', D.etat ? 'L\'open space t\'attendait dans le noir.' : 'Il fait encore nuit. Les bureaux sont vides.'), el('p', 'Tu arrives avant tout le monde.')), disque, el('small', 'Reste appuyé pour allumer'))
    recit.className = 'nuit'; recit.hidden = false; requestAnimationFrame(tourner); setTimeout(() => disque.focus({ preventScroll: true }), 3200)
  })
  S.jouer('interrupteur'); recit.hidden = true; recit.className = ''; M.eteindre(false)
  await attendre(1100); M.sauter('clawd'); S.jouer('pousse'); await attendre(500)

  // quelqu'un qui vient d'une version d'avant : ses zones et son équipe sont là
  if (D.etat) {
    await attendre(500); await I.entrer(); await attendre(1800); await I.souvenir('interrupteur')
    I.direClawd(`Te revoilà${D.etat.prenom ? ', ' + D.etat.prenom : ''} ! On a déménagé, et j'ai gardé toutes tes affaires.`, () => D.equipe.length ? I.ecranMaison() : I.ecranAllumer(), D.equipe.length ? 'Faire le tour' : 'Embaucher un collègue')
    return
  }

  // ---- Faire connaissance ----
  const r = { prenom: '', niveau: '', chantiers: [], chantierAutre: '', descriptions: {}, aides: [], aideAutre: '', style: '' }
  const nomDe = c => c === 'autre' ? r.chantierAutre || 'Autre' : A.CHANTIERS.find(x => x[0] === c)[1]
  const maison = () => M.definir({ pieces: A.CHANTIERS.map(([c]) => c).filter(c => r.chantiers.includes(c)).map(cle => ({ cle })), ambiances: {}, souvenirs: [], reste: 9, courrier: 0 })
  const etapes = () => ['prenom', 'chantiers', ...r.chantiers.map(c => 'd:' + c), 'aides', 'niveau', 'style', 'fin']
  let ici = 'prenom', relance = ''

  function carte(question, contenu, { aide = '', suite = 'Continuer', valider = () => '', passer = false, vue = ['maison'] } = {}) {
    const e = etapes(), n = e.indexOf(ici)
    const erreur = el('p.avis', { hidden: true, role: 'alert' })
    const continuer = async () => {
      const x = await valider()
      if (x) { erreur.textContent = x; erreur.hidden = false; return }
      ici = etapes()[etapes().indexOf(ici) + 1]; montrer()
    }
    recit.replaceChildren(el('form.carte', { onsubmit: ev => { ev.preventDefault(); continuer() } }, el('div.points', { 'aria-label': `Étape ${n + 1} sur ${e.length}` }, e.map((_, i) => el('i' + (i <= n ? '.fait' : '')))),
      el('h2', question), aide && el('p.aide', aide), contenu, erreur,
      el('div.f-pied', el('button.bouton.fort', { type: 'submit' }, suite), n > 0 && bouton('Retour', () => { ici = e[n - 1]; montrer() }, { sorte: 'nu' }), passer && el('span.pousse', bouton('Passer', () => { ici = etapes()[n + 1]; montrer() }, { sorte: 'nu' })))))
    recit.hidden = false; M.vue(vue[0], vue[1], { bas: 0.15 }); S.jouer('papier')
    const t = recit.querySelector('input,textarea'); if (t) setTimeout(() => t.focus({ preventScroll: true }), 60)
  }
  function montrer() {
    if (ici === 'prenom') return carte('Bonjour ! Moi, c\'est Clawd. Je fais tourner cet open space. Et toi, comment tu t\'appelles ?', texte(r.prenom, v => { r.prenom = v }, { max: 40, exemple: 'Ton prénom', 'aria-label': 'Ton prénom' }), { passer: true, vue: ['guide'] })
    if (ici === 'chantiers') {
      const autre = texte(r.chantierAutre, v => { r.chantierAutre = v }, { max: A.MAX_AUTRE, exemple: 'Le nom de cette zone', 'aria-label': 'Nom de l\'autre zone' }); autre.hidden = !r.chantiers.includes('autre')
      return carte('Qu\'est-ce qui occupe tes journées ?', el('div', { style: { display: 'grid', gap: '10px' } }, choix(A.CHANTIERS, r.chantiers, v => { if (v.length > r.chantiers.length) S.jouer('pousse'); r.chantiers = A.CHANTIERS.map(x => x[0]).filter(c => v.includes(c)); autre.hidden = !v.includes('autre'); maison() }, { multiple: true, nom: 'Chantiers' }), autre),
        { aide: 'Chaque réponse installe une zone.', valider: () => !r.chantiers.length ? 'Il faut au moins une zone pour travailler ici.' : r.chantiers.includes('autre') && !r.chantierAutre.trim() ? 'Comment s\'appelle cette autre zone ?' : '' })
    }
    if (ici.startsWith('d:')) {
      const c = ici.slice(2)
      return carte(`« ${nomDe(c)} » : raconte-moi en une phrase.`, texte(r.descriptions[c], v => { r.descriptions[c] = v }, { lignes: 2, max: 200, 'aria-label': nomDe(c), exemple: { etudes: 'Je prépare un BTS en informatique', travail: 'Je dépanne les ordinateurs d\'une entreprise', perso: 'Je crée un petit jeu avec des amis', emploi: 'Je cherche un stage pour avril' }[c] || 'Ce que tu y fais' }),
        { aide: 'Les collègues de cette zone le liront avant de travailler.', passer: true, vue: ['piece', c], valider: () => { if (A.estFloue(r.descriptions[c]) && relance !== c) { relance = c; return 'C\'est un peu court. Un détail de plus ? Sinon, continue : ça ira aussi.' } return '' } })
    }
    if (ici === 'aides') return carte('Pour quoi voudrais-tu un coup de main ?', choix(A.AIDES.filter(x => x[0] !== 'autre'), r.aides, v => { r.aides = v }, { multiple: true, nom: 'Aides' }), { passer: true })
    if (ici === 'niveau') return carte('As-tu déjà utilisé une IA ?', choix(A.NIVEAUX, r.niveau, v => { r.niveau = v }, { nom: 'Niveau' }), { valider: () => r.niveau ? '' : 'Choisis ce qui te ressemble le plus.', vue: ['guide'] })
    if (ici === 'style') return carte('Et quand on t\'explique quelque chose, tu préfères…', choix(A.STYLES, r.style, v => { r.style = v }, { nom: 'Style' }), { valider: () => r.style ? '' : 'Choisis ce qui te ressemble le plus.', vue: ['guide'] })
    fin()
  }
  async function fin() {
    const p = await api.apercu(r)
    carte(`Ton open space est prêt${r.prenom ? ', ' + r.prenom : ''}.`, el('div', { style: { display: 'grid', gap: '10px' } }, el('p', `Je vais créer un vrai dossier sur ton ordinateur, avec ${p.pieces.length > 1 ? 'un dossier par zone' : 'une zone'} : ${p.pieces.map(x => x.nom).join(', ')}.`), el('details', el('summary', 'Voir ce qui sera écrit'), el('p.aide', p.racine), el('pre', { style: { 'max-height': '150px', overflow: 'auto' } }, p.fichiers.map(f => f.chemin + '\n\n' + f.contenu.replace(/<!--.*?-->\n?/g, '')).join('\n\n')))),
      { suite: 'M\'installer', valider: async () => {
        const x = await api.creer(r)
        if (!x.ok) return 'Je n\'ai pas pu créer le dossier : ' + x.erreur
        recit.hidden = true; await I.entrer(); await attendre(900); await I.souvenir('interrupteur')
        const c = await window.claude.etat()
        if (c.installe && c.connecte && c.adapte !== false) I.direClawd('Voilà, c\'est ouvert. Il manque juste une équipe. On embauche ton premier collègue ?', () => I.ecranAllumer(), 'Embaucher')
        else I.direClawd('Voilà, c\'est ouvert. Avant d\'embaucher, il reste une étape à faire ensemble.', () => I.ecranClaude(), 'Voir l\'étape')
        await new Promise(() => {}) // l'histoire continue dans l'open space
      } })
  }
  montrer()
})()
