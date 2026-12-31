// OpenSpace 3 — l'arrivée. La première fois : des bureaux dans le noir, un
// interrupteur, puis Clawd explique où l'on va. On écrit librement ce qui nous
// occupe, et l'open space pousse au fur et à mesure. Aucun token n'est utilisé.
;(async function () {
  'use strict'
  const { $, el, icone, bouton, rond, texte, typo } = window.Papier
  const A = window.Accueil, J = window.Jeu, M = window.Monde, S = window.Sons, I = window.Interface, api = window.openspace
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

  // quelqu'un qui vient d'une version d'avant : ses bureaux et son équipe sont là
  if (D.etat) {
    await attendre(500); await I.entrer(); await attendre(1800); await I.souvenir('interrupteur')
    I.direClawd(`Te revoilà${D.etat.prenom ? ', ' + D.etat.prenom : ''} ! On a déménagé, et j'ai gardé toutes tes affaires.`, () => D.equipe.length ? I.ecranMaison() : I.ecranAllumer(), D.equipe.length ? 'Faire le tour' : 'Embaucher un collègue')
    return
  }

  // ---- Faire connaissance ----
  // Quatre cartes, à droite, là où s'ouvriront ensuite toutes les feuilles. Rien n'est
  // écrit sur l'ordinateur avant le tout dernier clic.
  const r = { prenom: '', bureaux: [] } // un bureau : { nom, description, cle, murs }
  const claude = I.voirClaude()         // déjà en coulisses : le chemin gagne une étape s'il manque
  const reponses = () => ({ prenom: r.prenom, bureaux: r.bureaux.map(({ nom, description }) => ({ nom, description })) })

  /** Une carte. `suivre` rend une phrase si quelque chose manque, sinon passe à la suite. */
  function carte({ titre, sous, corps, suite = 'Continuer', suivre, retour = null, passer = null, note = '', vue = ['maison'] }) {
    const alerte = el('p.avis.rouge', { hidden: true, role: 'alert' }), fort = el('button.bouton.fort', { type: 'submit' }, suite)
    const dire = x => { alerte.textContent = typo(x || ''); alerte.hidden = !x; if (x) alerte.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }
    const avancer = async () => { if (fort.disabled) return; fort.disabled = true; const x = await suivre(); fort.disabled = false; dire(x) }
    recit.replaceChildren(el('form', { onsubmit: e => { e.preventDefault(); avancer() } },
      el('header.f-tete', el('div.f-titres', el('h2', { tabIndex: -1 }, titre), sous && el('p', sous))),
      el('div.f-corps', corps, alerte),
      el('footer.f-pied', fort, retour && bouton('Retour', retour, { sorte: 'nu' }), passer && el('span.pousse', bouton('Passer', passer, { sorte: 'nu' })), note && el('small', note))))
    recit.className = 'cote'; recit.hidden = false; I.regarder(...vue); S.jouer('papier')
    setTimeout(() => { const a = recit.querySelector('[data-viser]') || recit.querySelector('h2'); if (a) a.focus({ preventScroll: true }) }, 60)
    return dire
  }

  // 1. Qui es-tu ?
  function bonjour() {
    carte({ titre: 'Bonjour ! Moi, c\'est Clawd.', sous: 'Je fais tourner cet open space. Et toi, comment tu t\'appelles ?', vue: ['guide'], suivre: chemin, passer: () => { r.prenom = ''; chemin() },
      corps: texte(r.prenom, v => { r.prenom = v }, { max: 40, exemple: 'Ton prénom', 'aria-label': 'Ton prénom', 'data-viser': true }) })
  }

  // 2. Où l'on va
  function chemin() {
    const nom = r.prenom.trim(), liste = el('ol.chemin')
    const pas = [['bureaux', 'Tes bureaux', 'Un par sujet ou par projet. C\'est toi qui leur donnes un nom.'], ['collegue', 'Ton premier collègue', 'Une IA avec une seule mission. C\'est toi qui la choisis.'], ['note', 'Ta première note', 'Tu lui demandes quelque chose, il te répond. Ensuite, l\'open space est à toi.']]
    const peindre = () => liste.replaceChildren(...pas.map(([, t, d], i) => el('li', el('i', String(i + 1)), el('div', el('b', t), el('p', d)))))
    peindre()
    claude.then(ok => { if (!ok) { pas.splice(1, 0, ['claude', 'Relier Claude', 'C\'est lui qui fait vivre les collègues. Il faut un compte Claude payant : on regarde ça ensemble.']); peindre() } })
    carte({ titre: nom ? `Bienvenue, ${nom}.` : 'Bienvenue.', sous: 'Ici, tu confies de petites tâches à des collègues. Ce sont des IA : chacune fait une seule chose, et la fait bien. Voilà où on va :', corps: liste, suite: 'Commencer', suivre: bureaux, retour: bonjour, note: 'Rien ne s\'écrit sur ton ordinateur avant que tu dises oui.', vue: ['guide'] })
  }

  // 3. Tes bureaux : on écrit ce qu'on veut, les exemples sont là pour aider
  // un chantier après l'autre : même en cliquant très vite, aucun bureau ne se perd
  let chantier = Promise.resolve()
  const construire = () => (chantier = chantier.then(async () => {
    const la = [...r.bureaux], p = await api.apercu(reponses())
    la.forEach((b, i) => { b.cle = p.cles[i] || '' })
    M.definir({ pieces: p.pieces, ambiances: Object.fromEntries(la.filter(b => b.cle && b.murs).map(b => [b.cle, b.murs])), souvenirs: [], reste: 9, courrier: 0 }); I.noms(p.pieces)
    return p
  }))
  function bureaux() {
    I.fil(true)
    const liste = el('ul.bureaux'), exemples = el('div'), conseil = el('p.aide'), rangees = new Map()
    let dire = () => {}, minuterie = 0
    const saisie = texte('', () => dire(''), { max: A.MAX_AUTRE, exemple: 'Mon site web, mes cours, la guitare…', 'aria-label': 'Le nom d\'un bureau', 'data-viser': true, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); ajouter(saisie.value) } } })
    const poser = b => {
      const couleurs = Object.keys(J.AMBIANCES), laquelle = () => b.murs || J.ambianceDe(b.cle, b.nom)
      const mur = el('button.murs', { type: 'button', title: 'Changer les murs', 'aria-label': `Changer les murs de ${b.nom}`, onclick: async () => { b.murs = couleurs[(couleurs.indexOf(laquelle()) + 1) % couleurs.length]; S.jouer('clic'); habiller(); await construire(); if (b.cle) I.regarder('piece', b.cle) } }), encore = el('small', { hidden: true }, 'Un détail de plus ? Ce que tu y fais, et pour quand.')
      const habiller = () => { const a = J.AMBIANCES[laquelle()]; mur.style.background = `linear-gradient(${a.mur} 62%, ${a.bois} 62%)`; phrase.placeholder = 'Ex. : ' + J.phraseDe(b.cle, b.nom) }
      const nom = texte(b.nom, v => { b.nom = v; dire(''); plusTard() }, { max: A.MAX_AUTRE, exemple: 'Son nom', 'aria-label': 'Le nom de ce bureau' })
      const phrase = texte(b.description, v => { b.description = v; if (!A.estFloue(v)) encore.hidden = true }, { max: 200, 'aria-label': `${b.nom} : une phrase, si tu veux`, onblur: () => { encore.hidden = !b.description.trim() || !A.estFloue(b.description) } })
      const e = el('li', mur, el('div', nom, phrase, encore), rond('fermer', `Retirer ${b.nom}`, () => { r.bureaux.splice(r.bureaux.indexOf(b), 1); rangees.delete(b); e.remove(); S.jouer('eteindre'); dire(''); ranger(); construire(); I.regarder('maison'); saisie.focus() }))
      // on regarde de près le bureau dont on parle
      e.addEventListener('focusin', () => { if (b.cle) I.regarder('piece', b.cle) })
      for (const c of [nom, phrase]) c.addEventListener('keydown', x => { if (x.key === 'Enter') { x.preventDefault(); (c === nom ? phrase : saisie).focus() } })
      rangees.set(b, { habiller, nom }); liste.append(e); habiller()
      return e
    }
    const plusTard = () => { clearTimeout(minuterie); minuterie = setTimeout(async () => { await construire(); ranger() }, 420) }
    const ranger = () => {
      const plein = r.bureaux.length >= 12
      for (const x of rangees.values()) x.habiller()
      saisie.disabled = plein; saisie.placeholder = plein ? 'L\'open space est plein : 12 bureaux' : 'Mon site web, mes cours, la guitare…'
      exemples.replaceChildren(plein ? '' : I.exemplesBureaux(r.bureaux.map(b => b.nom), ajouter))
      conseil.textContent = r.bureaux.length ? 'Sous chaque nom, une phrase si tu veux : tes collègues la liront avant de travailler.' : ''
    }
    async function ajouter(texteTape) {
      let nom = texteTape.trim(); if (!nom || r.bureaux.length >= 12) return ''
      if (/^[a-zà-ÿ]+(\s|$)/.test(nom)) nom = nom[0].toLocaleUpperCase('fr') + nom.slice(1) // « guitare », mais pas « iPad »
      const b = { nom, description: '', cle: '' }; r.bureaux.push(b); saisie.value = ''
      await construire()
      if (!b.cle) { // pas un nom de dossier possible, ou déjà pris
        r.bureaux.splice(r.bureaux.indexOf(b), 1); saisie.value = nom
        const x = r.bureaux.some(o => o.nom.trim().toLowerCase() === nom.toLowerCase()) ? `« ${nom} » a déjà son bureau.` : 'Ce nom ne peut pas devenir un dossier. Essaie avec des lettres et des chiffres.'
        dire(x); return x
      }
      dire(''); S.jouer('pousse'); M.sauter('clawd')
      const e = poser(b); ranger(); I.regarder('maison'); saisie.focus({ preventScroll: true }); if (r.bureaux.length > 3) e.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      return ''
    }
    r.bureaux.forEach(poser); ranger(); if (r.bureaux.length) construire()
    dire = carte({ titre: 'Sur quoi tu travailles en ce moment ?', sous: 'Un sujet, un projet, ce que tu veux : chacun aura son bureau.', retour: chemin,
      corps: [el('div.ajout', saisie, bouton('Ajouter', () => { if (saisie.value.trim()) ajouter(saisie.value); else saisie.focus() }, { ic: 'plus' })), liste, conseil, exemples],
      note: 'Un ou deux suffisent pour commencer.',
      suivre: async () => {
        clearTimeout(minuterie)
        const x = await ajouter(saisie.value); if (x) return x // un nom tapé mais pas encore ajouté
        if (!r.bureaux.length) { saisie.focus(); return 'Il me faut au moins un bureau. Écris un mot, ou prends un exemple.' }
        await construire()
        const faux = r.bureaux.find(b => !b.cle)
        if (faux) { rangees.get(faux).nom.focus(); return faux.nom.trim() ? `« ${faux.nom.trim()} » est en double, ou ne peut pas devenir un dossier.` : 'Un bureau n\'a plus de nom.' }
        await resume(); return ''
      } })
  }

  // 4. Le dernier clic
  async function resume() {
    const p = await construire(), n = p.pieces.length
    carte({ titre: r.prenom.trim() ? `Voilà ton open space, ${r.prenom.trim()}.` : 'Voilà ton open space.', sous: `Si tu dis oui, je crée ${n > 1 ? 'ces dossiers' : 'ce dossier'} sur ton ordinateur. Tes collègues y rangeront leur travail.`, retour: bureaux, suite: n > 1 ? `Créer mes ${n} bureaux` : 'Créer mon bureau',
      corps: [el('div.dossiers', el('p.aide', p.racine), el('ul', p.pieces.map(x => el('li', icone('dossier', 20), el('span', x.dossier))))),
        el('details', el('summary', 'Voir ce qui sera écrit'), el('pre', p.fichiers.map(f => f.chemin + '\n\n' + f.contenu.replace(/<!--.*?-->\n?/g, '')).join('\n\n')))],
      note: 'Tu pourras en ajouter ou en retirer quand tu veux.',
      suivre: async () => {
        const x = await api.creer(reponses())
        if (!x.ok) return 'Je n\'ai pas pu créer le dossier : ' + x.erreur
        for (const b of r.bureaux) if (b.cle && b.murs) await api.decorer(b.cle, b.murs)
        installer(); return ''
      } })
  }
  async function installer() {
    recit.hidden = true; recit.className = ''
    await I.entrer(); await attendre(900); await I.souvenir('interrupteur', true); await claude
    I.annoncer(`C'est ouvert${r.prenom.trim() ? ', ' + r.prenom.trim() : ''} !`)
  }
  bonjour()
})()
