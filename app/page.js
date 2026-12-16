// OpenSpace — l'interface : l'éclosion, l'accueil, l'aperçu, la maison, l'embauche.
// La scène 3D (scene3d.js) montre ; cette page parle et pose les questions.
// N'a accès qu'à window.openspace et window.claude (voir preload.js).
// Règle de sécurité : le texte de l'utilisateur passe TOUJOURS par
// textContent. Aucun innerHTML dans ce fichier.
'use strict'

const { QUESTIONS, CHANTIERS, estFloue, MAX_AUTRE } = window.Accueil
const S = window.Scene3D
const EMB = window.Embauche

const $ = id => document.getElementById(id)
const replique = $('replique')
const panneau = $('panneau')
const indice = $('indice')
const zone = $('zone')
const actions = $('actions')

const reponsesVides = () => ({
  prenom: '', niveau: '', chantiers: [], chantierAutre: '',
  descriptions: {}, aides: [], aideAutre: '', style: '',
})

const etat = { reponses: reponsesVides(), index: 0, relance: false, maison: null, equipe: [], passerelles: [], iaNouvelles: [] }

// ---------------------------------------------------------------------------
//  Petits outils d'affichage
// ---------------------------------------------------------------------------

// Le portrait de Clawd recopie, image par image, le visage de la scène 3D :
// il cligne des yeux et change d'expression en même temps que lui.
const portrait = $('portrait-visage').getContext('2d')
S.surImage(() => {
  const v = !panneau.hidden && S.visage()
  if (!v) return
  portrait.clearRect(0, 0, 256, 200)
  portrait.drawImage(v, 0, 0)
})

// Ce que dit Clawd s'écrit lettre après lettre, comme dans un jeu (moins d'une
// seconde ; un clic dans la boîte l'affiche d'un coup). Le reste du texte est
// déjà là, invisible : la boîte ne change pas de taille pendant l'écriture.
// Un lecteur d'écran reçoit la phrase entière, une seule fois.
const lent = window.matchMedia('(prefers-reduced-motion: reduce)')
let frappe = 0
let finirFrappe = () => {}
function dire(texte) {
  texte = texte || ''
  clearInterval(frappe)
  const [lecteur, ecrit, reste] = replique.children
  replique.dataset.texte = texte
  replique.hidden = !texte
  lecteur.textContent = texte
  if (!texte) return
  if (panneau.hidden) montrerPanneau()
  const p = $('portrait')
  p.classList.remove('parle'); void p.offsetWidth; p.classList.add('parle')
  let n = 0
  const ecrire = () => {
    ecrit.textContent = texte.slice(0, n)
    reste.textContent = texte.slice(n)
    if (n >= texte.length) clearInterval(frappe)
  }
  finirFrappe = () => { n = texte.length; ecrire() }
  if (lent.matches) return finirFrappe()
  const pas = Math.max(1, Math.ceil(texte.length / 40))
  ecrire()
  frappe = setInterval(() => { n = Math.min(texte.length, n + pas); ecrire() }, 18)
}
panneau.addEventListener('click', () => finirFrappe())

function preciser(texte) {
  indice.hidden = !texte
  indice.textContent = texte || ''
}

let ecranNo = 0 // change à chaque écran : une réponse tardive ne dessine pas sur le suivant
function vider() {
  ecranNo++
  majBarre()
  zone.replaceChildren()
  actions.replaceChildren()
  preciser('')
  $('progression').hidden = true
}

// La caméra garde le sujet au-dessus du panneau, quelle que soit sa hauteur.
function ajusterCadrage() {
  const part = panneau.hidden ? 0 : (panneau.offsetHeight + 24) / window.innerHeight
  S.reserverBas(part)
}
new ResizeObserver(ajusterCadrage).observe(panneau)

function montrerPanneau(oui = true) {
  panneau.hidden = !oui
  ajusterCadrage()
}

// ---------------------------------------------------------------------------
//  La barre du haut : le menu permanent, une fois l'open space construit.
//  Rien ne s'y ouvre pendant qu'un collègue travaille.
// ---------------------------------------------------------------------------

const barre = $('barre')
const menuPlus = $('menu-plus')
const boutonPlus = $('aller-plus')

function majBarre() {
  barre.hidden = !etat.maison
  if (barre.hidden) fermerMenu()
}

// La caméra libre : « Recentrer » apparaît dès qu'on a bougé la vue ; l'astuce
// disparaît pour de bon la première fois qu'on s'en sert.
const CLE_ASTUCE = 'openspace.camera-decouverte'
const astuce = $('astuce-camera')
try { astuce.hidden = localStorage.getItem(CLE_ASTUCE) === '1' } catch { astuce.hidden = false }
S.surCameraLibre(oui => {
  $('recentrer').hidden = !oui
  if (oui && !astuce.hidden) {
    astuce.hidden = true
    try { localStorage.setItem(CLE_ASTUCE, '1') } catch { /* rien */ }
  }
})
$('recentrer').addEventListener('click', () => S.recentrer())

function fermerMenu() {
  menuPlus.hidden = true
  boutonPlus.setAttribute('aria-expanded', 'false')
}

const allerA = ouvrir => () => {
  fermerMenu()
  if (!etat.maison || tache.enCours) return
  emb.poste = null // une embauche en cours est abandonnée, comme avec « Annuler »
  ouvrir()
}
$('aller-maison').addEventListener('click', allerA(() => maison(etat.maison)))
$('aller-equipe').addEventListener('click', allerA(() => etat.equipe.length ? choisirCollegue() : embaucher()))
$('aller-ia').addEventListener('click', allerA(() => mesIA()))
$('aller-dossier').addEventListener('click', () => { fermerMenu(); window.openspace.ouvrirDossier() })
$('refaire-accueil').addEventListener('click', allerA(() => refaireAccueil(etat.maison)))
boutonPlus.addEventListener('click', () => {
  const ouvrir = menuPlus.hidden
  menuPlus.style.left = boutonPlus.offsetLeft + 'px'
  menuPlus.hidden = !ouvrir
  boutonPlus.setAttribute('aria-expanded', String(ouvrir))
})
document.addEventListener('click', e => {
  if (!menuPlus.hidden && !e.target.closest('#menu-plus, #aller-plus')) fermerMenu()
})
document.addEventListener('keydown', e => { if (e.key === 'Escape') fermerMenu() })

function bouton(texte, auClic, style = '') {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'bouton ' + style
  b.textContent = texte
  b.addEventListener('click', auClic)
  actions.append(b)
  return b
}

function nomChantier(cle) {
  if (cle === 'autre') return etat.reponses.chantierAutre.trim() || 'Autre'
  const trouve = CHANTIERS.find(([c]) => c === cle)
  return trouve ? trouve[1] : cle
}

/** Les pièces telles qu'elles seront créées (même règle que arborescence.js). */
function piecesDesReponses() {
  const vus = new Set()
  const liste = []
  for (const cle of etat.reponses.chantiers) {
    const nom = nomChantier(cle)
    if (vus.has(nom.toLowerCase())) continue
    vus.add(nom.toLowerCase())
    liste.push({ cle, nom })
  }
  return liste
}

// ---------------------------------------------------------------------------
//  Les étapes : la question 4 se répète pour chaque pièce cochée
// ---------------------------------------------------------------------------

function etapes() {
  const liste = []
  for (const q of QUESTIONS) {
    if (q.type === 'parChantier') {
      for (const p of piecesDesReponses()) liste.push({ q, chantier: p.cle })
    } else {
      liste.push({ q })
    }
  }
  return liste
}

// Le compteur compte les QUESTIONS, pas les étapes.
function progression(liste, index) {
  const { q, chantier } = liste[index]
  const distinctes = [...new Set(liste.map(e => e.q))]
  const n = distinctes.indexOf(q) + 1
  let texte = `Question ${n} sur ${distinctes.length}`
  if (chantier) {
    const memes = liste.filter(e => e.q === q)
    const k = memes.findIndex(e => e.chantier === chantier) + 1
    texte += ` · ${nomChantier(chantier)} (${k}/${memes.length})`
  }
  $('progression').hidden = false
  $('progression-texte').textContent = texte
  $('progression-remplie').style.width = `${Math.round((n - 1) / distinctes.length * 100)}%`
}

// ---------------------------------------------------------------------------
//  L'œuf
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
//  « Relier Claude Code » : sans lui, OpenSpace n'a pas lieu d'être.
//  ① installé ② connecté ③ compte adapté — vérifiés sans dépenser un token.
//  Installer et se connecter : une fenêtre visible, après un clic, avec les
//  commandes officielles d'Anthropic. Revérification automatique.
// ---------------------------------------------------------------------------

const toutBon = c => Boolean(c && c.installe && c.connecte && c.adapte !== false)

const NOM_OFFRE = { pro: 'Pro', max: 'Max', ultra: 'Ultra', team: 'Team', enterprise: 'Enterprise' }

function lignesClaude(c) {
  const attente = 'En attente de l\'étape précédente'
  const compte = !c.connecte ? { etat: 'attente', titre: 'Compte adapté', detail: attente }
    : c.adapte === false ? { etat: 'non', titre: 'Compte adapté', detail: 'L\'offre gratuite de Claude n\'inclut pas Claude Code : il faut un abonnement (Pro ou plus).' }
    : c.cleApi ? { etat: 'attention', titre: 'Compte adapté', detail: 'Attention : une clé API est présente sur cet ordinateur. Claude Code l\'utilise en priorité, et elle est facturée à chaque usage, même si tu as un abonnement.' }
    : { etat: 'oui', titre: 'Compte adapté', detail: NOM_OFFRE[c.abonnement] ? `Abonnement ${NOM_OFFRE[c.abonnement]}` : 'Compte reconnu' }
  return [
    c.installe ? { etat: 'oui', titre: 'Installé', detail: `Claude Code ${c.version}` }
      : { etat: 'non', titre: 'Installé', detail: 'Pas encore installé sur cet ordinateur.' },
    !c.installe ? { etat: 'attente', titre: 'Connecté', detail: attente }
      : c.connecte ? { etat: 'oui', titre: 'Connecté', detail: 'Avec ton compte Claude' }
      : { etat: 'non', titre: 'Connecté', detail: 'Pas encore connecté à ton compte Claude.' },
    compte,
  ]
}

const SIGNE = { oui: '✓', non: '✗', attention: '!', attente: '…' }

function dessinerVerifs(c) {
  zone.replaceChildren(...lignesClaude(c).map(l => {
    const ligne = document.createElement('div')
    ligne.className = 'verif ' + l.etat
    const signe = document.createElement('span'); signe.className = 'signe'; signe.textContent = SIGNE[l.etat]
    const titre = document.createElement('strong'); titre.textContent = l.titre
    const detail = document.createElement('span'); detail.className = 'detail'; detail.textContent = l.detail
    ligne.append(signe, titre, detail)
    return ligne
  }))
}

const relierEnCours = { actif: false, minuterie: null, suite: null }

function arreterRelier() {
  relierEnCours.actif = false
  clearInterval(relierEnCours.minuterie)
}

/** Affiche l'écran, puis appelle suite() quand tout est vert (ou « Plus tard »). */
function relier(suite) {
  relierEnCours.suite = suite
  relierEnCours.actif = true
  clearInterval(relierEnCours.minuterie)
  relierEnCours.minuterie = setInterval(revérifier, 3000)
  S.clawdVers('bureau')
  S.vue('clawd')
  afficherRelier(etat.claude || {})
  revérifier()
}

let verifEnVol = false
async function revérifier() {
  if (!relierEnCours.actif || verifEnVol) return
  verifEnVol = true
  try { etat.claude = await window.claude.etat() } finally { verifEnVol = false }
  if (relierEnCours.actif) afficherRelier(etat.claude)
}
window.addEventListener('focus', revérifier)

function afficherRelier(c) {
  vider()
  $('bandeau').hidden = true
  dessinerVerifs(c)
  if (toutBon(c)) {
    arreterRelier()
    S.humeur('joie')
    S.feter()
    dire('C\'est relié ! Je peux enfin travailler avec Claude.')
    if (c.cleApi) preciser('Pense à la clé API : tant qu\'elle est là, chaque usage de Claude Code t\'est facturé à part.')
    bouton('Continuer', () => relierEnCours.suite(), 'principal')
    montrerPanneau()
    return
  }
  S.humeur('note')
  if (!c.installe) {
    dire('Pour travailler, j\'ai besoin de mon outil : Claude Code. On l\'installe ensemble ?')
    preciser(`Je vais ouvrir une fenêtre qui lance l'installeur officiel d'Anthropic (1 à 2 minutes). Tu verras tout ce qu'il fait. Commande : ${c.commande || ''}`)
    bouton('Besoin d\'aide', () => window.claude.aide(), 'discret')
    bouton('Installer Claude Code', async () => {
      await window.claude.installer()
      dire('La fenêtre d\'installation est ouverte. Reviens ici quand elle affiche « Termine » : je vérifie tout seul.')
    }, 'principal')
  } else if (!c.connecte) {
    dire('Claude Code est là ! Il reste à te connecter à ton compte Claude.')
    preciser('Une fenêtre va s\'ouvrir, puis ton navigateur : connecte-toi avec ton compte Claude. Je ne vois jamais ton mot de passe.')
    bouton('Me connecter', async () => {
      await window.claude.connecter()
      dire('Connecte-toi dans ton navigateur, puis reviens ici : je vérifie tout seul.')
    }, 'principal')
  } else {
    S.humeur('sourcil')
    dire('Tu es connecté, mais ton offre ne comprend pas Claude Code.')
    preciser('Claude Code demande un abonnement Claude (Pro, Max…) ou un compte Console. Une fois changé, reviens ici : je revérifie tout seul.')
    bouton('Voir les offres', () => window.claude.offres(), 'principal')
  }
  bouton('Revérifier', revérifier, 'discret')
  bouton('Plus tard', () => {
    arreterRelier()
    montrerBandeau()
    relierEnCours.suite()
  }, 'discret')
  montrerPanneau()
}

/** Le rappel discret, en haut, tant que Claude Code n'est pas relié. */
function montrerBandeau() {
  const b = $('bandeau')
  b.hidden = false
  b.textContent = 'Claude Code n\'est pas encore relié : sans lui, Clawd ne peut pas travailler. Clique ici pour le relier.'
  b.onclick = () => relier(() => etat.maison ? maison(etat.maison) : poser())
}

async function eclosion() {
  vider()
  dire('')
  montrerPanneau(false)
  S.vue('oeuf')
  S.poserOeuf()
  await S.eclore()
  dire('Coucou ! Je viens d\'éclore. On fait connaissance ?')
  bouton('Bonjour Clawd !', async () => {
    etat.index = 0
    if (!etat.claude) etat.claude = await window.claude.etat()
    if (toutBon(etat.claude)) poser()
    else relier(() => { etat.index = 0; poser() })
  }, 'principal')
  montrerPanneau()
}

// ---------------------------------------------------------------------------
//  Une question
// ---------------------------------------------------------------------------

function poser(humeur = 'note', reproche = '') {
  const liste = etapes()
  if (etat.index >= liste.length) return apercu()

  const { q, chantier } = liste[etat.index]
  vider()
  S.humeur(humeur)
  progression(liste, etat.index)

  // Où regarder : Clawd va dans la pièce dont on parle, sinon reste au bureau.
  if (chantier) { S.clawdVers(chantier); S.vue('piece', chantier) }
  else if (q.cle === 'chantiers') { S.clawdVers('bureau'); S.vue('ensemble') }
  else { S.clawdVers('bureau'); S.vue('clawd') }

  let texte = q.clawd.replace('{nom}', chantier ? nomChantier(chantier) : '')
  if (q.cle === 'niveau' && etat.reponses.prenom) {
    texte = `Enchanté, ${etat.reponses.prenom} ! ${texte}`
  }
  dire(reproche || texte)
  preciser(reproche ? '' : q.aide)

  if (q.type === 'texte' || q.type === 'parChantier') {
    champTexte(q, chantier ? (etat.reponses.descriptions[chantier] || '') : etat.reponses[q.cle], () => suivant(q, chantier))
  } else if (q.type === 'choix') choixUnique(q, etat.reponses)
  else if (q.type === 'cases') casesACocher(q, etat.reponses, () => { if (q.cle === 'chantiers') S.definirPieces(piecesDesReponses()) })

  bouton('Plus tard', () => passer(q, chantier), 'discret')
  bouton('Suivant', () => suivant(q, chantier), 'principal')
  montrerPanneau()
}

function champTexte(q, valeur, valider) {
  const champ = document.createElement('input')
  champ.type = 'text'
  champ.id = 'champ'
  champ.maxLength = q.max
  champ.autocomplete = 'off'
  champ.value = valeur || ''
  champ.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); valider() }
  })
  zone.append(champ)
  setTimeout(() => champ.focus(), 0)
}

function grilleOptions() {
  const g = document.createElement('div')
  g.className = 'options'
  zone.append(g)
  return g
}

// Une liste ne fait que RETENIR le choix ; c'est « Suivant » qui avance.
function choixUnique(q, cible, auChoix) {
  const grille = grilleOptions()
  for (const [cle, libelle] of q.options) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'option'
    b.setAttribute('aria-pressed', String(cible[q.cle] === cle))
    b.textContent = libelle
    b.addEventListener('click', () => {
      cible[q.cle] = cle
      if (auChoix) auChoix(cle)
      for (const autre of grille.children) autre.setAttribute('aria-pressed', String(autre === b))
    })
    grille.append(b)
  }
}

function casesACocher(q, cible, auChangement) {
  const cleAutre = q.cleAutre || (q.cle === 'chantiers' ? 'chantierAutre' : 'aideAutre')
  const choisies = new Set(cible[q.cle])
  const grille = grilleOptions()
  // Cocher un chantier fait sortir sa pièce de terre, tout de suite.
  const majScene = () => { if (auChangement) auChangement() }

  const champAutre = document.createElement('input')
  champAutre.type = 'text'
  champAutre.maxLength = q.cleAutre ? EMB.MAX_AUTRE : MAX_AUTRE
  champAutre.placeholder = q.cleAutre ? 'Quoi ?' : 'Lequel ?'
  champAutre.value = cible[cleAutre] || ''
  champAutre.hidden = !choisies.has('autre')
  champAutre.addEventListener('input', () => { cible[cleAutre] = champAutre.value; majScene() })

  for (const [cle, libelle] of q.options) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'option'
    const glyphe = document.createElement('span')
    glyphe.className = 'coche'
    const nom = document.createElement('span')
    nom.textContent = libelle
    b.append(glyphe, nom)

    const peindre = () => {
      const oui = choisies.has(cle)
      b.setAttribute('aria-pressed', String(oui))
      glyphe.textContent = oui ? '☑' : '☐'
    }
    peindre()
    b.addEventListener('click', () => {
      if (choisies.has(cle)) choisies.delete(cle)
      else choisies.add(cle)
      cible[q.cle] = q.options.map(([c]) => c).filter(c => choisies.has(c))
      peindre()
      if (cle === 'autre') {
        champAutre.hidden = !choisies.has('autre')
        if (!champAutre.hidden) champAutre.focus()
      }
      majScene()
    })
    grille.append(b)
  }
  zone.append(champAutre)
  majScene()
}

function suivant(q, chantier) {
  const r = etat.reponses

  if (q.type === 'texte') {
    r[q.cle] = ($('champ').value || '').trim()
    if (!r[q.cle]) return poser('sourcil', 'Écris ton prénom, ou choisis « Plus tard ».')
  }

  if (q.type === 'parChantier') {
    const texte = ($('champ').value || '').trim()
    r.descriptions[chantier] = texte
    // Une relance au maximum, puis on accepte : jamais de mur.
    if (estFloue(texte) && !etat.relance) {
      etat.relance = true
      return poser('sourcil',
        `Tu peux m'en dire un peu plus sur « ${nomChantier(chantier)} » ? ` +
        'Par exemple : « je prépare un examen ».')
    }
  }

  if (q.type === 'choix' && !r[q.cle]) {
    return poser('sourcil', 'Choisis une réponse, ou « Plus tard ».')
  }

  if (q.type === 'cases') {
    if (!r[q.cle].length) return poser('sourcil', 'Coche au moins une case, ou « Plus tard ».')
    const cleAutre = q.cle === 'chantiers' ? 'chantierAutre' : 'aideAutre'
    if (r[q.cle].includes('autre') && !r[cleAutre].trim()) {
      return poser('sourcil', 'Tu as coché « Autre » : dis-moi lequel.')
    }
  }

  etat.relance = false
  etat.index += 1
  poser()
}

function passer(q, chantier) {
  const r = etat.reponses
  if (q.type === 'parChantier') r.descriptions[chantier] = ''
  else if (q.type === 'cases') r[q.cle] = []
  else r[q.cle] = ''
  if (q.cle === 'chantiers') S.definirPieces([])
  etat.relance = false
  etat.index += 1
  poser()
}

// ---------------------------------------------------------------------------
//  L'aperçu : rien n'est écrit avant « C'est parti »
// ---------------------------------------------------------------------------

async function apercu() {
  vider()
  const plan = await window.openspace.apercu(etat.reponses)
  // Les noms définitifs viennent du processus principal, qui a revalidé.
  S.definirPieces(plan.pieces.map(p => ({ cle: p.cle, nom: p.nom })))
  S.clawdVers('bureau')
  S.vue('ensemble')
  S.humeur('content')

  const prenom = etat.reponses.prenom ? `, ${etat.reponses.prenom}` : ''
  dire(`Merci${prenom} ! Voilà ton open space.`)
  preciser(`Je vais tout ranger dans : ${plan.racine}`)

  const details = document.createElement('details')
  const resume = document.createElement('summary')
  resume.textContent = 'Voir ce que Clawd va écrire'
  details.append(resume)
  for (const f of plan.fichiers) {
    const bloc = document.createElement('div')
    bloc.className = 'fichier'
    const chemin = document.createElement('code')
    chemin.textContent = f.chemin
    const contenu = document.createElement('pre')
    contenu.textContent = f.contenu
    bloc.append(chemin, contenu)
    details.append(bloc)
  }
  details.addEventListener('toggle', ajusterCadrage)
  zone.append(details)

  bouton('Je modifie', () => { etat.index = 0; poser() }, 'discret')
  const go = bouton('C\'est parti !', async () => {
    go.disabled = true
    const r = await window.openspace.creer(etat.reponses)
    if (r.ok) fini(r)
    else {
      S.humeur('sourcil')
      dire('Oups, je n\'ai pas réussi à ranger tes fichiers.')
      preciser(r.erreur)
      go.disabled = false
    }
  }, 'principal')
  montrerPanneau()
}

function fini(resultat) {
  vider()
  S.humeur('joie')
  S.feter()
  const prenom = resultat.etat.prenom ? `, ${resultat.etat.prenom}` : ''
  dire(`C'est rangé${prenom} ! Ton open space est prêt.`)

  const liste = document.createElement('ul')
  liste.className = 'fait'
  for (const f of resultat.fait) {
    const li = document.createElement('li')
    li.textContent = `${f.chemin} — ${f.action}`
    liste.append(li)
  }
  zone.append(liste)

  bouton('Voir mon dossier', () => window.openspace.ouvrirDossier(), 'discret')
  bouton('Entrer dans l\'open space', () => maison(resultat.etat, []), 'principal')
  montrerPanneau()
}

// ---------------------------------------------------------------------------
//  La maison : l'open space tel qu'il est
// ---------------------------------------------------------------------------

function maison(sauve, equipe = etat.equipe) {
  vider()
  etat.maison = sauve
  etat.equipe = equipe
  majBarre()
  S.definirPieces((sauve.pieces || []).map(p => ({ cle: p.cle, nom: p.nom })))
  S.definirEquipe(equipe)
  S.clawdVers('bureau')
  S.vue('ensemble')
  S.humeur('content')
  const prenom = sauve.prenom ? ` ${sauve.prenom}` : ''
  dire(`Re-bonjour${prenom} !`)
  const zones = (sauve.pieces || []).length
  const nouvelle = etat.iaNouvelles.length
    ? 'J\'ai trouvé une autre IA sur ton PC : va voir « Mes IA » si tu veux qu\'un collègue travaille avec elle. '
    : ''
  preciser(nouvelle + (zones
    ? 'Pour embaucher un collègue, clique sur le nom d\'une zone, ou sur le bouton.'
    : 'Ajoute d\'abord un chantier : en haut à droite, « ⋯ » puis « Refaire l\'accueil ». Chaque collègue travaille dans une zone.'))
  const ici = ecranNo
  majCompteur().then(d => {
    const conseil = d && d.conseils.find(x => x.cle !== 'fiche') // les 👎 : le tour s'en charge
    if (conseil && equipe.length && ecranNo === ici) blocConseil(conseil)
  })
  // l'image qui enseigne : les signes, et « j'ai remarqué… »
  window.openspace.diagnostic().then(obs => {
    if (ecranNo !== ici) return
    poserSignes(obs)
    if (!obs.length) return
    dire(`Re-bonjour${prenom} ! J'ai remarqué ${obs.length > 1 ? obs.length + ' choses' : 'une chose'} dans ton équipe.`)
    const tour = bouton('Faire le tour', () => tourOpenSpace(obs), 'discret')
    actions.prepend(tour)
  }).catch(() => {})
  if (equipe.length) bouton(equipe.some(peutTravailler) ? 'Confier une tâche' : 'Mon équipe', () => choisirCollegue(), 'principal')
  if (zones) bouton('Embaucher un collègue', () => embaucher(), equipe.length ? 'discret' : 'principal')
  montrerPanneau()
}

/** Reprendre l'accueil, en gardant ce qu'on sait déjà de la personne. */
function refaireAccueil(sauve) {
  etat.maison = null
  etat.reponses = {
    ...reponsesVides(),
    prenom: sauve.prenom || '',
    niveau: sauve.niveau || '',
    style: sauve.style || '',
    aides: Array.isArray(sauve.aides) ? sauve.aides : [],
    aideAutre: sauve.aideAutre || '',
  }
  etat.index = 0
  S.definirPieces([])
  poser()
}

// ---------------------------------------------------------------------------
//  « Mes IA » : les autres IA qu'un collègue peut faire travailler.
//  Détectées sur le PC, mais rien ne s'active sans l'accord de l'utilisateur.
// ---------------------------------------------------------------------------

const ETAT_IA = {
  officiel: 'Trouvée sur ce PC',
  perso: 'Trouvée : ta passerelle perso (non officielle)',
  '': 'Pas installée sur ce PC',
}

async function mesIA() {
  vider()
  S.clawdVers('bureau')
  S.vue('clawd')
  S.humeur('note')
  dire('Voici les autres IA que je sais faire travailler. C\'est toi qui choisis.')
  preciser('Un collègue peut confier son travail à une IA activée ici. Elle travaille alors sur son propre quota, et ton collègue Claude vérifie le résultat.')
  etat.iaNouvelles = []

  const dessiner = liste => {
    zone.replaceChildren()
    for (const x of liste) {
      const ligne = document.createElement('div')
      ligne.className = 'ia-ligne'
      const nom = document.createElement('strong'); nom.textContent = x.nom
      const statut = document.createElement('span')
      statut.className = 'ia-statut'
      statut.textContent = x.actif ? 'Activée' : ETAT_IA[x.mode]
      const boutons = document.createElement('span')
      const b = (texte, style, auClic) => {
        const e = document.createElement('button')
        e.type = 'button'; e.className = 'bouton ' + style; e.textContent = texte
        e.addEventListener('click', auClic); boutons.append(e)
      }
      if (x.trouve) {
        b(x.actif ? 'Désactiver' : 'Activer', x.actif ? 'discret' : 'principal', async () => {
          dessiner(await window.openspace.activerIA(x.cle, !x.actif))
        })
      }
      b('Voir la doc', 'discret', () => window.openspace.ouvrirDoc(x.cle))
      ligne.append(nom, statut, boutons)
      zone.append(ligne)
    }
    etat.passerelles = liste.filter(x => x.actif).map(x => x.cle)
    ajusterCadrage()
  }
  dessiner(await window.openspace.ia())
  bouton('Retour à l\'open space', () => maison(etat.maison), 'principal')
  montrerPanneau()
}

// ---------------------------------------------------------------------------
//  L'embauche : 8 questions, une fiche de poste, un collègue à son bureau.
//  Zéro jeton : les réponses floues sont repérées sans IA.
// ---------------------------------------------------------------------------

const emb = { poste: null, index: 0, relance: false, zoneImposee: false }

const posteVide = zone => ({
  zone: zone || '', repetition: '', frequence: '', mission: '', interdits: [], interditAutre: '',
  critere: '', niveau: '', acces: ['lire'], nom: '', executant: etat.passerelles.length ? '' : 'claude',
})

function nomZone(cle) {
  const p = ((etat.maison && etat.maison.pieces) || []).find(x => x.cle === cle)
  return p ? p.nom : ''
}

// Un clic sur le nom d'une zone, depuis la maison, ouvre l'embauche ici.
S.surClicZone(cle => {
  if (!etat.maison || !nomZone(cle) || emb.poste || tache.enCours) return
  if (etat.equipe.some(c => c.zone === cle)) choisirCollegue(cle)
  else embaucher(cle)
})

function etapesEmbauche() {
  const pieces = (etat.maison && etat.maison.pieces) || []
  const choixZone = {
    cle: 'zone', type: 'choix', options: pieces.map(p => [p.cle, p.nom]),
    clawd: 'Dans quelle zone il va travailler ?',
    aide: 'Sa fiche sera rangée dans le dossier de cette zone.',
  }
  const p = emb.poste
  const questions = EMB.QUESTIONS.filter(q =>
    (!q.passerelle || etat.passerelles.length) && (!q.si || q.si(p)))
    .map(q => q.cle !== 'executant' ? q
      : { ...q, options: q.options.filter(([c]) => c === 'claude' || etat.passerelles.includes(c)) })
  return emb.zoneImposee ? questions : [choixZone, ...questions]
}

function embaucher(zone, prerempli = {}) {
  const pieces = (etat.maison && etat.maison.pieces) || []
  if (!zone && pieces.length === 1) zone = pieces[0].cle
  emb.poste = { ...posteVide(zone), ...prerempli }
  emb.zoneImposee = Boolean(zone)
  emb.index = 0
  emb.relance = false
  poserEmbauche()
}

function quitterEmbauche() {
  emb.poste = null
  maison(etat.maison)
}

function poserEmbauche(humeur = 'note', reproche = '') {
  const liste = etapesEmbauche()
  if (emb.index >= liste.length) return apercuEmbauche()
  const q = liste[emb.index]
  const p = emb.poste
  vider()
  S.humeur(humeur)

  $('progression').hidden = false
  $('progression-texte').textContent = `Embauche · question ${emb.index + 1} sur ${liste.length}`
  $('progression-remplie').style.width = `${Math.round(emb.index / liste.length * 100)}%`

  const viserZone = cle => {
    if (cle) { S.clawdVers(cle); S.vue('piece', cle) }
    else { S.clawdVers('bureau'); S.vue('ensemble') }
  }
  viserZone(p.zone)

  dire(reproche || q.clawd.replace('{zone}', nomZone(p.zone)))
  preciser(reproche ? '' : q.aide)

  if (q.type === 'texte') champTexte(q, p[q.cle], () => suivantEmbauche(q))
  else if (q.type === 'choix') choixUnique(q, p, q.cle === 'zone' ? viserZone : null)
  else if (q.type === 'cases') casesACocher(q, p)

  bouton('Annuler', quitterEmbauche, 'discret')
  bouton('Suivant', () => suivantEmbauche(q), 'principal')
  montrerPanneau()
}

function suivantEmbauche(q) {
  const p = emb.poste
  // Une seule relance par question, puis on accepte : Clawd conseille, il ne bloque pas.
  const relancer = texte => { emb.relance = true; poserEmbauche('sourcil', texte) }

  if (q.type === 'texte') {
    p[q.cle] = ($('champ').value || '').trim()
    if (!p[q.cle]) {
      return poserEmbauche('sourcil', q.cle === 'nom' ? 'Donne-lui un nom, même provisoire.' : 'Écris quelques mots, même imparfaits.')
    }
    if (!emb.relance && q.verbe && !EMB.commenceParVerbe(p[q.cle])) return relancer(q.objectionVerbe)
    if (!emb.relance && q.exigeante && EMB.estFloue(p[q.cle])) return relancer(q.objection)
  }
  if (q.type === 'choix') {
    if (!p[q.cle]) return poserEmbauche('sourcil', 'Choisis une réponse.')
    if (!emb.relance && q.cle === 'frequence' && p.frequence === 'rare') {
      return relancer('Honnêtement, pour une tâche rare, un agent se rentabilise peu. Tu peux continuer quand même : c\'est toi qui décides.')
    }
  }
  if (q.type === 'cases') {
    if (!q.facultatif && !p[q.cle].length) return poserEmbauche('sourcil', 'Coche au moins « Lire mes fichiers ».')
    if (q.cleAutre && p[q.cle].includes('autre') && !p[q.cleAutre].trim()) {
      return poserEmbauche('sourcil', 'Tu as coché « Autre » : dis-moi quoi.')
    }
  }
  emb.relance = false
  emb.index += 1
  poserEmbauche()
}

const libelle = (liste, cle) => (liste.find(([c]) => c === cle) || [, ''])[1]

/** La fiche de poste, en français clair (le fichier brut est dans « Voir le fichier »). */
function ficheLisible(p) {
  const interdits = p.interdits.filter(i => i !== 'autre').map(i => libelle(EMB.INTERDITS, i))
  if (p.interditAutre) interdits.push(p.interditAutre)
  const lignes = [
    ['Mission', p.mission],
    ['Pourquoi', `${p.repetition} (${libelle(EMB.FREQUENCES, p.frequence).toLowerCase()})`],
    ['Ne fait jamais', interdits.length ? interdits.join(' · ') : '(rien de précisé)'],
    ['Bien fait quand', p.critere],
    ...(p.executant && p.executant !== 'claude' ? [
      ['Qui travaille', `${libelle(EMB.EXECUTANTS, p.executant)}, sur son propre quota`],
      ['Côté Claude', 'Haiku : rédige la consigne, lance la passerelle, revérifie le résultat'],
    ] : [
      ['Cerveau', p.niveau === 'reflechir' ? 'Sonnet : réfléchi, plus coûteux en tokens' : 'Haiku : rapide et économe en tokens'],
      ['Accès', p.acces.map(a => libelle(EMB.ACCES, a)).join(' · ')],
    ]),
  ]
  const dl = document.createElement('dl')
  dl.className = 'fiche'
  for (const [titre, valeur] of lignes) {
    const dt = document.createElement('dt'); dt.textContent = titre
    const dd = document.createElement('dd'); dd.textContent = valeur
    dl.append(dt, dd)
  }
  return dl
}

async function apercuEmbauche() {
  vider()
  const p = emb.poste
  const r = await window.openspace.apercuAgent(p)
  if (!r.ok) {
    S.humeur('sourcil')
    dire(r.raison === 'passerelle' ? `Je ne trouve plus ${libelle(EMB.EXECUTANTS, p.executant)} parmi tes IA activées.` : 'Oups, je ne retrouve plus cette zone.')
    bouton('Retour', quitterEmbauche, 'principal')
    return montrerPanneau()
  }
  if (r.existe) {
    emb.index = etapesEmbauche().findIndex(q => q.cle === 'nom')
    return poserEmbauche('sourcil', `Quelqu'un s'appelle déjà « ${p.nom} » dans cette zone. Trouve-lui un autre nom.`)
  }
  S.clawdVers(p.zone)
  S.vue('piece', p.zone)
  S.humeur('content')
  dire(`Voilà la fiche de poste de ${p.nom}. On l'embauche ?`)
  zone.append(ficheLisible(p))

  const details = document.createElement('details')
  const resume = document.createElement('summary')
  resume.textContent = 'Voir le fichier'
  const chemin = document.createElement('code'); chemin.textContent = r.chemin
  const contenu = document.createElement('pre'); contenu.textContent = r.contenu
  const bloc = document.createElement('div'); bloc.className = 'fichier'; bloc.append(chemin, contenu)
  details.append(resume, bloc)
  details.addEventListener('toggle', ajusterCadrage)
  zone.append(details)

  bouton('Annuler', quitterEmbauche, 'discret')
  bouton('Modifier', () => { emb.index = emb.zoneImposee ? 0 : 1; poserEmbauche() }, 'discret')
  const go = bouton('Embaucher', async () => {
    go.disabled = true
    const res = await window.openspace.embaucher(p)
    if (res.ok) return bienvenue(res)
    if (res.raison === 'passerelle') {
      S.humeur('sourcil')
      dire(`Je ne trouve plus ${libelle(EMB.EXECUTANTS, p.executant)} parmi tes IA activées.`)
      go.disabled = false
      return
    }
    if (res.raison === 'existe') {
      emb.index = etapesEmbauche().findIndex(q => q.cle === 'nom')
      return poserEmbauche('sourcil', `Quelqu'un s'appelle déjà « ${p.nom} » dans cette zone. Trouve-lui un autre nom.`)
    }
    S.humeur('sourcil')
    dire('Oups, je n\'ai pas réussi à écrire sa fiche.')
    preciser(res.erreur || '')
    go.disabled = false
  }, 'principal')
  montrerPanneau()
}

function bienvenue(res) {
  vider()
  emb.poste = null
  etat.equipe = res.equipe
  S.definirEquipe(res.equipe, res.nom)
  S.humeur('joie')
  S.feter()
  dire(`Bienvenue à ${res.nom} ! Il prendra son poste la prochaine fois que tu ouvriras Claude.`)
  preciser(`Sa fiche : ${res.chemin}`)
  bouton('Voir mon dossier', () => window.openspace.ouvrirDossier(), 'discret')
  bouton('Retour à l\'open space', () => maison(etat.maison), 'discret')
  const fichier = (String(res.chemin || '').match(/([^\\/]+)\.md$/) || [])[1]
  const nouveau = (res.equipe || []).find(c => c.fichier === fichier)
  if (nouveau && peutTravailler(nouveau)) {
    bouton('Lui confier une première tâche', () => ficheCollegue(nouveau.zone, nouveau.fichier), 'principal')
  } else {
    bouton('Retour', () => maison(etat.maison), 'principal')
  }
  montrerPanneau()
}

// ---------------------------------------------------------------------------
//  Confier une tâche à un collègue — et voir ce qu'elle a coûté.
//  L'économie du jeu est l'économie réelle : chaque tâche passe par le vrai
//  Claude Code, avec un plafond annoncé AVANT le clic, et un bilan après.
// ---------------------------------------------------------------------------

const tache = { enCours: false, brouillon: '' }
// Les collègues passerelle : Claude (Haiku) pilote, l'autre IA travaille sur le compte de l'utilisateur.
const NOM_IA = { antigravity: 'Antigravity', codex: 'Codex' }
const COMPTE_IA = { antigravity: 'ton compte Google', codex: 'ton compte OpenAI' }
const parClaudeSeul = c => !c.ia || c.ia === 'claude'
const peutTravailler = c => parClaudeSeul(c) || etat.passerelles.includes(c.ia)
const NOM_MODELE = { haiku: 'Haiku (rapide, économe)', sonnet: 'Sonnet (réfléchi, plus cher)' }
const nombre = n => Math.round(n).toLocaleString('fr-FR')
const dollars = n => n < 0.0001 ? 'moins de 0,0001 $' : '≈ ' + n.toLocaleString('fr-FR', { maximumSignificantDigits: 2 }) + ' $'
const cleCollegue = c => c.zone + '|' + c.nom

/** Qui paie : l'abonnement (quota) ou une clé API (facturée à l'usage). */
function quiPaie() {
  const c = etat.claude || {}
  return c.cleApi || c.methode === 'api_key' ? 'facturé sur ta clé API' : 'pris sur ton abonnement (ça use ton quota)'
}

/** Une petite fiche « intitulé : valeur ». */
function ficheDl(lignes) {
  const dl = document.createElement('dl')
  dl.className = 'fiche'
  for (const [t, d] of lignes) {
    const a = document.createElement('dt'); a.textContent = t
    const b = document.createElement('dd'); b.textContent = d
    dl.append(a, b)
  }
  return dl
}

function choisirCollegue(zoneVoulue) {
  vider()
  const liste = etat.equipe.filter(c => !zoneVoulue || c.zone === zoneVoulue)
  if (zoneVoulue) { S.clawdVers(zoneVoulue); S.vue('piece', zoneVoulue) } else S.vue('ensemble')
  S.humeur('content')
  dire(zoneVoulue ? `Voici l'équipe de ${nomZone(zoneVoulue)}. À qui confies-tu quelque chose ?` : 'À quel collègue confies-tu une tâche ?')
  for (const c of liste) {
    const ligne = document.createElement('div')
    ligne.className = 'ia-ligne'
    const nom = document.createElement('strong'); nom.textContent = c.nom
    const detail = document.createElement('span'); detail.className = 'ia-statut'
    const parClaude = peutTravailler(c)
    detail.textContent = parClaude
      ? `${nomZone(c.zone)} · ${c.mission || 'sans mission écrite'}${parClaudeSeul(c) ? '' : ' · avec ' + (NOM_IA[c.ia] || c.ia)}`
      : `Travaille avec ${NOM_IA[c.ia] || c.ia}, qui n'est pas activée : va dans « Mes IA ».`
    const boutons = document.createElement('span')
    const b = document.createElement('button')
    b.type = 'button'; b.className = 'bouton'
    b.textContent = parClaude ? 'Lui confier une tâche' : 'Sa fiche'
    b.addEventListener('click', () => parClaude ? ficheCollegue(c.zone, c.fichier) : ecranFiche(c.zone, c.fichier))
    boutons.append(b)
    ligne.append(nom, detail, boutons)
    zone.append(ligne)
  }
  bouton('Retour', () => maison(etat.maison), 'discret')
  if (zoneVoulue) bouton('Embaucher ici', () => embaucher(zoneVoulue), 'discret')
  montrerPanneau()
}

async function ficheCollegue(zoneCle, fichier, reproche = '', labo = false) {
  vider()
  const c = await window.openspace.collegue(zoneCle, fichier)
  if (!c) return choisirCollegue()
  S.clawdVers(zoneCle)
  S.vue('collegue', cleCollegue(c))
  S.humeur(reproche ? 'sourcil' : 'note')
  dire(reproche || (labo ? `Écris une demande typique pour ${c.nom}, puis « Comparer Haiku et Sonnet ».` : `Qu'est-ce que tu confies à ${c.nom} ?`))

  const autreIA = parClaudeSeul(c) ? '' : (NOM_IA[c.ia] || c.ia)
  if (autreIA && !c.actif) { // son IA n'est plus là, ou plus activée
    S.humeur('sourcil')
    dire(`${c.nom} travaille avec ${autreIA}, qui n'est pas activée sur ce PC.`)
    bouton('Retour', () => maison(etat.maison), 'discret')
    bouton('Sa fiche', () => ecranFiche(zoneCle, fichier), 'discret')
    bouton('Mes IA', mesIA, 'principal')
    return montrerPanneau()
  }
  const lignes = [['Sa mission', c.mission || '(non précisée)']]
  if (autreIA) {
    lignes.push(['Travaille avec', `${autreIA}, sur ${COMPTE_IA[c.ia] || 'ton compte'}`])
    lignes.push(['Pilote', 'Claude (Haiku) rédige la consigne, lance ' + autreIA + ', puis vérifie'])
  } else {
    lignes.push(['Cerveau', NOM_MODELE[c.modele]])
    lignes.push(['Fichiers', c.ecrit ? 'peut créer des fichiers, seulement dans le dossier du chantier' : 'lecture seule'])
  }
  if (c.cumul.taches) {
    lignes.push(['Déjà fait', `${c.cumul.taches} tâche${c.cumul.taches > 1 ? 's' : ''} · ${nombre(c.cumul.jetons)} tokens${c.cumul.autreJetons ? ` + ${nombre(c.cumul.autreJetons)} ${autreIA}` : ''} · 👍 ${c.cumul.bien} · 👎 ${c.cumul.pasbien}`])
  }
  zone.append(ficheDl(lignes))

  const champ = document.createElement('textarea')
  champ.id = 'champ'; champ.className = 'champ demande'; champ.rows = 3; champ.maxLength = 2000
  champ.placeholder = 'Ex. : Résume le chapitre 3 de mon cours de réseau en 10 lignes, dans un fichier resume.md'
  champ.value = tache.brouillon
  zone.append(champ)
  const plafond = `${c.plafond.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} $ au prix API, ${quiPaie()}`
  preciser(autreIA
    ? `Dis-lui quoi faire, sur quoi, et ce que tu attends. Plafond pour Claude, qui pilote : ${plafond}. ${autreIA} travaille sur ${COMPTE_IA[c.ia] || 'ton compte'}.`
    : `Dis-lui quoi faire, sur quoi, et ce que tu attends. Plafond : ${plafond}.`)

  bouton('Retour', () => { tache.brouillon = ''; maison(etat.maison) }, 'discret')
  bouton('Sa fiche', () => { tache.brouillon = champ.value; ecranFiche(zoneCle, fichier) }, 'discret')
  // la demande d'abord : le flou est refusé, sans dépenser de token
  const verifiee = () => {
    const texte = champ.value.trim()
    tache.brouillon = texte
    if (!EMB.estFloue(texte)) return texte
    ficheCollegue(zoneCle, fichier, texte
      ? `C'est un peu court pour ${c.nom}. Précise ce qu'il doit faire, sur quoi, et ce que tu attends.`
      : `Écris d'abord ce que tu demandes à ${c.nom}.`, labo)
    return ''
  }
  if (!autreIA) bouton('Comparer Haiku et Sonnet', () => { const t = verifiee(); if (t) ecranLabo(c, t) }, labo ? 'principal' : 'discret')
  bouton('Lancer', () => { const t = verifiee(); if (t) lancerTache(c, t) }, labo ? 'discret' : 'principal')
  montrerPanneau()
  champ.focus()
}

async function lancerTache(c, texte) {
  vider()
  tache.enCours = true
  S.collegueTravaille(cleCollegue(c), true)
  S.vue('collegue', cleCollegue(c))
  S.humeur('content')
  dire(`${c.nom} est au travail…`)
  const debut = Date.now()
  preciser('Ça peut prendre jusqu\'à quelques minutes.')
  const compteur = setInterval(() => preciser(`Ça peut prendre jusqu'à quelques minutes. ${Math.round((Date.now() - debut) / 1000)} s…`), 1000)
  montrerPanneau()
  let r
  try {
    r = await window.openspace.confierTache({ zone: c.zone, fichier: c.fichier, demande: texte })
  } catch {
    r = { ok: false, raison: 'erreur' }
  } finally {
    clearInterval(compteur)
    tache.enCours = false
    S.collegueTravaille(cleCollegue(c), false)
  }
  bilanTache(c, r, texte)
}

const ECHECS = {
  plafond: c => `${c.nom} a atteint son plafond avant de finir. Découpe la tâche en plus petits morceaux.`,
  delai: c => `${c.nom} a mis plus de 10 minutes : je l'ai arrêté. Une tâche plus courte ?`,
  absent: () => 'Je ne trouve plus Claude Code. On le relie ?',
  occupe: () => 'Un collègue travaille déjà : une tâche à la fois.',
  floue: c => `C'est un peu flou pour ${c.nom}.`,
  passerelle: () => 'Son autre IA n\'est plus activée sur ce PC : va voir « Mes IA ».',
}
const raisonEchec = (r, c) => (ECHECS[r.raison] || (() => `Oups, ${c.nom} n'a pas pu finir.`))(c)

function bilanTache(c, r, texte = '') {
  vider()
  if (!r.ok && !r.jetons) { // rien n'a tourné
    S.humeur('sourcil')
    dire(raisonEchec(r, c))
    if (r.detail) preciser(r.detail)
    if (r.raison === 'absent') bouton('Relier Claude Code', () => relier(() => maison(etat.maison)), 'principal')
    else bouton('Réessayer', () => ficheCollegue(c.zone, c.fichier), 'principal')
    bouton('Retour à l\'open space', () => maison(etat.maison), 'discret')
    return montrerPanneau()
  }
  tache.brouillon = ''
  S.humeur(r.ok ? 'joie' : 'sourcil')
  if (r.ok) S.feter()
  dire(r.ok ? `${c.nom} a fini !` : raisonEchec(r, c))

  if (r.texte) {
    const rendu = document.createElement('div')
    rendu.className = 'rendu'
    rendu.textContent = lisible(r.texte)
    zone.append(rendu)
  }
  const lignes = []
  if (r.fichiers && r.fichiers.length) lignes.push(['Fichiers', r.fichiers.join(', ')])
  const ia = r.plan && r.plan.ia && r.plan.ia !== 'claude' ? r.plan.ia : ''
  if (ia) {
    lignes.push(['Claude (pilote)', `${nombre(r.jetons)} tokens avec Haiku`])
    lignes.push([NOM_IA[ia] || ia, r.autre
      ? `${nombre(r.autre.jetons)} tokens en ${r.autre.appels} appel${r.autre.appels > 1 ? 's' : ''}, sur ${COMPTE_IA[ia] || 'ton compte'} (prix non communiqué)`
      : `consommation non affichée par ${NOM_IA[ia] || ia}`])
  } else {
    lignes.push(['Tokens', `${nombre(r.jetons)} avec ${r.plan ? r.plan.modele === 'sonnet' ? 'Sonnet' : 'Haiku' : 'Claude'}`])
  }
  lignes.push(['Prix API', `${dollars(r.coutUSD)}, ${quiPaie()}`])
  lignes.push(['Durée', `${Math.max(1, Math.round(r.duree / 1000))} s · ${r.tours} étape${r.tours > 1 ? 's' : ''}`])
  if (r.refus && r.refus.length) lignes.push(['Interdit par sa fiche', `il a voulu utiliser ${r.refus.join(', ')} : refusé`])
  const avant = tache.dernier
  if (avant && avant.zone === c.zone && avant.fichier === c.fichier && avant.texte === texte && r.ok) {
    lignes.push(['Comparé à avant', `${nombre(avant.jetons)} → ${nombre(r.jetons)} tokens · ${Math.max(1, Math.round(avant.duree / 1000))} s → ${Math.max(1, Math.round(r.duree / 1000))} s`])
  }
  tache.dernier = { zone: c.zone, fichier: c.fichier, texte, jetons: r.jetons, duree: r.duree }
  lignes.splice(1, 0, ...lignesCout(c, r))
  zone.append(ficheDl(lignes))
  const conseil = (r.conseils || []).find(x => x.zone === c.zone && x.fichier === c.fichier) || (r.conseils || [])[0]
  if (conseil && conseil.cle !== 'fiche') blocConseil(conseil, false) // les 👎 ont leur propre parcours
  majCompteur()

  const avis = oui => async () => {
    await window.openspace.avisTache(r.id, oui ? 'bien' : 'pasbien')
    if (oui) finAvis(c, texte, r, true)
    else pourquoiPasBien(c, texte, r)
  }
  preciser('C\'était bien fait ?')
  bouton('👎 Pas bien fait', avis(false), 'discret')
  bouton('👍 Bien fait', avis(true), 'principal')
  montrerPanneau()
}


// ---------------------------------------------------------------------------
//  La fiche d'un collègue. Il se comporte comme le dit sa fiche : quand il a
//  mal travaillé, on corrige sa fiche (sans IA, 0 token), avant / après.
// ---------------------------------------------------------------------------

/** Les lignes enlevées et ajoutées, en rouge et vert. */
function blocEcart(ecart) {
  const b = document.createElement('div')
  b.className = 'ecart'
  for (const { signe, ligne } of ecart) {
    const l = document.createElement('div')
    l.className = signe === '+' ? 'plus' : 'moins'
    l.textContent = (signe === '+' ? '+ ' : '− ') + ligne.replace(/^-\s*/, '')
    b.append(l)
  }
  zone.append(b)
}

const ERREUR_FICHE = {
  deja: 'Sa fiche le dit déjà. Le problème vient sûrement d\'ailleurs : choisis une autre raison.',
  floue: 'Écris une vraie règle, avec un verbe : « Cite toujours la page du cours », par exemple.',
  passerelle: 'Ce collègue fait travailler une autre IA : ce réglage ne le concerne pas.',
  mission: 'Sa mission est trop floue : commence par un verbe et dis sur quoi il travaille.',
  existe: 'Quelqu\'un porte déjà ce nom dans la zone : je ne peux pas le réembaucher.',
}

/** Après un 👎 : qu'est-ce qui n'allait pas ? */
async function pourquoiPasBien(c, texte, r, reproche = '') {
  vider()
  const f = await window.openspace.ficheCollegue(c.zone, c.fichier)
  if (!f.ok) return maison(etat.maison)
  S.vue('collegue', cleCollegue(c))
  S.humeur(reproche ? 'sourcil' : 'note')
  dire(reproche || 'Qu\'est-ce qui n\'allait pas ?')
  preciser(`Un collègue fait ce que dit sa fiche. On va la corriger, sans dépenser de token.`)
  const refusEcrire = (r.refus || []).some(o => o === 'Write' || o === 'Edit')
  const motifs = f.motifs.filter(([cle]) => cle !== 'fichier' || (!f.vue.ecrit || refusEcrire))
  const grille = grilleOptions()
  const champ = document.createElement('input')
  champ.type = 'text'; champ.maxLength = EMB.MAX_TEXTE; champ.hidden = true
  champ.placeholder = 'La règle qu\'il aurait dû suivre (ex. : Cite toujours la page du cours)'
  for (const [cle, libelle] of motifs) {
    const b = document.createElement('button')
    b.type = 'button'; b.className = 'option'; b.textContent = libelle
    b.addEventListener('click', () => {
      if (cle !== 'autre') return apercuCorrection(c, texte, r, cle, '')
      for (const x of grille.children) x.setAttribute('aria-pressed', String(x === b))
      champ.hidden = false; champ.focus()
      ok.hidden = false
    })
    grille.append(b)
  }
  zone.append(champ)
  champ.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok.click() } })
  bouton('Passer', () => finAvis(c, texte, r, false), 'discret')
  const ok = bouton('Voir la correction', () => apercuCorrection(c, texte, r, 'autre', champ.value), 'principal')
  ok.hidden = true
  montrerPanneau()
}

async function apercuCorrection(c, texte, r, motif, autre) {
  const res = await window.openspace.corrigerFiche(c.zone, c.fichier, motif, autre, false)
  if (!res.ok) return pourquoiPasBien(c, texte, r, ERREUR_FICHE[res.raison] || 'Oups, je n\'arrive pas à lire sa fiche.')
  vider()
  S.humeur('note')
  dire('Voilà ce que je change dans sa fiche.')
  blocEcart(res.ecart)
  preciser(res.explication)
  bouton('Non, autre chose', () => pourquoiPasBien(c, texte, r), 'discret')
  const go = bouton('Corriger sa fiche', async () => {
    go.disabled = true
    const fait = await window.openspace.corrigerFiche(c.zone, c.fichier, motif, autre, true)
    if (!fait.ok) return pourquoiPasBien(c, texte, r, ERREUR_FICHE[fait.raison] || 'Oups, je n\'ai pas pu écrire sa fiche.')
    apresCorrection(c, texte, fait)
  }, 'principal')
  montrerPanneau()
}

function apresCorrection(c, texte, fait) {
  vider()
  S.humeur('joie')
  dire('C\'est corrigé ! On vérifie avec la même tâche ?')
  preciser(`${fait.explication} Tu verras la différence de résultat, et de coût.`)
  bouton('Annuler la correction', async () => {
    await window.openspace.annulerFiche(c.zone, c.fichier)
    vider(); S.humeur('content')
    dire('C\'est annulé : sa fiche est revenue comme avant.')
    bouton('Retour à l\'open space', () => maison(etat.maison), 'discret')
    bouton('Voir sa fiche', () => ecranFiche(c.zone, c.fichier), 'principal')
    montrerPanneau()
  }, 'discret')
  bouton('Retour à l\'open space', () => maison(etat.maison), 'discret')
  bouton('Réessayer la même tâche', async () => {
    const neuf = await window.openspace.collegue(c.zone, c.fichier) // son cerveau a pu changer
    if (neuf) lancerTache(neuf, texte)
  }, 'principal')
  montrerPanneau()
}

/** La fin d'un avis (après 👍, ou si on passe après un 👎). */
function finAvis(c, texte, r, bien) {
  vider()
  S.humeur(bien ? 'joie' : 'content')
  dire(bien ? 'Noté ! Bon travail d\'équipe.' : 'Noté.')
  if (r.fichiers && r.fichiers.length) bouton('Ouvrir le dossier', () => window.openspace.ouvrirChantier(c.zone), 'discret')
  bouton('Retour à l\'open space', () => maison(etat.maison), 'discret')
  bouton('Une autre tâche', () => ficheCollegue(c.zone, c.fichier), 'principal')
  montrerPanneau()
}

/** La fiche, lisible, avec « Modifier » et « Renvoyer ». */
async function ecranFiche(zoneCle, fichier) {
  vider()
  const f = await window.openspace.ficheCollegue(zoneCle, fichier)
  if (!f.ok) return maison(etat.maison)
  const v = f.vue
  const c = { zone: zoneCle, fichier, nom: v.nom }
  const parClaude = v.ia === 'claude'
  S.clawdVers(zoneCle)
  S.vue('collegue', cleCollegue(c))
  S.humeur('note')
  dire(`La fiche de ${v.nom}. C'est elle qui décide de sa façon de travailler.`)
  const lignes = [
    ['Sa mission', v.mission],
    ['Ne fait jamais', v.interdits.map(x => '• ' + x).join('\n')],
    ['Bien fait quand', v.critere],
  ]
  if (v.facon.length) lignes.push(['Sa façon', v.facon.map(x => '• ' + x).join('\n')])
  if (parClaude) {
    lignes.push(['Cerveau', NOM_MODELE[v.modele]])
    lignes.push(['Fichiers', v.ecrit ? 'peut créer des fichiers, seulement dans le dossier du chantier' : 'lecture seule'])
  } else {
    lignes.push(['Travaille avec', libelle(EMB.EXECUTANTS, v.ia) || v.ia])
  }
  zone.append(ficheDl(lignes))
  const details = document.createElement('details')
  const resume = document.createElement('summary'); resume.textContent = 'Voir le fichier'
  const chemin = document.createElement('code'); chemin.textContent = f.chemin
  const contenu = document.createElement('pre'); contenu.textContent = f.contenu
  const bloc = document.createElement('div'); bloc.className = 'fichier'; bloc.append(chemin, contenu)
  details.append(resume, bloc)
  details.addEventListener('toggle', ajusterCadrage)
  zone.append(details)
  bouton('Retour', () => parClaude ? ficheCollegue(zoneCle, fichier) : choisirCollegue(zoneCle), 'discret')
  bouton('Le renvoyer', () => confirmerRenvoi(c), 'discret')
  bouton('Modifier', () => ecranModifier(c, v), 'principal')
  montrerPanneau()
}

/** Un intitulé au-dessus d'un champ. */
function etiquette(texte, element) {
  const l = document.createElement('label')
  l.className = 'etiquette'
  const t = document.createElement('span'); t.textContent = texte
  l.append(t, element)
  zone.append(l)
  return element
}

function deuxChoix(options, valeur, auChoix) {
  const grille = grilleOptions()
  for (const [cle, texte] of options) {
    const b = document.createElement('button')
    b.type = 'button'; b.className = 'option'; b.textContent = texte
    b.setAttribute('aria-pressed', String(cle === valeur))
    b.addEventListener('click', () => {
      auChoix(cle)
      for (const x of grille.children) x.setAttribute('aria-pressed', String(x === b))
    })
    grille.append(b)
  }
}

function ecranModifier(c, v, reproche = '') {
  vider()
  S.humeur(reproche ? 'sourcil' : 'note')
  dire(reproche || `Qu'est-ce que tu changes dans la fiche de ${v.nom} ?`)
  const texteCourt = (valeur, max) => {
    const i = document.createElement('input'); i.type = 'text'; i.maxLength = max; i.value = valeur
    return i
  }
  const mission = etiquette('Sa mission', texteCourt(v.mission.replace(/[.!]+$/, ''), EMB.MAX_TEXTE))
  const critere = etiquette('C\'est bien fait quand', texteCourt(v.critere, EMB.MAX_TEXTE))
  const interdits = document.createElement('textarea')
  interdits.className = 'demande'; interdits.rows = Math.min(6, Math.max(2, v.interdits.length + 1))
  interdits.value = v.interdits.join('\n')
  etiquette('Ce qu\'il ne fait jamais (une règle par ligne)', interdits)
  const choix = { modele: v.modele, ecrit: v.ecrit }
  if (v.ia === 'claude') {
    zone.append(Object.assign(document.createElement('div'), { className: 'etiquette', textContent: 'Son cerveau' }))
    deuxChoix([['haiku', NOM_MODELE.haiku], ['sonnet', NOM_MODELE.sonnet]], v.modele, k => { choix.modele = k })
    zone.append(Object.assign(document.createElement('div'), { className: 'etiquette', textContent: 'Les fichiers' }))
    deuxChoix([[false, 'Lecture seule'], [true, 'Peut créer des fichiers dans son chantier']], v.ecrit, k => { choix.ecrit = k })
  }
  preciser('Plus une fiche est précise, mieux il travaille. Sonnet coûte plus cher que Haiku.')
  bouton('Annuler', () => ecranFiche(c.zone, c.fichier), 'discret')
  const go = bouton('Enregistrer', async () => {
    go.disabled = true
    const champs = {
      mission: mission.value, critere: critere.value, interdits: interdits.value.split('\n'),
      ...(v.ia === 'claude' ? choix : {}),
    }
    const res = await window.openspace.modifierFiche(c.zone, c.fichier, champs)
    if (!res.ok) return ecranModifier(c, { ...v, mission: mission.value, critere: critere.value, interdits: interdits.value.split('\n'), ...choix }, ERREUR_FICHE[res.raison] || 'Oups, je n\'ai pas pu écrire sa fiche.')
    vider()
    S.humeur(res.attention ? 'sourcil' : 'joie')
    dire(res.ecart.length ? 'C\'est enregistré. Voilà ce qui a changé :' : 'Rien n\'a changé.')
    if (res.ecart.length) blocEcart(res.ecart)
    if (res.attention) preciser(res.attention)
    if (res.ecart.length) {
      bouton('Annuler ce changement', async () => { await window.openspace.annulerFiche(c.zone, c.fichier); ecranFiche(c.zone, c.fichier) }, 'discret')
    }
    bouton('Retour à l\'open space', () => maison(etat.maison), 'discret')
    if (v.ia === 'claude') bouton('Lui confier une tâche', () => ficheCollegue(c.zone, c.fichier), 'principal')
    else bouton('Voir sa fiche', () => ecranFiche(c.zone, c.fichier), 'principal')
    montrerPanneau()
  }, 'principal')
  montrerPanneau()
}

function confirmerRenvoi(c) {
  vider()
  S.humeur('sourcil')
  dire(`Tu renvoies ${c.nom} ?`)
  preciser('Il quitte son bureau et Claude ne le connaîtra plus. Rien n\'est supprimé : sa fiche est rangée dans « anciens-collegues », dans son chantier, et son carnet est gardé.')
  bouton('Non', () => ecranFiche(c.zone, c.fichier), 'discret')
  const go = bouton('Oui, le renvoyer', async () => {
    go.disabled = true
    const res = await window.openspace.renvoyer(c.zone, c.fichier)
    if (!res.ok) return ecranFiche(c.zone, c.fichier)
    etat.equipe = res.equipe
    S.definirEquipe(res.equipe)
    vider()
    S.vue('piece', c.zone)
    S.humeur('content')
    dire(`${c.nom} a quitté l'open space.`)
    preciser(`Sa fiche est rangée : ${res.dossier}`)
    bouton('Le réembaucher', async () => {
      const back = await window.openspace.reembaucher(c.zone, res.archive)
      if (!back.ok) { S.humeur('sourcil'); return dire(ERREUR_FICHE[back.raison] || 'Oups, je n\'ai pas pu le faire revenir.') }
      etat.equipe = back.equipe
      S.definirEquipe(back.equipe, back.nom)
      ecranFiche(c.zone, back.fichier)
    }, 'discret')
    bouton('Retour à l\'open space', () => maison(etat.maison), 'principal')
    montrerPanneau()
  }, 'principal')
  montrerPanneau()
}


// ---------------------------------------------------------------------------
//  Les comparaisons de coût qui marquent : le compteur du jour, « Mes
//  dépenses », les conseils de Clawd (sans IA), et le labo Haiku / Sonnet.
// ---------------------------------------------------------------------------

/** Une réponse lisible : sans les symboles de mise en forme (**gras**, ## titres, `code`). */
const lisible = t => String(t || '')
  .replace(/^#{1,6}\s+/gm, '')
  .replace(/\*\*(.+?)\*\*/g, '$1')
  .replace(/`([^`\n]+)`/g, '$1')
  .replace(/^\s*[-*]\s+/gm, '• ')

const fois = r => r >= 10 ? Math.round(r).toString() : r.toLocaleString('fr-FR', { maximumFractionDigits: 1 })

/** Le compteur du jour, en haut à gauche. Un clic ouvre « Mes dépenses ». */
async function majCompteur() {
  const b = $('compteur')
  let d = null
  try { d = await window.openspace.depenses() } catch { /* rien */ }
  if (!d || !etat.maison) { b.hidden = true; return null }
  b.hidden = false
  b.textContent = d.jour.taches
    ? `💸 ${nombre(d.jour.jetons)} tokens aujourd'hui · ${dollars(d.jour.coutUSD)}`
    : '💸 0 token aujourd\'hui'
  b.onclick = () => { if (!tache.enCours) mesDepenses() }
  return d
}

/** Un conseil de Clawd, avec son bouton s'il en a un. */
function blocConseil(c, avecBouton = true) {
  const b = document.createElement('div')
  b.className = 'conseil'
  const t = document.createElement('span'); t.textContent = '💡 ' + c.texte
  b.append(t)
  if (avecBouton && (c.cle === 'fiche' || c.cle === 'haiku')) {
    const go = document.createElement('button')
    go.type = 'button'; go.className = 'bouton'
    go.textContent = c.cle === 'fiche' ? 'Corriger sa fiche' : 'Ouvrir le labo'
    go.addEventListener('click', () => c.cle === 'fiche' ? ecranFiche(c.zone, c.fichier) : ficheCollegue(c.zone, c.fichier, '', true))
    b.append(go)
  }
  zone.append(b)
}

async function mesDepenses() {
  vider()
  S.vue('ensemble')
  S.humeur('note')
  const d = await window.openspace.depenses()
  dire(d.jour.taches ? `Aujourd'hui, ton équipe a utilisé ${nombre(d.jour.jetons)} tokens.` : 'Aucune tâche aujourd\'hui.')
  const lignes = [['Aujourd\'hui', `${d.jour.taches} tâche${d.jour.taches > 1 ? 's' : ''} · ${nombre(d.jour.jetons)} tokens · ${dollars(d.jour.coutUSD)}`]]
  for (const c of d.equipe) {
    const k = c.cumul
    lignes.push([c.nom, k.taches
      ? `${k.taches} tâche${k.taches > 1 ? 's' : ''} · ${nombre(k.jetons)} tokens · ${dollars(k.coutUSD)}${k.autreJetons ? ` + ${nombre(k.autreJetons)} tokens ${NOM_IA[c.ia] || c.ia}` : ''} · 👍 ${k.bien} · 👎 ${k.pasbien} · ${parClaudeSeul(c) ? (c.modele === 'sonnet' ? 'Sonnet' : 'Haiku') : 'avec ' + (NOM_IA[c.ia] || c.ia)}`
      : `aucune tâche pour l'instant · ${parClaudeSeul(c) ? (c.modele === 'sonnet' ? 'Sonnet' : 'Haiku') : 'avec ' + (NOM_IA[c.ia] || c.ia)}`])
  }
  zone.append(ficheDl(lignes))
  for (const c of d.conseils) blocConseil(c)
  preciser(`Prix API : ce que paierait quelqu'un qui utilise une clé API. Toi, c'est ${quiPaie()}.`)
  bouton('Retour à l\'open space', () => maison(etat.maison), 'principal')
  montrerPanneau()
}

/** Les lignes du bilan qui apprennent : lu / écrit, et « comparé à d'habitude ». */
function lignesCout(c, r) {
  const l = []
  l.push(['Lu / écrit', `il a lu ${nombre(r.lu)} tokens${r.relu ? ` (dont ${nombre(r.relu)} retrouvés en mémoire, moins chers)` : ''} et en a écrit ${nombre(r.ecrit)}`])
  const h = r.habitude
  if (h) {
    l.push(['D\'habitude', h.ratio >= 1.5 ? `${fois(h.ratio)}× plus que d'habitude pour ${c.nom}`
      : h.ratio <= 0.67 ? `${fois(1 / h.ratio)}× moins que d'habitude pour ${c.nom}`
      : `comme d'habitude (${nombre(h.moyenne)} tokens en moyenne)`])
  }
  return l
}

// ----- Le labo : la même demande à Haiku puis à Sonnet ---------------------

function ecranLabo(c, texte) {
  vider()
  S.vue('collegue', cleCollegue(c))
  S.humeur('note')
  dire('On compare Haiku et Sonnet sur ta demande ?')
  zone.append(ficheDl([
    ['Ta demande', texte],
    ['Comment', 'la même demande à Haiku, puis à Sonnet. Pour comparer, ils répondent sans créer de fichier.'],
    ['Plafond', `0,10 $ + 0,50 $ au prix API, ${quiPaie()}`],
  ]))
  bouton('Annuler', () => ficheCollegue(c.zone, c.fichier), 'discret')
  bouton('Lancer la comparaison', () => lancerLabo(c, texte), 'principal')
  montrerPanneau()
}

async function lancerLabo(c, texte) {
  vider()
  tache.enCours = true
  S.collegueTravaille(cleCollegue(c), true)
  S.humeur('content')
  dire(`${c.nom} essaie avec Haiku, puis avec Sonnet…`)
  const debut = Date.now()
  const compteur = setInterval(() => preciser(`Deux tâches à la suite : ça peut prendre quelques minutes. ${Math.round((Date.now() - debut) / 1000)} s…`), 1000)
  montrerPanneau()
  let r
  try {
    r = await window.openspace.labo({ zone: c.zone, fichier: c.fichier, demande: texte })
  } catch {
    r = { ok: false, raison: 'erreur' }
  } finally {
    clearInterval(compteur)
    tache.enCours = false
    S.collegueTravaille(cleCollegue(c), false)
    majCompteur()
  }
  resultatLabo(c, texte, r)
}

function colonneLabo(titre, r) {
  const col = document.createElement('div')
  col.className = 'labo-colonne'
  const h = document.createElement('strong'); h.textContent = titre
  const rendu = document.createElement('div'); rendu.className = 'rendu'
  rendu.textContent = lisible(r.texte) || (r.ok ? '(réponse vide)' : 'Il n\'a pas pu finir.')
  const chiffres = document.createElement('div'); chiffres.className = 'labo-chiffres'
  chiffres.textContent = `${dollars(r.coutUSD)} · ${nombre(r.jetons)} tokens · ${Math.max(1, Math.round(r.duree / 1000))} s`
  col.append(h, chiffres, rendu)
  return col
}

function resultatLabo(c, texte, r) {
  vider()
  if (!r.ok) {
    S.humeur('sourcil')
    dire(raisonEchec(r, c))
    bouton('Retour', () => ficheCollegue(c.zone, c.fichier), 'principal')
    return montrerPanneau()
  }
  const k = r.comparaison
  S.humeur('joie')
  dire(k.ratioCout >= 1
    ? `Sonnet a coûté ${fois(k.ratioCout)}× plus cher que Haiku.`
    : `Ici, Sonnet a coûté moins cher que Haiku (${fois(1 / k.ratioCout)}×).`)
  const grille = document.createElement('div')
  grille.className = 'labo'
  grille.append(colonneLabo('Haiku', r.haiku), colonneLabo('Sonnet', r.sonnet))
  zone.append(grille)
  preciser(`${k.plusRapide === 'haiku' ? 'Haiku' : 'Sonnet'} a été plus rapide de ${k.ecartSecondes} s. Lequel a le mieux répondu ?`)
  const choisir = gagnant => () => conclureLabo(c, texte, r, gagnant)
  bouton('Haiku', choisir('haiku'), 'discret')
  bouton('Pareil', choisir('pareil'), 'discret')
  bouton('Sonnet', choisir('sonnet'), 'discret')
  montrerPanneau()
}

function conclureLabo(c, texte, r, gagnant) {
  vider()
  const vers = gagnant === 'sonnet' ? 'sonnet' : 'haiku'
  const ratio = fois(Math.max(1, r.comparaison.ratioCout))
  if (vers === r.actuel) {
    S.humeur('joie')
    dire(`${c.nom} est déjà sur ${vers === 'sonnet' ? 'Sonnet' : 'Haiku'} : c'est le bon cerveau pour ce genre de tâche.`)
    bouton('Retour à l\'open space', () => maison(etat.maison), 'discret')
    bouton('Une autre tâche', () => ficheCollegue(c.zone, c.fichier), 'principal')
    return montrerPanneau()
  }
  S.humeur('note')
  dire(vers === 'haiku'
    ? `Alors Haiku suffit pour ce genre de tâche, ${ratio}× moins cher. Je passe ${c.nom} sur Haiku ?`
    : `Sonnet vaut le coup ici. Je passe ${c.nom} sur Sonnet ? Chaque tâche coûtera environ ${ratio}× plus.`)
  bouton('Non, on garde', () => ficheCollegue(c.zone, c.fichier), 'discret')
  const go = bouton(vers === 'haiku' ? 'Oui, sur Haiku' : 'Oui, sur Sonnet', async () => {
    go.disabled = true
    const res = await window.openspace.modifierFiche(c.zone, c.fichier, { modele: vers })
    vider()
    S.humeur(res.ok ? 'joie' : 'sourcil')
    dire(res.ok ? `C'est fait : ${c.nom} travaille maintenant avec ${vers === 'sonnet' ? 'Sonnet' : 'Haiku'}.` : 'Oups, je n\'ai pas pu changer sa fiche.')
    if (res.ok && res.ecart.length) blocEcart(res.ecart)
    bouton('Retour à l\'open space', () => maison(etat.maison), 'discret')
    bouton('Une autre tâche', () => ficheCollegue(c.zone, c.fichier), 'principal')
    montrerPanneau()
  }, 'principal')
  montrerPanneau()
}


// ---------------------------------------------------------------------------
//  « L'image qui enseigne » : l'open space est un diagnostic. Clawd marche
//  jusqu'à ce qui cloche et le montre du doigt, une chose à la fois.
// ---------------------------------------------------------------------------

const SIGNE_DE = { difficulte: 'nuage', dort: 'dort', vide: 'pourvoir' }

/** Les signes au-dessus des bureaux (et des zones vides). */
function poserSignes(obs) {
  S.definirSignes(obs.filter(o => SIGNE_DE[o.cle]).map(o => o.collegues.length
    ? { type: SIGNE_DE[o.cle], collegue: o.zone + '|' + o.collegues[0].nom }
    : { type: SIGNE_DE[o.cle], zone: o.zone }))
}

const RELECTEUR = {
  mission: 'Relire et vérifier le travail des autres collègues',
  critere: 'chaque erreur est signalée, avec l\'endroit précis et la correction proposée',
}

function tourOpenSpace(obs, i = 0) {
  vider()
  if (i >= obs.length) return maison(etat.maison)
  const o = obs[i]
  const seul = o.collegues.length === 1 ? o.collegues[0] : null
  if (o.cle === 'relecteur') { S.clawdVers('bureau'); S.vue('ensemble') }
  else { S.clawdVers(o.zone); seul ? S.vue('collegue', o.zone + '|' + seul.nom) : S.vue('piece', o.zone) }
  S.humeur(['difficulte', 'dort', 'doublon', 'deborde'].includes(o.cle) ? 'sourcil' : 'note')
  dire(o.texte)
  preciser(`Le tour de l'open space : ${i + 1} sur ${obs.length}.`)
  bouton('Retour à l\'open space', () => maison(etat.maison), 'discret')
  if (o.cle === 'difficulte') bouton('Corriger sa fiche', () => ecranFiche(seul.zone, seul.fichier), 'discret')
  if (o.cle === 'dort') {
    bouton('Sa fiche', () => ecranFiche(seul.zone, seul.fichier), 'discret')
    bouton('Le renvoyer', () => confirmerRenvoi(seul), 'discret')
  }
  if (o.cle === 'doublon') for (const c of o.collegues) bouton(`Fiche de ${c.nom}`, () => ecranFiche(c.zone, c.fichier), 'discret')
  if (o.cle === 'relecteur') bouton('Embaucher un relecteur', () => embaucher(o.zone, RELECTEUR), 'discret')
  if (o.cle === 'deborde') bouton('Voir cette équipe', () => choisirCollegue(o.zone), 'discret')
  if (o.cle === 'vide') bouton('Embaucher ici', () => embaucher(o.zone), 'discret')
  bouton(i + 1 < obs.length ? 'Suivant' : 'Fini', () => tourOpenSpace(obs, i + 1), 'principal')
  montrerPanneau()
}

// ---------------------------------------------------------------------------
//  Démarrage
// ---------------------------------------------------------------------------

async function demarrer() {
  S.demarrer($('scene'), $('etiquettes'))

  // Claude Code d'abord : sans lui, l'appli n'a pas lieu d'être. La
  // vérification (0 token) tourne pendant que la scène se prépare.
  const verif = window.claude.etat().then(c => { etat.claude = c; return c })

  const { etat: sauve, equipe, passerelles, iaNouvelles } = await window.openspace.etat()
  etat.passerelles = passerelles || []
  etat.iaNouvelles = iaNouvelles || []
  if (!sauve) return eclosion() // l'œuf d'abord ; Clawd parle de Claude Code en sortant
  const c = await verif
  if (toutBon(c)) maison(sauve, equipe || [])
  else relier(() => maison(sauve, equipe || []))
}

demarrer()
