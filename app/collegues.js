// OpenSpace 3 — les collègues : la famille de Clawd. Un corps en bloc, quatre
// pattes, deux bras, des yeux carrés. Pas de bouche ni de joues : ce sont les
// bras, les pattes et le regard qui parlent.
;(function () {
  'use strict'
  const T = window.THREE, O = window.Outils
  const { matiere, maille, boite, cyl, boule, geoTour, geoTore, groupe, lueur, ombrePied, melange } = O

  const ENCRE = '#26211f', ACIER = '#3b3a45', LUNETTE = '#3b3431'
  // La silhouette dit quelle IA fait le travail. Rien n'imite un logo :
  //   claude       un bloc à quatre pattes, comme Clawd
  //   antigravity  une forme ronde sans pattes, qui flotte
  //   codex        un livre sur deux pattes (un codex est l'ancêtre du livre)
  // l, h, p : le corps ; pied : ce qu'il y a dessous ; yeux, ecart, epaule : où.
  const FORMES = {
    claude: { l: 0.76, h: 0.56, p: 0.54, pied: 0.19, yeux: 0.5, ecart: 0.135, epaule: 0.52, pattes: [-0.27, -0.095, 0.095, 0.27] },
    antigravity: { rond: 0.37, l: 0.74, h: 0.66, p: 0.74, pied: 0.2, yeux: 0.57, ecart: 0.13, epaule: 0.58, pattes: [], vole: true },
    codex: { l: 0.64, h: 0.7, p: 0.34, pied: 0.17, yeux: 0.61, ecart: 0.12, epaule: 0.6, pattes: [-0.17, 0.17] },
  }
  const formeDe = ia => Object.prototype.hasOwnProperty.call(FORMES, ia) ? FORMES[ia] : FORMES.claude
  /** Une nuance plus sombre (k < 0) ou plus claire (k > 0) de la même couleur. */
  function nuance(hex, k) {
    const n = parseInt(hex.slice(1), 16)
    return '#' + [16, 8, 0].map(d => { const v = (n >> d) & 255; return Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k).toString(16).padStart(2, '0') }).join('')
  }

  /** Ce qu'il porte. Des affaires de bureau, à la taille de son corps. */
  function accessoire(sorte, corps, hex, f) {
    const g = groupe(0, 0, 0, corps), devant = f.rond || f.p / 2, haut = f.pied + f.h, dy = f.yeux - 0.5
    const anneau = (rayon, tube, couleur, y) => { const a = maille(geoTore(rayon, tube), matiere(couleur), 0, y, 0, g); a.rotation.x = Math.PI / 2; return a }
    if (sorte === 'echarpe') {
      const y = f.pied + 0.01
      if (f.rond) anneau(f.rond - 0.005, 0.06, hex, y + 0.11); else boite(f.l + 0.07, 0.12, f.p + 0.07, hex, 0, y, 0, g, 0.045)
      const p = boite(0.15, 0.2, 0.055, nuance(hex, -0.12), 0.18, y - 0.13 + (f.rond ? 0.06 : 0), devant + (f.rond ? 0.02 : 0.04), g, 0.022); p.rotation.z = 0.08
    } else if (sorte === 'lunettes') {
      const t = 0.185, e = 0.024
      for (const s of [-1, 1]) {
        const a = groupe(0, f.yeux - 0.005, 0, g); if (f.rond) a.rotation.y = s * Math.asin(f.ecart / f.rond)
        const v = groupe(f.rond ? 0 : s * f.ecart, 0, devant + 0.035, a)
        for (const y of [-1, 1]) boite(t + e, e, e, LUNETTE, 0, y * t / 2 - e / 2, 0, v, 0.009)
        for (const x of [-1, 1]) boite(e, t, e, LUNETTE, x * t / 2, -t / 2, 0, v, 0.009)
      }
      boite(Math.max(0.05, f.ecart * 2 - t), e, e, LUNETTE, 0, f.yeux, devant + 0.035, g, 0.009)
    } else if (sorte === 'bonnet') {
      if (f.rond) { maille(geoTour([[0.31, 0], [0.315, 0.08], [0.25, 0.2], [0.12, 0.27], [0, 0.28]]), matiere(hex), 0, haut - 0.14, 0, g); anneau(0.315, 0.055, nuance(hex, 0.25), haut - 0.12) } else {
        boite(f.l * 0.9, 0.2, f.p * 0.92, hex, 0, haut - 0.02, 0, g, 0.095)
        boite(f.l + 0.05, 0.1, f.p + 0.05, nuance(hex, 0.25), 0, haut - 0.07, 0, g, 0.045)
      }
    } else if (sorte === 'casque') {
      const x = f.l / 2 + 0.035, y = f.rond ? f.yeux - 0.08 : haut - 0.16
      if (f.rond) maille(geoTore(f.rond + 0.045, 0.027, Math.PI), matiere(ACIER), 0, y, 0, g); else {
        boite(f.l + 0.15, 0.05, 0.11, ACIER, 0, haut + 0.02, 0, g, 0.024)
        for (const s of [-1, 1]) boite(0.045, 0.2, 0.11, ACIER, s * (x + 0.015), y, 0, g, 0.02)
      }
      for (const s of [-1, 1]) boite(0.1, 0.19, 0.2, hex, s * (x + 0.01), y - 0.09, 0, g, 0.045)
      const m = boite(0.02, 0.02, 0.3, ACIER, -x - 0.02, f.yeux - 0.06, f.p / 2 - 0.12, g, 0.008); m.rotation.x = 0.35
      boite(0.06, 0.045, 0.045, ACIER, -x + 0.02, f.yeux - 0.13, f.p / 2 + (f.rond ? -0.06 : 0.03), g, 0.02)
    } else if (sorte === 'cravate') {
      boite(0.105, 0.065, 0.045, nuance(hex, 0.12), 0, 0.3 + dy, devant + 0.012, g, 0.018)
      boite(0.085, 0.15, 0.03, hex, 0, 0.165 + dy, devant + 0.012, g, 0.012)
      const l = boite(0.075, 0.075, 0.03, hex, 0, 0.133 + dy, devant + 0.012, g, 0.012); l.rotation.z = Math.PI / 4
    } else if (sorte === 'crayon') {
      const c = groupe(f.l / 2 + 0.03, f.yeux + 0.12, 0.02, g); c.rotation.x = Math.PI / 2 + 0.14
      cyl(0.026, 0.026, 0.4, '#e2a93f', 0, -0.2, 0, c); cyl(0.004, 0.026, 0.06, '#f0dcb8', 0, 0.2, 0, c); cyl(0.028, 0.028, 0.04, '#c4c0c8', 0, -0.23, 0, c); cyl(0.026, 0.026, 0.04, '#cf6f66', 0, -0.265, 0, c)
    }
    return g
  }
  // la couleur de ce qu'il porte tranche avec la sienne
  const CONTRASTE = { ocre: '#3f6478', olive: '#b9594c', cerise: '#e0b25e', prune: '#d99a45', bleu: '#d0704c', sarcelle: '#d98a4a', rose: '#4c6a94', craie: '#b9594c' }

  /** Le corps, selon la silhouette. */
  function sculpter(f, corps, hex, sombre, clair, marque) {
    if (f.rond) {
      maille(geoTour([[0, 0], [0.24, 0.005], [0.33, 0.05], [0.365, 0.16], [0.37, 0.32], [0.35, 0.45], [0.27, 0.58], [0.14, 0.65], [0, 0.66]]), matiere(hex), 0, f.pied, 0, corps)
      const b = maille(geoTore(0.315, 0.035), matiere(sombre), 0, f.pied + 0.04, 0, corps); b.rotation.x = Math.PI / 2
    } else if (f === FORMES.codex) {
      const x = 0.02, z = f.p / 2 - 0.03, page = '#f4e9d3', trait = '#d9c6a2'
      boite(f.l - 0.07, f.h - 0.07, f.p - 0.08, page, x - 0.005, f.pied + 0.035, 0, corps, 0.012)
      for (let i = -2; i <= 2; i++) { boite(0.008, f.h - 0.12, 0.01, trait, f.l / 2 - 0.022, f.pied + 0.06, i * 0.042, corps, 0.003); boite(f.l - 0.12, 0.008, 0.01, trait, x, f.pied + f.h - 0.038, i * 0.042, corps, 0.003) }
      for (const s of [-1, 1]) boite(f.l, f.h, 0.06, hex, 0, f.pied, s * z, corps, 0.026)
      boite(0.075, f.h, f.p, sombre, -f.l / 2 + 0.03, f.pied, 0, corps, 0.034)
      for (const y of [0.075, f.h - 0.095]) boite(f.l - 0.16, 0.016, 0.012, clair, 0.035, f.pied + y, f.p / 2 + 0.001, corps, 0.005)
      boite(0.06, 0.17, 0.014, marque, 0.2, f.pied + f.h - 0.05, -0.03, corps, 0.006) // le marque-page
    } else {
      boite(f.l, f.h, f.p, hex, 0, f.pied, 0, corps, 0.055)
      boite(f.l - 0.012, 0.03, f.p - 0.012, clair, 0, f.pied + f.h - 0.022, 0, corps, 0.014)
    }
  }

  /** Un collègue. `allure.ia` choisit la silhouette ; `guide` = Clawd : la couleur d'origine, et un badge. */
  function creer(allure, { guide = false } = {}) {
    const hex = guide ? '#cc7257' : (window.Jeu.TEINTES[allure.teinte] || window.Jeu.TEINTES.ocre)
    const sombre = nuance(hex, -0.17), clair = nuance(hex, 0.13), contraste = CONTRASTE[allure.teinte] || CONTRASTE.ocre
    const f = guide ? FORMES.claude : formeDe(allure.ia), PATTE = f.pied, HAUT = f.pied + f.h, PC = f.p
    const g = new T.Group()
    const ombre = ombrePied(f.vole ? 1.05 : 1.35, f.vole ? 0.95 : 1.05, 0, 0, g, 0.46, 0.015), OMBRE = f.vole ? 0.34 : 0.46
    const pattes = f.pattes.map(x => { const p = groupe(x, PATTE + 0.03, 0, g); boite(0.125, PATTE + 0.03, 0.17, sombre, 0, -PATTE - 0.03, 0, p, 0.03); return p })
    const corps = groupe(0, 0, 0, g)
    sculpter(f, corps, hex, sombre, clair, contraste)
    // les bras ; chez celui qui flotte, deux mains détachées du corps
    const bras = [-1, 1].map(s => { const b = groupe(s * (f.l / 2 + (f.vole ? 0.11 : 0.055)), f.epaule, 0, corps); if (f.vole) boite(0.12, 0.15, 0.14, sombre, 0, -0.27, 0, b, 0.045); else boite(0.125, 0.27, 0.17, sombre, 0, -0.25, 0, b, 0.035); return b })
    // ce qui le porte : un anneau de lumière
    const porte = f.vole ? groupe(0, 0.1, 0, g) : null
    if (porte) { const a = maille(geoTore(0.17, 0.022), matiere('#dff1ff', { lueur: 0.85 }), 0, 0, 0, porte, false); a.rotation.x = Math.PI / 2; lueur('#bfe4ff', 0.75, 0.42, porte) }
    // les yeux : deux carrés d'encre, rien de plus
    const visage = groupe(0, f.yeux, f.rond ? 0 : PC / 2 + 0.002, corps)
    const yeux = [-1, 1].map(s => {
      const a = groupe(f.rond ? 0 : s * f.ecart, 0, 0, visage); if (f.rond) a.rotation.y = s * Math.asin(f.ecart / f.rond)
      const o = groupe(0, 0, f.rond ? f.rond - 0.004 : 0, a); boite(0.105, 0.13, 0.02, ENCRE, 0, -0.065, 0, o, 0.009, { rugueux: 0.5 }).castShadow = false; return o
    })
    if (guide) { // Clawd : juste un badge, comme quelqu'un qui connaît tout le monde
      boite(0.035, 0.05, 0.02, '#8b8592', 0.21, 0.335, PC / 2 + 0.008, corps, 0.007)
      boite(0.17, 0.12, 0.024, '#fbf3e4', 0.21, 0.225, PC / 2 + 0.008, corps, 0.014)
      boite(0.05, 0.06, 0.01, hex, 0.165, 0.255, PC / 2 + 0.022, corps, 0.006); boite(0.06, 0.013, 0.01, '#8b8592', 0.24, 0.29, PC / 2 + 0.022, corps, 0.004); boite(0.06, 0.013, 0.01, '#8b8592', 0.24, 0.262, PC / 2 + 0.022, corps, 0.004)
    } else accessoire(allure.accessoire, corps, contraste, f)

    // au-dessus de lui : trois petits carrés quand il réfléchit, une enveloppe quand il a répondu
    const pense = groupe(0, HAUT + 0.3, 0, g); pense.visible = false
    const carres = [-1, 0, 1].map(i => boite(0.075, 0.075, 0.075, matiere('#fff4dc', { lueur: 0.7 }), i * 0.14, -0.037, 0, pense, 0.018)); carres.forEach(c => { c.castShadow = false })
    const enveloppe = groupe(0, HAUT + 0.47, 0, g); enveloppe.visible = false
    boite(0.36, 0.25, 0.035, '#fff6e6', 0, -0.12, 0, enveloppe, 0.015, { lueur: 0.35 })
    for (const s of [-1, 1]) { const t = boite(0.215, 0.014, 0.012, '#d9b98d', s * 0.085, 0.035, 0.02, enveloppe, 0.005); t.rotation.z = s * 0.62 }
    boule(0.036, '#c9594c', 0, -0.015, 0.024, enveloppe).scale.z = 0.5
    const lueurLettre = lueur('#ffd58a', 1.1, 0.5, enveloppe, 0, 0, -0.05)

    // une grosse zone invisible : plus facile à toucher
    const cible = new T.Mesh(O.garder('cible', () => new T.BoxGeometry(1.1, 1.05, 0.8)), new T.MeshBasicMaterial({ visible: false }))
    cible.position.y = 0.52; g.add(cible)

    const etat = { travaille: false, saut: 0, phase: Math.random() * 9, clin: 1 + Math.random() * 4, marche: 0, dort: false, repos: 0, penche: 0, leve: false, regard: 0 }
    if (guide) g.scale.setScalar(1.1)

    function animer(t, dt) {
      const e = etat
      // sauter, marcher, respirer. Un bloc ne s'étire presque pas : il se pose.
      e.saut = Math.max(0, e.saut - dt * 1.9)
      const s = e.saut > 0 ? Math.abs(Math.sin((1 - e.saut) * Math.PI * 2)) * e.saut : 0
      e.repos = melange(e.repos, e.dort ? 1 : 0, Math.min(1, dt * 3))
      const souffle = Math.sin(t * (e.dort ? 1.1 : 1.9) + e.phase) * 0.008
      const vol = f.vole ? (0.035 + Math.sin(t * 1.5 + e.phase) * 0.035) * (1 - e.repos) : 0, pas = f.vole ? 0 : e.marche
      corps.position.y = s * 0.26 + pas * Math.abs(Math.sin(t * 10 + e.phase)) * 0.035 - e.repos * (PATTE - 0.04) + souffle + vol
      corps.rotation.z = pas * Math.sin(t * 10 + e.phase) * 0.035
      corps.rotation.x = melange(corps.rotation.x, e.penche + (f.vole ? e.marche * 0.16 : 0), Math.min(1, dt * 5))
      if (porte) { porte.position.y = 0.09 + vol * 0.6 + s * 0.2; porte.scale.setScalar(Math.max(0.01, (1 + Math.sin(t * 2.6 + e.phase) * 0.09) * (1 - e.repos))) }
      ombre.material.opacity = OMBRE * (1 - s * 0.6)
      pattes.forEach((p, i) => { // les pattes avancent deux par deux, et se replient quand il dort
        p.rotation.x = e.marche * Math.sin(t * 10 + e.phase + (i % 2) * Math.PI) * 0.55
        p.position.y = PATTE + 0.03 + s * 0.24; p.scale.y = 1 - e.repos * 0.75; p.position.y -= e.repos * (PATTE - 0.04)
      })
      bras.forEach((b, i) => {
        const c = i ? 1 : -1
        b.rotation.x = melange(b.rotation.x, e.travaille ? -1.25 + Math.sin(t * 13 + i * 2.4) * 0.2 : 0, Math.min(1, dt * 7))
        b.rotation.z = melange(b.rotation.z, c * (e.leve ? 2.6 + Math.sin(t * 5) * 0.12 : 0.05 + s * 1.7), Math.min(1, dt * 9))
      })
      // cligner des yeux, regarder autour ou regarder l'écran
      e.clin -= dt
      if (e.clin < -0.12) e.clin = 2 + Math.random() * 5
      yeux.forEach(o => { o.scale.y = melange(o.scale.y, e.dort ? 0.14 : e.clin < 0 ? 0.12 : 1, Math.min(1, dt * 26)) })
      const r = Math.sin(t * 0.43 + e.phase)
      e.regard = melange(e.regard, e.dort || e.travaille ? 0 : Math.abs(r) > 0.45 ? Math.sign(r) * 0.045 : 0, Math.min(1, dt * 9))
      if (f.rond) visage.rotation.y = e.regard / f.rond; else visage.position.x = e.regard
      visage.position.y = melange(visage.position.y, f.yeux - (e.travaille ? 0.025 : 0), Math.min(1, dt * 6))
      pense.visible = e.travaille
      if (e.travaille) carres.forEach((c, i) => { const k = Math.max(0, Math.sin(t * 4.2 - i * 0.9)); c.position.y = k * 0.07; c.scale.setScalar(0.72 + k * 0.42) })
      if (enveloppe.visible) { enveloppe.position.y = HAUT + 0.47 + Math.sin(t * 2.2 + e.phase) * 0.045; enveloppe.rotation.y = Math.sin(t * 1.1) * 0.3; lueurLettre.material.opacity = 0.35 + Math.sin(t * 2.2) * 0.15 }
    }
    return { g, corps, cible, etat, animer, enveloppe, haut: HAUT,
      sauter() { etat.saut = 1 },
      travailler(oui) { etat.travaille = oui; etat.penche = oui ? 0.07 : 0; if (oui) etat.dort = false },
      courrier(oui) { enveloppe.visible = oui; etat.leve = oui } }
  }
  window.Collegues = { creer }
})()
