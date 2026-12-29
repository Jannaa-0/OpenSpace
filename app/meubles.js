// OpenSpace 3 — l'intérieur : le foyer de Mèche, et ce qui meuble chaque pièce.
// Chaque fonction reçoit le groupe de la pièce ; l'origine est au centre du sol.
;(function () {
  'use strict'
  const T = window.THREE, O = window.Outils
  const { matiere, maille, boite, cyl, boule, groupe, geoTour, geoBoule, geoCyl, geoTore, geoBoite, lueur, ombrePied, hasard } = O
  const L = 5.4, H = 3.1, P = 4 // une pièce : largeur, hauteur, profondeur
  const FOND = -P / 2 + 0.06
  const LIVRES = ['#c9685a', '#5f8a8b', '#e2b25c', '#7a6fa0', '#8fae86', '#d99a7c', '#4f6f8f', '#f0dfc2']

  function livres(parent, x, y, z, n, graine, haut = 0.34) {
    const r = hasard(graine)
    let cx = x
    for (let i = 0; i < n; i++) {
      const e = 0.06 + r() * 0.045, h = haut * (0.72 + r() * 0.28)
      const b = boite(e, h, 0.24, LIVRES[Math.floor(r() * LIVRES.length)], cx + e / 2, y, z, parent, 0.012)
      if (i === n - 1 && r() > 0.4) { b.rotation.z = -0.22; b.position.x += 0.04 }
      cx += e + 0.008
    }
  }
  function plante(parent, x, z, taille = 1, pot = '#c9795f', y = 0) {
    const g = groupe(x, y, z, parent); g.scale.setScalar(taille)
    if (!y) ombrePied(0.9, 0.9, 0, 0, g, 0.35)
    maille(geoTour([[0, 0], [0.15, 0.01], [0.2, 0.3], [0.21, 0.34], [0.17, 0.33], [0, 0.31]]), matiere(pot), 0, 0, 0, g)
    const r = hasard('plante' + x + z)
    const feuilles = groupe(0, 0.32, 0, g); feuilles.userData.balance = 0.03 + r() * 0.02
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, q = groupe(0, 0, 0, feuilles); q.rotation.set(0, a, 0)
      const f = maille(geoBoule(0.1, 12), matiere(i % 3 ? '#6f9a72' : '#8bb381'), 0.13 + r() * 0.09, 0.2 + r() * 0.34, 0, q)
      f.scale.set(0.75, 2.1, 0.35); f.rotation.z = -0.5 - r() * 0.4
    }
    return g
  }
  function tapis(parent, hex, x, z, l, p) {
    const m = maille(geoCyl(0.5, 0.5, 0.03, 48), matiere(hex), x, 0.018, z, parent, false); m.scale.set(l, 1, p)
    const m2 = maille(geoCyl(0.5, 0.5, 0.03, 48), matiere('#fbeedb'), x, 0.022, z, parent, false); m2.scale.set(l * 0.86, 1, p * 0.86)
    const m3 = maille(geoCyl(0.5, 0.5, 0.03, 48), matiere(hex), x, 0.026, z, parent, false); m3.scale.set(l * 0.79, 1, p * 0.79)
  }
  function cadre(parent, x, y, l, h, bois, dessiner) {
    const g = groupe(x, y, FOND, parent)
    boite(l, h, 0.05, bois, 0, -h / 2, 0.02, g, 0.02)
    const m = maille(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), O.eclairer(new T.MeshStandardMaterial({ map: O.toile(Math.round(l * 260), Math.round(h * 260), dessiner), roughness: 1 })), 0, 0, 0.05, g, false)
    m.scale.set(l - 0.09, h - 0.09, 1)
    return g
  }
  const paysage = graine => (x, l, h) => {
    const r = hasard(graine)
    const c = [['#f5d9b0', '#e2a58b', '#7f9c93', '#5c7d80'], ['#cfe0e4', '#a9c0b4', '#6f9a82', '#4d7568'], ['#474c78', '#6b6a98', '#3d4368', '#2f3354']][Math.floor(r() * 3)]
    x.fillStyle = c[0]; x.fillRect(0, 0, l, h)
    x.fillStyle = '#fff3d6'; x.beginPath(); x.arc(l * (0.3 + r() * 0.4), h * 0.34, h * 0.12, 0, 7); x.fill()
    for (let i = 1; i < 4; i++) { x.fillStyle = c[i]; x.beginPath(); x.moveTo(0, h); for (let k = 0; k <= 12; k++) x.lineTo(k * l / 12, h * (0.4 + i * 0.15) + Math.sin(k * 0.7 + i * 2 + r() * 0.3) * h * 0.06); x.lineTo(l, h); x.fill() }
  }

  /** La fenêtre : derrière la vitre, on voit le ciel de l'heure qu'il est. */
  function fenetre(parent, x, y, bois, ciel, l = 1.05, h = 1.15) {
    const g = groupe(x, y, FOND, parent)
    boite(l + 0.16, h + 0.16, 0.08, bois, 0, -h / 2 - 0.08, 0, g, 0.04)
    const v = maille(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), ciel, 0, 0, 0.045, g, false); v.scale.set(l, h, 1); v.receiveShadow = false
    boite(0.045, h, 0.05, bois, 0, -h / 2, 0.04, g, 0.015); boite(l, 0.045, 0.05, bois, 0, -0.02, 0.04, g, 0.015)
    boite(l + 0.5, 0.07, 0.34, bois, 0, -h / 2 - 0.2, 0.13, g, 0.03)
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const r = maille(geoCyl(0.07, 0.085, 1, 12), matiere('#f7e8d2'), s * (l / 2 + 0.16 - i * 0.07), 0.02, 0.11 + (i % 2) * 0.03, g); r.scale.y = h + 0.24 }
    const t = maille(geoCyl(0.022, 0.022, 1, 10), matiere('#c99a56'), 0, h / 2 + 0.17, 0.12, g); t.rotation.z = Math.PI / 2; t.scale.y = l + 0.72
    return g
  }
  /** La suspension : c'est elle qui « éclaire » la pièce. */
  function suspension(parent, x, z, hex) {
    const g = groupe(x, H, z, parent); g.userData.balance = 0.018
    cyl(0.012, 0.012, 0.55, '#6b4b3c', 0, -0.55, 0, g)
    maille(geoTour([[0.05, 0.24], [0.13, 0.22], [0.28, 0.06], [0.32, 0]]), matiere(hex, { double: true }), 0, -0.78, 0, g)
    const a = boule(0.085, '#ffe7ae', 0, -0.76, 0, g, { lueur: 1.6 }); a.castShadow = false
    lueur('#ffc270', 1.9, 0.34, g, 0, -0.78, 0)
    return g
  }

  // ---- Le foyer ----
  function foyer(g, ciel, refs) {
    const bois = '#8d5f45'
    tapis(g, '#c9705a', 0.35, 0.45, 2.7, 1.8)
    // le poêle : un ventre rond en fonte, et le feu derrière la vitre
    const p = groupe(-1.75, 0, -1.02, g)
    ombrePied(2, 1.7, 0, 0.05, p, 0.5)
    boite(1.42, 0.07, 1.12, '#b9a48f', 0, 0, 0.05, p, 0.03)
    for (const x of [-0.38, 0.38]) for (const z of [-0.26, 0.26]) cyl(0.05, 0.035, 0.18, '#3b3a45', x, 0.06, z, p)
    maille(geoTour([[0, 0], [0.42, 0.01], [0.52, 0.16], [0.54, 0.48], [0.48, 0.8], [0.36, 0.92], [0, 0.94]], 30, 34), matiere('#454452', { rugueux: 0.55 }), 0, 0.22, 0, p)
    cyl(0.46, 0.46, 0.07, '#54535f', 0, 1.13, 0, p, { rugueux: 0.5 })
    maille(geoCyl(0.115, 0.115, 1.95, 18), matiere('#454452', { rugueux: 0.55 }), 0, 2.15, -0.12, p)
    maille(geoTore(0.13, 0.022), matiere('#c99a56'), 0, 1.75, -0.12, p).rotation.x = Math.PI / 2
    const porte = groupe(0, 0.68, 0.52, p)
    boite(0.66, 0.54, 0.12, '#54535f', 0, -0.27, 0, porte, 0.1, { rugueux: 0.5 })
    const vitre = new T.Mesh(geoBoite(0.5, 0.38, 0.06, 0.08), new T.MeshBasicMaterial({ color: O.couleur('#ff9a3f'), toneMapped: false })); vitre.position.z = 0.045; porte.add(vitre); refs.vitre = vitre.material
    refs.flammes = [-0.13, 0, 0.13].map((x, i) => {
      const f = new T.Mesh(geoTour([[0, 0], [0.07, 0.02], [0.1, 0.09], [0.06, 0.2], [0, 0.32]], 16, 14), new T.MeshBasicMaterial({ color: O.couleur(i === 1 ? '#fff0a8' : '#ffd05a'), toneMapped: false }))
      f.position.set(x, -0.16, 0.072); f.scale.set(1, 1, 0.14); porte.add(f); return f
    })
    for (const x of [-0.17, 0.17]) boite(0.022, 0.38, 0.02, '#3b3a45', x, -0.19, 0.085, porte, 0.008)
    boule(0.035, '#e0b35c', 0.29, 0, 0.09, porte)
    refs.halo = lueur('#ff9440', 2.9, 0.42, p, 0, 0.66, 0.75)
    refs.feu = new T.PointLight(0xff9145, 1.2, 6.5, 2); refs.feu.position.set(0, 0.85, 1.15); p.add(refs.feu)
    // la bouilloire
    const k = groupe(0.12, 1.2, 0.05, p)
    maille(geoTour([[0, 0], [0.17, 0.01], [0.19, 0.1], [0.12, 0.22], [0, 0.24]]), matiere('#6f9fa3', { rugueux: 0.5 }), 0, 0, 0, k)
    boule(0.03, '#e0b35c', 0, 0.26, 0, k); const bec = cyl(0.022, 0.04, 0.16, '#6f9fa3', 0.2, 0.08, 0, k); bec.rotation.z = -0.8
    maille(geoTore(0.12, 0.015, Math.PI), matiere('#5b4636'), 0, 0.2, 0, k)
    refs.vapeur = groupe(0.28, 0.24, 0, k)
    refs.stere = groupe(-0.72, 0, -1.42, g) // les bûches (posées par monde.js)
    // l'étagère aux souvenirs
    const e = groupe(1.55, 0, FOND, g)
    refs.etagere = e
    boite(2.0, 0.07, 0.34, bois, 0, 1.12, 0.14, e, 0.025); boite(2.0, 0.07, 0.34, bois, 0, 1.68, 0.14, e, 0.025); boite(2.0, 0.07, 0.34, bois, 0, 2.24, 0.14, e, 0.025)
    for (const x of [-1, 1]) boite(0.08, 1.62, 0.34, bois, x * 0.99, 1.0, 0.14, e, 0.03)
    // le buffet, et la radio qui joue la musique
    boite(1.9, 0.72, 0.5, '#a3714f', 1.55, 0.08, -1.62, g, 0.07); ombrePied(2.5, 1.1, 1.55, -1.55, g, 0.5)
    for (const x of [-0.46, 0.46]) { boite(0.86, 0.54, 0.03, '#b98560', 1.55 + x, 0.17, -1.37, g, 0.04); boule(0.026, '#e0b35c', 1.55 + x * 0.25, 0.46, -1.34, g) }
    const r = groupe(2.12, 0.8, -1.55, g); refs.radio = r
    boite(0.5, 0.3, 0.2, '#c9685a', 0, 0, 0, r, 0.07); boite(0.24, 0.2, 0.02, '#f0dfc2', -0.09, 0.05, 0.1, r, 0.03)
    const bt = maille(geoCyl(0.045, 0.045, 0.03, 16), matiere('#f0dfc2'), 0.14, 0.18, 0.11, r); bt.rotation.x = Math.PI / 2
    maille(geoTore(0.13, 0.013, Math.PI), matiere('#5b4636'), 0, 0.28, 0, r)
    plante(g, 1.0, -1.6, 0.62, '#e2b25c', 0.8)
    // le fauteuil
    const f = groupe(1.72, 0, 0.32, g); f.rotation.y = -0.72
    ombrePied(1.7, 1.6, 0, 0, f, 0.45)
    boite(1.02, 0.34, 0.92, '#5f8a8b', 0, 0.12, 0, f, 0.13); boite(1.02, 0.95, 0.28, '#5f8a8b', 0, 0.22, -0.38, f, 0.13)
    for (const s of [-1, 1]) boite(0.24, 0.6, 0.9, '#54798a', s * 0.52, 0.12, 0, f, 0.11)
    boite(0.7, 0.16, 0.66, '#7fa5a3', 0, 0.42, 0.06, f, 0.08)
    const c = boite(0.42, 0.42, 0.15, '#e2b25c', 0.14, 0.56, -0.2, f, 0.07); c.rotation.set(-0.25, 0.1, 0.2)
    fenetre(g, -0.25, 1.75, bois, ciel, 0.95, 1.05)
    suspension(g, 0.3, 0.1, '#e2b25c')
  }

  // ---- Les pièces des chantiers ----
  const DECORS = {
    etudes(g, a) {
      const b = groupe(-2.28, 0, -1.55, g); ombrePied(1.2, 1.1, 0.05, 0.05, b, 0.5)
      boite(0.78, 2.3, 0.42, a.bois, 0, 0, 0, b, 0.05)
      for (let i = 0; i < 4; i++) { boite(0.66, 0.46, 0.05, '#4f3930', 0, 0.12 + i * 0.54, 0.2, b, 0.02); livres(b, -0.3, 0.13 + i * 0.54, 0.16, i === 2 ? 4 : 7, 'etudes' + i, 0.36) }
      const q = groupe(0.24, 1.2, 0.2, b); boule(0.1, '#7fa9b8', 0, 0.16, 0, q); maille(geoTore(0.125, 0.01), matiere('#e0b35c'), 0, 0.16, 0, q)
      cadre(g, 1.75, 2.0, 1.25, 0.82, a.bois, (x, l, h) => {
        x.fillStyle = '#41584f'; x.fillRect(0, 0, l, h); x.strokeStyle = 'rgba(255,250,235,.8)'; x.lineWidth = 4; x.lineCap = 'round'
        x.beginPath(); x.moveTo(40, h - 40); x.lineTo(40, 34); x.moveTo(40, h - 40); x.lineTo(l * 0.52, h - 40); x.stroke()
        x.beginPath(); for (let i = 0; i <= 30; i++) x.lineTo(44 + i * 4.2, h - 44 - Math.pow(i / 30, 2) * (h - 95)); x.stroke()
        x.beginPath(); x.arc(l * 0.78, h * 0.42, 34, 0, 7); x.moveTo(l * 0.78, h * 0.42); x.lineTo(l * 0.78 + 26, h * 0.42 - 20); x.stroke()
        x.lineWidth = 3; x.beginPath(); x.moveTo(l * 0.64, h - 52); x.lineTo(l * 0.92, h - 52); x.moveTo(l * 0.64, h - 34); x.lineTo(l * 0.82, h - 34); x.stroke()
      })
    },
    travail(g, a) {
      const b = groupe(-2.2, 0, -1.55, g); ombrePied(1.3, 1.1, 0, 0.05, b, 0.5)
      boite(0.92, 1.15, 0.5, a.bois, 0, 0, 0, b, 0.05)
      for (let i = 0; i < 3; i++) { boite(0.8, 0.3, 0.04, '#c89a74', 0, 0.08 + i * 0.35, 0.25, b, 0.03); boite(0.2, 0.045, 0.03, '#e0b35c', 0, 0.2 + i * 0.35, 0.28, b, 0.015) }
      livres(b, -0.36, 1.15, 0, 5, 'travail', 0.34); plante(b, 0.25, 0, 0.55, '#f0dfc2', 1.15)
      cadre(g, 1.75, 2.0, 1.25, 0.86, a.bois, (x, l, h) => {
        x.fillStyle = '#d6ab7d'; x.fillRect(0, 0, l, h)
        const c = ['#fff6e2', '#f3c98a', '#e8a99b', '#b7d0cd', '#fff6e2', '#cbd8b4']
        c.forEach((k, i) => { x.save(); x.translate(l * (0.2 + (i % 3) * 0.3), h * (0.3 + Math.floor(i / 3) * 0.42)); x.rotate((i * 1.7 % 1 - 0.5) * 0.24); x.fillStyle = k; x.fillRect(-36, -30, 72, 60); x.fillStyle = 'rgba(60,40,50,.35)'; for (let j = 0; j < 3; j++) x.fillRect(-24, -12 + j * 13, 46 - j * 9, 4); x.fillStyle = '#c9594c'; x.beginPath(); x.arc(0, -25, 6, 0, 7); x.fill(); x.restore() })
      })
    },
    perso(g, a) {
      const c = groupe(-2.1, 0, -1.3, g); c.rotation.y = 0.42; ombrePied(1.4, 1.2, 0, 0, c, 0.42)
      for (const s of [-1, 1]) { const p = cyl(0.03, 0.035, 1.75, a.bois, s * 0.27, 0, 0.06, c); p.rotation.z = s * 0.13 }
      const p = cyl(0.03, 0.035, 1.7, a.bois, 0, 0, -0.26, c); p.rotation.x = 0.24
      boite(0.8, 0.06, 0.16, a.bois, 0, 0.62, 0.12, c, 0.02)
      const t = maille(geoBoite(0.86, 0.7, 0.05, 0.02), matiere('#fff6e6'), 0, 1.06, 0.12, c); t.rotation.x = -0.09
      const d = maille(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), O.eclairer(new T.MeshStandardMaterial({ map: O.toile(256, 200, paysage('toile4')), roughness: 1 })), 0, 1.06, 0.152, c, false); d.scale.set(0.76, 0.6, 1); d.rotation.x = -0.09
      for (let i = 0; i < 3; i++) cyl(0.055, 0.05, 0.12, ['#c9685a', '#e2b25c', '#5f8a8b'][i], 0.45 + (i % 2) * 0.13, 0, 0.32 + i * 0.12, c)
      const e = groupe(1.75, 1.75, FOND, g); boite(1.35, 0.06, 0.26, a.bois, 0, 0, 0.12, e, 0.02)
      plante(e, -0.42, 0.13, 0.5, '#5f8a8b', 0.06); plante(e, 0.05, 0.13, 0.42, '#e2b25c', 0.06); livres(e, 0.28, 0.06, 0.12, 4, 'perso', 0.3)
    },
    emploi(g, a) {
      const v = groupe(-2.15, 0, -1.4, g); v.rotation.y = 0.3; ombrePied(1.4, 1, 0, 0, v, 0.45)
      boite(0.92, 0.6, 0.36, '#b9694f', 0, 0.02, 0, v, 0.08); for (const x of [-0.27, 0.27]) boite(0.07, 0.62, 0.38, '#7c4a3a', x, 0.01, 0, v, 0.02)
      maille(geoTore(0.12, 0.022, Math.PI), matiere('#7c4a3a'), 0, 0.62, 0, v)
      boite(0.66, 0.4, 0.3, '#5f8a8b', 0.06, 0.64, 0, v, 0.07)
      cadre(g, 1.75, 2.0, 1.4, 0.9, a.bois, (x, l, h) => {
        x.fillStyle = '#cfe0de'; x.fillRect(0, 0, l, h); x.fillStyle = '#eddcb4'
        for (const [cx, cy, r] of [[0.24, 0.4, 62], [0.35, 0.62, 48], [0.66, 0.36, 72], [0.8, 0.58, 52]]) { x.beginPath(); x.ellipse(l * cx, h * cy, r, r * 0.62, 0.4, 0, 7); x.fill() }
        x.strokeStyle = '#c9594c'; x.lineWidth = 5; x.setLineDash([12, 11]); x.beginPath(); x.moveTo(l * 0.26, h * 0.45); x.quadraticCurveTo(l * 0.5, h * 0.02, l * 0.73, h * 0.42); x.stroke()
        x.setLineDash([]); x.fillStyle = '#c9594c'; x.beginPath(); x.arc(l * 0.73, h * 0.42, 10, 0, 7); x.fill()
      })
    },
    autre(g, a) {
      const t = groupe(-2.05, 0, -1.2, g); ombrePied(1.3, 1.3, 0, 0, t, 0.42)
      for (let i = 0; i < 3; i++) { const s = groupe(0, 1.0, 0, t); s.rotation.y = i * 2.094 + 0.5; const j = cyl(0.028, 0.035, 1.1, a.bois, 0.22, -1.02, 0, s); j.rotation.z = 0.36 }
      const l = groupe(0, 1.08, 0, t); l.rotation.set(-0.5, 0.65, 0)
      const c = maille(geoCyl(0.12, 0.09, 0.95, 20), matiere('#54798a', { rugueux: 0.5 }), 0, 0, 0, l); c.rotation.x = Math.PI / 2
      for (const z of [-0.46, 0.46]) maille(geoTore(z > 0 ? 0.12 : 0.095, 0.022), matiere('#e0b35c'), 0, 0, z, l)
      cadre(g, 1.35, 2.0, 0.72, 0.9, a.bois, paysage('autre1')); cadre(g, 2.15, 2.12, 0.5, 0.6, a.bois, paysage('b'))
    },
  }

  /** Un poste de travail : bas et rond, à la taille d'un Lumignon. */
  function bureau(parent, x, z, bois, graine) {
    const g = groupe(x, 0, z, parent), r = hasard(graine)
    ombrePied(1.5, 0.95, 0, 0, g, 0.5)
    boite(1.08, 0.07, 0.54, bois, 0, 0.36, 0, g, 0.035)
    for (const s of [-1, 1]) boite(0.09, 0.37, 0.44, bois, s * 0.43, 0, 0, g, 0.04)
    const f = boite(0.27, 0.012, 0.34, '#fff8ea', -0.05, 0.432, 0.02, g, 0.005); f.rotation.y = 0.12
    if (r() > 0.5) { for (let i = 0; i < 3; i++) boite(0.25 - i * 0.02, 0.05, 0.19, LIVRES[Math.floor(r() * 8)], 0.36, 0.43 + i * 0.05, 0.02, g, 0.012).rotation.y = (r() - 0.5) * 0.5 } else {
      cyl(0.055, 0.045, 0.1, LIVRES[Math.floor(r() * 7)], 0.38, 0.43, 0.05, g); for (let i = 0; i < 3; i++) { const c = cyl(0.01, 0.01, 0.17, LIVRES[i], 0.37 + i * 0.018, 0.47, 0.05, g); c.rotation.z = (i - 1) * -0.2 }
    }
    const l = groupe(-0.42, 0.43, 0, g)
    cyl(0.07, 0.08, 0.03, '#e0b35c', 0, 0, 0, l); cyl(0.013, 0.013, 0.24, '#e0b35c', 0, 0.02, 0, l)
    maille(geoTour([[0.04, 0.13], [0.07, 0.12], [0.13, 0]]), matiere('#f4dcae', { double: true, lueur: 0.6 }), 0, 0.2, 0, l)
    // un tabouret, pour dépasser du bureau
    cyl(0.27, 0.24, 0.2, bois, 0, 0, -0.52, g); cyl(0.29, 0.29, 0.06, '#e6c98f', 0, 0.2, -0.52, g)
    const h = lueur('#ffcb78', 0.95, 0.16, l, 0, 0.26, 0.05)
    return { g, halo: h }
  }

  function piece(g, cle, a, ciel) {
    tapis(g, a.tapis, 0, 0.75, 3.5, 1.7)
    ;(DECORS[cle] || DECORS.autre)(g, a)
    fenetre(g, -0.35, 1.8, a.bois, ciel)
    suspension(g, 0.35, 0.2, a.tapis)
    plante(g, 2.28, -1.5, 1.05, '#d98f6e')
  }

  // ---- Les douze souvenirs, en tout petit ----
  const OBJETS = {
    allumette(g) { const b = cyl(0.018, 0.018, 0.3, '#e9cf9f', 0, 0.02, 0, g); b.rotation.z = 0.25; boule(0.035, '#c9594c', -0.06, 0.31, 0, g); boite(0.24, 0.07, 0.15, '#5f8a8b', 0.05, 0, 0, g, 0.015) },
    enveloppe(g) { const e = boite(0.32, 0.22, 0.03, '#fff3dd', 0, 0, 0, g, 0.012); e.rotation.x = -0.16; boule(0.032, '#c9594c', 0, 0.12, 0.03, g) },
    boussole(g) { const b = maille(geoCyl(0.13, 0.13, 0.05, 26), matiere('#e0b35c', { rugueux: 0.4 }), 0, 0.14, 0, g); b.rotation.x = Math.PI / 2 - 0.2; const c = maille(geoCyl(0.105, 0.105, 0.052, 26), matiere('#fff3dd'), 0, 0.142, 0.004, g); c.rotation.x = Math.PI / 2 - 0.2; const n = boite(0.022, 0.16, 0.012, '#c9594c', 0, 0.06, 0.036, g, 0.005); n.rotation.z = 0.6 },
    loupe(g) { const t = maille(geoTore(0.1, 0.018), matiere('#e0b35c', { rugueux: 0.4 }), 0, 0.2, 0, g); t.rotation.x = -0.1; maille(geoCyl(0.095, 0.095, 0.01, 24), matiere('#cfe6ea', { opacite: 0.55 }), 0, 0.2, 0, g).rotation.x = Math.PI / 2; const m = cyl(0.02, 0.024, 0.14, '#7c4a3a', 0.1, 0, 0, g); m.rotation.z = 0.7 },
    theiere(g) { maille(geoTour([[0, 0], [0.1, 0.01], [0.135, 0.09], [0.1, 0.18], [0, 0.2]]), matiere('#e8a99b', { rugueux: 0.5 }), 0, 0, 0, g); boule(0.02, '#fff3dd', 0, 0.215, 0, g); const b = cyl(0.014, 0.03, 0.12, '#e8a99b', 0.15, 0.05, 0, g); b.rotation.z = -0.8; maille(geoTore(0.055, 0.013), matiere('#e8a99b'), -0.14, 0.1, 0, g) },
    gomme(g) { const a = boite(0.22, 0.1, 0.12, '#f1a7a0', 0.03, 0, 0, g, 0.035); a.rotation.y = 0.35; const b = boite(0.12, 0.108, 0.128, '#54798a', -0.035, 0, 0.025, g, 0.02); b.rotation.y = 0.35 },
    balance(g) { cyl(0.08, 0.09, 0.03, '#e0b35c', 0, 0, 0, g); cyl(0.012, 0.012, 0.28, '#e0b35c', 0, 0.02, 0, g); const f = boite(0.3, 0.016, 0.016, '#e0b35c', 0, 0.28, 0, g, 0.007); f.rotation.z = 0.12; for (const s of [-1, 1]) maille(geoTour([[0, 0], [0.05, 0.012], [0.065, 0.035]]), matiere('#e0b35c', { double: true }), s * 0.14, 0.16 + s * 0.018, 0, g) },
    cadenas(g) { boite(0.19, 0.16, 0.08, '#e0b35c', 0, 0, 0, g, 0.03, { rugueux: 0.45 }); maille(geoTore(0.062, 0.018, Math.PI), matiere('#a9a7b3', { rugueux: 0.4 }), 0, 0.16, 0, g); boule(0.02, '#4a3a3a', 0, 0.09, 0.04, g) },
    lunettes(g) { for (const s of [-1, 1]) maille(geoTore(0.065, 0.013), matiere('#7c4a3a'), s * 0.085, 0.08, 0.05, g); boite(0.05, 0.014, 0.014, '#7c4a3a', 0, 0.08, 0.05, g, 0.006); for (const s of [-1, 1]) boite(0.012, 0.012, 0.16, '#7c4a3a', s * 0.15, 0.08, -0.03, g, 0.005) },
    panier(g) { maille(geoTour([[0, 0], [0.12, 0.005], [0.155, 0.12], [0.145, 0.125], [0, 0.03]]), matiere('#c99a63', { double: true }), 0, 0, 0, g); for (let i = 0; i < 3; i++) { const b = maille(geoCyl(0.032, 0.032, 0.22, 10), matiere('#8d5f45'), 0, 0.11 + (i === 2 ? 0.05 : 0), (i - 0.5) * 0.06 * (i < 2 ? 1 : 0), g); b.rotation.z = Math.PI / 2 } maille(geoTore(0.14, 0.012, Math.PI), matiere('#8d5f45'), 0, 0.1, 0, g) },
    sablier(g) { for (const y of [0, 0.25]) cyl(0.09, 0.09, 0.022, '#8d5f45', 0, y, 0, g); maille(geoTour([[0, 0], [0.07, 0.01], [0.06, 0.07], [0.012, 0.115], [0.06, 0.16], [0.07, 0.22], [0, 0.23]]), matiere('#e9f2f0', { opacite: 0.55 }), 0, 0.02, 0, g); maille(geoTour([[0, 0], [0.058, 0.004], [0.03, 0.05], [0, 0.07]]), matiere('#f0b445'), 0, 0.03, 0, g) },
    musique(g) { boite(0.26, 0.13, 0.18, '#7a6fa0', 0, 0, 0, g, 0.03); const c = boite(0.26, 0.02, 0.18, '#7a6fa0', 0, 0.16, -0.09, g, 0.01); c.rotation.x = -1.0; boule(0.032, '#fff3dd', 0, 0.17, 0.02, g); const m = maille(geoTore(0.03, 0.008), matiere('#e0b35c'), 0.15, 0.06, 0, g); m.rotation.y = Math.PI / 2 },
  }

  /** Une bûche, vue par le bout. */
  function buche(parent, x, y, z, i) {
    const g = groupe(x, y, z, parent); g.rotation.x = Math.PI / 2; g.rotation.z = 0
    maille(geoCyl(0.105, 0.105, 0.62, 16), matiere(i % 2 ? '#8d5f45' : '#7a5140'), 0, 0, 0, g)
    maille(geoCyl(0.086, 0.086, 0.63, 16), matiere('#e3bd8c'), 0, 0, 0, g); maille(geoCyl(0.045, 0.045, 0.634, 14), matiere('#d0a06d'), 0, 0, 0, g)
    return g
  }
  window.Meubles = { L, H, P, FOND, foyer, piece, bureau, OBJETS, buche, plante }
})()
