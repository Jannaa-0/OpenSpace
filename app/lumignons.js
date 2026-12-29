// OpenSpace 3 — les Lumignons : de petites créatures de cire, une mèche sur la
// tête. La flamme dit tout : une braise au repos, une grande flamme au travail.
;(function () {
  'use strict'
  const T = window.THREE, O = window.Outils
  const { matiere, maille, boite, boule, groupe, geoTour, geoBoule, geoCyl, geoTore, lueur, ombrePied, melange } = O

  const CORPS = [[0, 0], [0.27, 0.01], [0.35, 0.09], [0.365, 0.24], [0.335, 0.43], [0.27, 0.59], [0.16, 0.69], [0.06, 0.72], [0, 0.72]]
  const FLAMME = [[0, 0], [0.055, 0.02], [0.088, 0.085], [0.07, 0.17], [0.03, 0.27], [0, 0.35]]
  const ENCRE = '#33293a'

  function accessoire(sorte, corps, hex) {
    const g = groupe(0, 0, 0, corps)
    if (sorte === 'echarpe') {
      const t = maille(geoTore(0.325, 0.062), matiere(hex), 0, 0.2, 0, g); t.rotation.x = Math.PI / 2
      const p = boite(0.13, 0.22, 0.06, hex, 0.17, 0.0, 0.33, g, 0.03); p.rotation.z = 0.12
    } else if (sorte === 'lunettes') {
      for (const s of [-1, 1]) maille(geoTore(0.083, 0.013), matiere('#5b4636'), s * 0.115, 0.41, 0.345, g, false)
      boite(0.07, 0.018, 0.018, '#5b4636', 0, 0.405, 0.36, g, 0.008)
    } else if (sorte === 'bonnet') {
      const b = maille(geoTour([[0.3, 0], [0.29, 0.08], [0.21, 0.18], [0.09, 0.235], [0.035, 0.24]]), matiere(hex, { double: true }), 0, 0.525, -0.01, g)
      b.rotation.x = -0.1
      const r = maille(geoTore(0.288, 0.047), matiere('#f6ead6'), 0, 0.54, -0.01, g); r.rotation.x = Math.PI / 2 - 0.1
    } else if (sorte === 'fleur') {
      const f = groupe(0.2, 0.62, 0.14, g); f.rotation.set(0.5, 0.4, -0.5)
      for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; const p = boule(0.05, '#fff1e2', Math.cos(a) * 0.062, Math.sin(a) * 0.062, 0, f); p.scale.z = 0.45 }
      boule(0.036, '#f0b445', 0, 0, 0.02, f)
    } else if (sorte === 'noeud') {
      const n = groupe(0, 0.17, 0.36, g)
      for (const s of [-1, 1]) { const b = maille(geoTour([[0, 0], [0.052, 0.05], [0.075, 0.13], [0, 0.155]]), matiere(hex), 0, 0, 0, n); b.rotation.z = -s * Math.PI / 2; b.scale.z = 0.5 }
      boule(0.036, hex, 0, 0, 0.02, n)
    }
    return g
  }
  // la couleur de l'accessoire tranche avec la cire
  const CONTRASTE = { miel: '#b9594c', peche: '#4f7f86', rose: '#5a7fa0', lilas: '#e2a94f', ciel: '#c9685a', sauge: '#cf7a5c', menthe: '#d98f5a', lait: '#7d8fb5' }

  /** Un Lumignon. `mechant` n'existe pas ici. `guide` = Mèche. */
  function creer(allure, { guide = false } = {}) {
    const hex = guide ? '#f7ecd9' : (window.Jeu.TEINTES[allure.teinte] || window.Jeu.TEINTES.miel)
    const g = new T.Group()
    const ombre = ombrePied(1.05, 1.0, 0, 0, g, 0.42, 0.015)
    const corps = groupe(0, 0, 0, g)
    const cire = matiere(hex, { lueur: 0.13, rugueux: 0.55 })
    maille(geoTour(CORPS, 32, 36), cire, 0, 0.03, 0, corps)
    // une coulure de cire, pour qu'il soit vraiment une bougie
    const goutte = boule(0.055, '#ffffff', -0.255, 0.5, 0.15, corps); goutte.material = cire; goutte.scale.set(0.8, 1.7, 0.7)
    const goutte2 = boule(0.045, '#ffffff', 0.24, 0.55, -0.1, corps); goutte2.material = cire; goutte2.scale.set(0.8, 1.9, 0.7)
    const pieds = [-1, 1].map(s => { const p = boule(0.095, '#ffffff', s * 0.14, 0.045, 0.1, g); p.material = cire; p.scale.set(1, 0.55, 1.25); return p })
    const bras = [-1, 1].map(s => { const b = groupe(s * 0.34, 0.31, 0.04, corps); const m = boule(0.075, '#ffffff', s * 0.02, -0.05, 0, b); m.material = cire; m.scale.set(0.8, 1.35, 0.85); return b })
    const visage = groupe(0, 0, 0, corps)
    const yeux = [-1, 1].map(s => {
      const o = groupe(s * 0.115, 0.41, 0.318, visage); o.rotation.y = s * 0.3
      const n = maille(geoBoule(0.041, 16), matiere(ENCRE, { rugueux: 0.35 }), 0, 0, 0, o, false); n.scale.set(0.86, 1.25, 0.5)
      maille(geoBoule(0.013, 8), matiere('#ffffff', { lueur: 0.8 }), 0.012, 0.021, 0.018, o, false)
      return o
    })
    for (const s of [-1, 1]) { const j = maille(geoBoule(0.045, 14), matiere('#e8796b', { opacite: 0.42 }), s * 0.205, 0.335, 0.298, visage, false); j.scale.set(1.1, 0.68, 0.3); j.rotation.y = s * 0.6; j.renderOrder = 2 }
    const bouche = maille(geoTore(0.031, 0.0095, Math.PI), matiere(ENCRE), 0, 0.358, 0.362, visage, false); bouche.rotation.set(0.12, 0, Math.PI)
    // la mèche et la flamme
    const tete = groupe(0, 0.74, 0, corps)
    const meche = maille(geoCyl(0.013, 0.017, 0.085, 8), matiere('#4a3a3a'), 0, 0.03, 0, tete, false)
    const feu = groupe(0, 0.07, 0, tete)
    const orange = new T.Mesh(geoTour(FLAMME, 20, 18), new T.MeshBasicMaterial({ color: O.couleur('#ff9a3c'), transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false }))
    const jaune = new T.Mesh(geoTour(FLAMME, 20, 18), new T.MeshBasicMaterial({ color: O.couleur('#fff0b0'), transparent: true, toneMapped: false }))
    jaune.scale.set(0.58, 0.62, 0.58); jaune.position.y = 0.012; jaune.renderOrder = 3; orange.renderOrder = 2
    feu.add(orange, jaune)
    const rond = lueur('#ffb45e', 1.2, 0.35, tete, 0, 0.16, 0)
    if (guide) { // Mèche : un châle, et le petit bougeoir qu'elle ne quitte jamais
      const c = maille(geoTour([[0.37, 0], [0.4, 0.1], [0.355, 0.21], [0.29, 0.27]]), matiere('#54798a', { double: true }), 0, 0.02, 0, corps)
      c.scale.z = 1.02
      maille(geoTore(0.36, 0.028), matiere('#e5b75f'), 0, 0.045, 0, corps).rotation.x = Math.PI / 2
      boule(0.045, '#e5b75f', 0, 0.225, 0.345, corps)
    } else accessoire(allure.accessoire, corps, CONTRASTE[allure.teinte] || CONTRASTE.miel)
    // ce qu'il porte au-dessus de la tête : une réponse, ou un rêve
    const enveloppe = groupe(0, 1.42, 0, g); enveloppe.visible = false
    boite(0.36, 0.25, 0.035, '#fff6e6', 0, -0.12, 0, enveloppe, 0.015, { lueur: 0.35 })
    for (const s of [-1, 1]) { const t = boite(0.215, 0.014, 0.012, '#d9b98d', s * 0.085, 0.035, 0.02, enveloppe, 0.005); t.rotation.z = s * 0.62 }
    boule(0.036, '#c9594c', 0, -0.015, 0.024, enveloppe).scale.z = 0.5
    const lueurLettre = lueur('#ffd58a', 1.1, 0.5, enveloppe, 0, 0, -0.05)
    const reve = lueur('#c9d4ff', 0.001, 0, g, 0.3, 1.1, 0)

    // une grosse zone invisible : plus facile à toucher
    const cible = new T.Mesh(O.garder('cible', () => new T.CylinderGeometry(0.46, 0.46, 1.35, 10)), new T.MeshBasicMaterial({ visible: false }))
    cible.position.y = 0.66; g.add(cible)

    const etat = { ardeur: guide ? 0.62 : 0.2, but: guide ? 0.62 : 0.2, saut: 0, phase: Math.random() * 9, clin: 1 + Math.random() * 4, marche: 0, regard: 0, dort: false, penche: 0 }
    if (guide) g.scale.setScalar(1.16)

    function animer(t, dt) {
      const e = etat
      e.ardeur = melange(e.ardeur, e.but, Math.min(1, dt * 2.6))
      const f = 0.45 + e.ardeur * 0.95
      const v = 1 + Math.sin(t * 11 + e.phase) * 0.05 + Math.sin(t * 23.7 + e.phase * 3) * 0.045
      feu.scale.set(f * (2 - v), f * v * (1 + e.ardeur * 0.25), f * (2 - v))
      feu.rotation.z = Math.sin(t * 3.1 + e.phase) * 0.07 - e.marche * 0.18
      rond.material.opacity = 0.12 + e.ardeur * 0.5 * v; const r = 0.7 + e.ardeur * 1.7; rond.scale.set(r, r, 1)
      // respirer, sauter, marcher
      e.saut = Math.max(0, e.saut - dt * 1.7)
      const s = e.saut > 0 ? Math.abs(Math.sin((1 - e.saut) * Math.PI * 2)) * e.saut : 0
      const souffle = Math.sin(t * (e.dort ? 1.1 : 1.9) + e.phase) * (e.dort ? 0.035 : 0.018)
      corps.position.y = s * 0.34 + e.marche * Math.abs(Math.sin(t * 9 + e.phase)) * 0.055
      corps.scale.set(1 - souffle * 0.6 - s * 0.05, 1 + souffle + s * 0.1, 1 - souffle * 0.6 - s * 0.05)
      corps.rotation.z = e.marche * Math.sin(t * 9 + e.phase) * 0.07 + (e.dort ? 0.09 : 0)
      corps.rotation.x = melange(corps.rotation.x, e.penche, Math.min(1, dt * 5))
      ombre.material.opacity = 0.42 * (1 - s * 0.6)
      pieds.forEach((p, i) => { p.position.y = 0.045 + s * 0.3 + e.marche * Math.max(0, Math.sin(t * 9 + e.phase + i * Math.PI)) * 0.07; p.position.z = 0.1 + e.marche * Math.cos(t * 9 + e.phase + i * Math.PI) * 0.05 })
      bras.forEach((b, i) => {
        const c = i ? 1 : -1
        const ecrit = e.but > 0.9 ? 1 : 0
        b.rotation.x = melange(b.rotation.x, ecrit ? -1.15 + Math.sin(t * 9 + i * 2) * 0.16 : e.leve ? -2.5 : Math.sin(t * 1.9 + e.phase) * 0.06, Math.min(1, dt * 7))
        b.rotation.z = c * (0.12 + s * 1.5)
      })
      // cligner des yeux, regarder autour
      e.clin -= dt
      if (e.clin < -0.13) e.clin = 1.6 + Math.random() * 4.5
      const ouvert = e.dort ? 0.1 : e.clin < 0 ? 0.12 : 1
      yeux.forEach(o => { o.scale.y = melange(o.scale.y, ouvert, Math.min(1, dt * 26)) })
      visage.rotation.y = melange(visage.rotation.y, e.dort ? 0 : Math.sin(t * 0.43 + e.phase) * 0.16, Math.min(1, dt * 3))
      if (enveloppe.visible) { enveloppe.position.y = 1.42 + Math.sin(t * 2.2 + e.phase) * 0.055; enveloppe.rotation.y = Math.sin(t * 1.1) * 0.3; lueurLettre.material.opacity = 0.35 + Math.sin(t * 2.2) * 0.15 }
    }
    return { g, corps, cible, etat, animer, enveloppe, reve, feu,
      sauter() { etat.saut = 1 },
      travailler(oui) { etat.but = oui ? 1 : guide ? 0.62 : 0.2; etat.penche = oui ? 0.13 : 0; if (oui) etat.dort = false },
      courrier(oui) { enveloppe.visible = oui; etat.leve = oui } }
  }
  window.Lumignons = { creer }
})()
