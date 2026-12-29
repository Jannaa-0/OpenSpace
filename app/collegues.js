// OpenSpace 3 — les collègues : la famille de Clawd. Un corps en bloc, quatre
// pattes, deux bras, des yeux carrés. Pas de bouche ni de joues : ce sont les
// bras, les pattes et le regard qui parlent.
;(function () {
  'use strict'
  const T = window.THREE, O = window.Outils
  const { matiere, maille, boite, cyl, boule, groupe, lueur, ombrePied, melange } = O

  const ENCRE = '#26211f'
  // le corps : largeur, hauteur, profondeur, et la hauteur des pattes
  const LC = 0.76, HC = 0.56, PC = 0.54, PATTE = 0.19, HAUT = PATTE + HC
  /** Une nuance plus sombre (k < 0) ou plus claire (k > 0) de la même couleur. */
  function nuance(hex, k) {
    const n = parseInt(hex.slice(1), 16)
    return '#' + [16, 8, 0].map(d => { const v = (n >> d) & 255; return Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k).toString(16).padStart(2, '0') }).join('')
  }

  /** Ce qu'il porte. Des affaires de bureau, à la taille d'un corps en bloc. */
  function accessoire(sorte, corps, hex) {
    const g = groupe(0, 0, 0, corps), devant = PC / 2
    if (sorte === 'echarpe') {
      boite(LC + 0.07, 0.12, PC + 0.07, hex, 0, 0.2, 0, g, 0.045)
      const p = boite(0.15, 0.2, 0.055, nuance(hex, -0.12), 0.2, 0.05, devant + 0.04, g, 0.022); p.rotation.z = 0.08
    } else if (sorte === 'lunettes') {
      const t = 0.185, e = 0.024
      for (const s of [-1, 1]) {
        const v = groupe(s * 0.135, 0.495, devant + 0.035, g)
        for (const y of [-1, 1]) boite(t + e, e, e, '#3b3431', 0, y * t / 2 - e / 2, 0, v, 0.009)
        for (const x of [-1, 1]) boite(e, t, e, '#3b3431', x * t / 2, -t / 2, 0, v, 0.009)
        boite(e, e, 0.3, '#3b3431', s * 0.25, 0.53, 0.14, g, 0.009)
      }
      boite(0.09, e, e, '#3b3431', 0, 0.5, devant + 0.035, g, 0.009)
    } else if (sorte === 'bonnet') {
      boite(LC * 0.9, 0.2, PC * 0.92, hex, 0, HAUT - 0.02, 0, g, 0.095)
      boite(LC + 0.05, 0.1, PC + 0.05, nuance(hex, 0.25), 0, HAUT - 0.07, 0, g, 0.045)
    } else if (sorte === 'casque') {
      const x = LC / 2 + 0.035
      boite(LC + 0.15, 0.05, 0.11, '#3b3a45', 0, HAUT + 0.02, 0, g, 0.024)
      for (const s of [-1, 1]) { boite(0.045, 0.2, 0.11, '#3b3a45', s * (x + 0.015), HAUT - 0.16, 0, g, 0.02); boite(0.1, 0.19, 0.2, hex, s * (x + 0.01), HAUT - 0.25, 0, g, 0.045) }
      const m = boite(0.02, 0.02, 0.3, '#3b3a45', -x - 0.02, 0.44, 0.15, g, 0.008); m.rotation.x = 0.35
      boite(0.06, 0.045, 0.045, '#3b3a45', -x + 0.02, 0.37, devant + 0.03, g, 0.02)
    } else if (sorte === 'cravate') {
      boite(0.105, 0.065, 0.045, nuance(hex, 0.12), 0, 0.3, devant + 0.012, g, 0.018)
      boite(0.085, 0.15, 0.03, hex, 0, 0.165, devant + 0.012, g, 0.012)
      const l = boite(0.075, 0.075, 0.03, hex, 0, 0.133, devant + 0.012, g, 0.012); l.rotation.z = Math.PI / 4
    } else if (sorte === 'crayon') {
      const c = groupe(LC / 2 + 0.03, 0.62, 0.02, g); c.rotation.x = Math.PI / 2 + 0.14
      cyl(0.026, 0.026, 0.4, '#e2a93f', 0, -0.2, 0, c); cyl(0.004, 0.026, 0.06, '#f0dcb8', 0, 0.2, 0, c); cyl(0.028, 0.028, 0.04, '#c4c0c8', 0, -0.23, 0, c); cyl(0.026, 0.026, 0.04, '#cf6f66', 0, -0.265, 0, c)
    }
    return g
  }
  // la couleur de ce qu'il porte tranche avec la sienne
  const CONTRASTE = { ocre: '#3f6478', olive: '#b9594c', cerise: '#e0b25e', prune: '#d99a45', bleu: '#d0704c', sarcelle: '#d98a4a', rose: '#4c6a94', craie: '#b9594c' }

  /** Un collègue. `guide` = Clawd : la couleur d'origine, et un badge. */
  function creer(allure, { guide = false } = {}) {
    const hex = guide ? '#cc7257' : (window.Jeu.TEINTES[allure.teinte] || window.Jeu.TEINTES.ocre)
    const sombre = nuance(hex, -0.17), clair = nuance(hex, 0.13)
    const g = new T.Group()
    const ombre = ombrePied(1.35, 1.05, 0, 0, g, 0.46, 0.015)
    const pattes = [-0.27, -0.095, 0.095, 0.27].map(x => { const p = groupe(x, PATTE + 0.03, 0, g); boite(0.125, PATTE + 0.03, 0.17, sombre, 0, -PATTE - 0.03, 0, p, 0.03); return p })
    const corps = groupe(0, 0, 0, g)
    boite(LC, HC, PC, hex, 0, PATTE, 0, corps, 0.055)
    boite(LC - 0.012, 0.03, PC - 0.012, clair, 0, HAUT - 0.022, 0, corps, 0.014)
    const bras = [-1, 1].map(s => { const b = groupe(s * (LC / 2 + 0.055), 0.52, 0, corps); boite(0.125, 0.27, 0.17, sombre, 0, -0.25, 0, b, 0.035); return b })
    // les yeux : deux carrés d'encre, rien de plus
    const visage = groupe(0, 0.5, PC / 2 + 0.002, corps)
    const yeux = [-1, 1].map(s => { const o = groupe(s * 0.135, 0, 0, visage); boite(0.105, 0.13, 0.02, ENCRE, 0, -0.065, 0, o, 0.009, { rugueux: 0.5 }).castShadow = false; return o })
    if (guide) { // Clawd : juste un badge, comme quelqu'un qui connaît tout le monde
      boite(0.035, 0.05, 0.02, '#8b8592', 0.21, 0.335, PC / 2 + 0.008, corps, 0.007)
      boite(0.17, 0.12, 0.024, '#fbf3e4', 0.21, 0.225, PC / 2 + 0.008, corps, 0.014)
      boite(0.05, 0.06, 0.01, hex, 0.165, 0.255, PC / 2 + 0.022, corps, 0.006); boite(0.06, 0.013, 0.01, '#8b8592', 0.24, 0.29, PC / 2 + 0.022, corps, 0.004); boite(0.06, 0.013, 0.01, '#8b8592', 0.24, 0.262, PC / 2 + 0.022, corps, 0.004)
    } else accessoire(allure.accessoire, corps, CONTRASTE[allure.teinte] || CONTRASTE.ocre)

    // au-dessus de lui : trois petits carrés quand il réfléchit, une enveloppe quand il a répondu
    const pense = groupe(0, HAUT + 0.3, 0, g); pense.visible = false
    const carres = [-1, 0, 1].map(i => boite(0.075, 0.075, 0.075, matiere('#fff4dc', { lueur: 0.7 }), i * 0.14, -0.037, 0, pense, 0.018)); carres.forEach(c => { c.castShadow = false })
    const enveloppe = groupe(0, 1.22, 0, g); enveloppe.visible = false
    boite(0.36, 0.25, 0.035, '#fff6e6', 0, -0.12, 0, enveloppe, 0.015, { lueur: 0.35 })
    for (const s of [-1, 1]) { const t = boite(0.215, 0.014, 0.012, '#d9b98d', s * 0.085, 0.035, 0.02, enveloppe, 0.005); t.rotation.z = s * 0.62 }
    boule(0.036, '#c9594c', 0, -0.015, 0.024, enveloppe).scale.z = 0.5
    const lueurLettre = lueur('#ffd58a', 1.1, 0.5, enveloppe, 0, 0, -0.05)

    // une grosse zone invisible : plus facile à toucher
    const cible = new T.Mesh(O.garder('cible', () => new T.BoxGeometry(1.1, 1.05, 0.8)), new T.MeshBasicMaterial({ visible: false }))
    cible.position.y = 0.52; g.add(cible)

    const etat = { travaille: false, saut: 0, phase: Math.random() * 9, clin: 1 + Math.random() * 4, marche: 0, dort: false, repos: 0, penche: 0, leve: false }
    if (guide) g.scale.setScalar(1.1)

    function animer(t, dt) {
      const e = etat
      // sauter, marcher, respirer. Un bloc ne s'étire presque pas : il se pose.
      e.saut = Math.max(0, e.saut - dt * 1.9)
      const s = e.saut > 0 ? Math.abs(Math.sin((1 - e.saut) * Math.PI * 2)) * e.saut : 0
      e.repos = melange(e.repos, e.dort ? 1 : 0, Math.min(1, dt * 3))
      const souffle = Math.sin(t * (e.dort ? 1.1 : 1.9) + e.phase) * 0.008
      corps.position.y = s * 0.26 + e.marche * Math.abs(Math.sin(t * 10 + e.phase)) * 0.035 - e.repos * (PATTE - 0.04) + souffle
      corps.rotation.z = e.marche * Math.sin(t * 10 + e.phase) * 0.035
      corps.rotation.x = melange(corps.rotation.x, e.penche, Math.min(1, dt * 5))
      ombre.material.opacity = 0.46 * (1 - s * 0.6)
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
      visage.position.x = melange(visage.position.x, e.dort || e.travaille ? 0 : Math.abs(r) > 0.45 ? Math.sign(r) * 0.045 : 0, Math.min(1, dt * 9))
      visage.position.y = melange(visage.position.y, e.travaille ? 0.475 : 0.5, Math.min(1, dt * 6))
      pense.visible = e.travaille
      if (e.travaille) carres.forEach((c, i) => { const k = Math.max(0, Math.sin(t * 4.2 - i * 0.9)); c.position.y = k * 0.07; c.scale.setScalar(0.72 + k * 0.42) })
      if (enveloppe.visible) { enveloppe.position.y = 1.22 + Math.sin(t * 2.2 + e.phase) * 0.045; enveloppe.rotation.y = Math.sin(t * 1.1) * 0.3; lueurLettre.material.opacity = 0.35 + Math.sin(t * 2.2) * 0.15 }
    }
    return { g, corps, cible, etat, animer, enveloppe,
      sauter() { etat.saut = 1 },
      travailler(oui) { etat.travaille = oui; etat.penche = oui ? 0.07 : 0; if (oui) etat.dort = false },
      courrier(oui) { enveloppe.visible = oui; etat.leve = oui } }
  }
  window.Collegues = { creer }
})()
