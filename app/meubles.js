// OpenSpace 3 — l'intérieur : le coin café de Clawd, et ce qui meuble chaque zone.
// Chaque fonction reçoit le groupe de la zone ; l'origine est au centre du sol.
;(function () {
  'use strict'
  const T = window.THREE, O = window.Outils
  const { matiere, maille, boite, cyl, boule, groupe, geoTour, geoBoule, geoCyl, geoTore, geoBoite, lueur, ombrePied, hasard } = O
  const L = 5.4, H = 3.1, P = 4 // une zone : largeur, hauteur, profondeur
  const FOND = -P / 2 + 0.06
  const ACIER = '#434754', CLAIR = '#efe6d7'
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
  /** Un tapis de bureau : un rectangle aux coins ronds, et un liseré. */
  function tapis(parent, hex, x, z, l, p) {
    const forme = (a, b, r) => O.garder(['tapis', a, b].join(), () => { const s = new T.Shape(), u = a / 2, v = b / 2; s.moveTo(-u + r, -v); s.lineTo(u - r, -v); s.quadraticCurveTo(u, -v, u, -v + r); s.lineTo(u, v - r); s.quadraticCurveTo(u, v, u - r, v); s.lineTo(-u + r, v); s.quadraticCurveTo(-u, v, -u, v - r); s.lineTo(-u, -v + r); s.quadraticCurveTo(-u, -v, -u + r, -v); return new T.ShapeGeometry(s, 6) })
    for (const [d, c, y] of [[0, hex, 0.012], [0.16, '#f3e6cf', 0.016], [0.22, hex, 0.02]]) { const t = maille(forme(l - d, p - d, 0.2), matiere(c), x, y, z, parent, false); t.rotation.x = -Math.PI / 2 }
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

  /** La baie vitrée : derrière, le ciel de l'heure qu'il est, et une colline. */
  function baie(parent, x, y, ciel, colline, l = 2.3, h = 1.5) {
    const g = groupe(x, y, FOND, parent)
    boite(l + 0.14, h + 0.14, 0.07, ACIER, 0, -h / 2 - 0.07, 0, g, 0.02)
    const v = maille(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), ciel, 0, 0, 0.04, g, false); v.scale.set(l, h, 1); v.receiveShadow = false
    const c = maille(O.garder('horizon' + l, () => { const s = new T.Shape(), u = l / 2; s.moveTo(-u, 0); s.lineTo(u, 0); s.lineTo(u, h * 0.2); s.bezierCurveTo(u * 0.5, h * 0.42, u * 0.2, h * 0.12, -u * 0.25, h * 0.24); s.bezierCurveTo(-u * 0.6, h * 0.34, -u * 0.8, h * 0.3, -u, h * 0.22); return new T.ShapeGeometry(s, 10) }), colline, 0, -h / 2, 0.044, g, false); c.receiveShadow = false
    const n = Math.max(2, Math.round(l / 0.78))
    for (let i = 1; i < n; i++) boite(0.045, h, 0.05, ACIER, -l / 2 + i * l / n, -h / 2, 0.045, g, 0.012)
    boite(l, 0.04, 0.05, ACIER, 0, h * 0.2, 0.045, g, 0.012)
    boite(l + 0.3, 0.06, 0.24, CLAIR, 0, -h / 2 - 0.13, 0.1, g, 0.02)
    return g
  }
  /** La suspension : une longue barre lumineuse au-dessus des bureaux. */
  function suspension(parent, x, z, l = 2.4) {
    const g = groupe(x, H, z, parent)
    for (const s of [-1, 1]) cyl(0.008, 0.008, 0.5, ACIER, s * l * 0.38, -0.5, 0, g)
    boite(l, 0.07, 0.13, ACIER, 0, -0.56, 0, g, 0.03)
    boite(l - 0.1, 0.03, 0.09, '#ffe7ae', 0, -0.582, 0, g, 0.012, { lueur: 1.6 }).castShadow = false
    const h = lueur('#ffcf8a', 1, 0.3, g, 0, -0.6, 0.05); h.scale.set(l * 1.35, 0.95, 1); h.userData.plein = 0.3
    return g
  }
  /** La petite sœur, ronde, pour le coin café. */
  function dome(parent, x, z, hex, bas = 0.7) {
    const g = groupe(x, H, z, parent); g.userData.balance = 0.012
    cyl(0.01, 0.01, bas, ACIER, 0, -bas, 0, g)
    maille(geoTour([[0.04, 0.2], [0.1, 0.19], [0.2, 0.06], [0.23, 0]]), matiere(hex, { double: true }), 0, -bas - 0.2, 0, g)
    boule(0.065, '#ffe7ae', 0, -bas - 0.17, 0, g, { lueur: 1.6 }).castShadow = false
    lueur('#ffc270', 1.3, 0.3, g, 0, -bas - 0.2, 0).userData.plein = 0.3
    return g
  }

  /** Une tasse. Rangées au-dessus de la machine : ce sont celles du jour. */
  function tasse(parent, x, y, z, hex = '#fbf3e4', plein = false) {
    const g = groupe(x, y, z, parent)
    maille(geoTour([[0, 0], [0.062, 0.004], [0.078, 0.06], [0.082, 0.13], [0.07, 0.128], [0.062, 0.03], [0, 0.02]], 18, 20), matiere(hex, { rugueux: 0.6 }), 0, 0, 0, g)
    maille(geoTore(0.036, 0.011), matiere(hex, { rugueux: 0.6 }), 0.088, 0.066, 0, g)
    if (plein) maille(geoCyl(0.07, 0.07, 0.008, 18), matiere('#5a3826', { rugueux: 0.4 }), 0, 0.112, 0, g, false)
    return g
  }

  // ---- Le coin café ----
  function foyer(g, ciel, colline, refs) {
    const bois = '#a5764d'
    tapis(g, '#5f8288', 0.25, 0.62, 3.1, 1.75)
    // le comptoir, et la machine : c'est elle qui compte les tokens
    const p = groupe(-1.72, 0, -1.32, g)
    ombrePied(2.4, 1.4, 0, 0.1, p, 0.5)
    boite(1.62, 0.8, 0.62, bois, 0, 0, 0, p, 0.03)
    for (let i = 0; i < 11; i++) boite(0.07, 0.68, 0.03, '#b98a5e', -0.72 + i * 0.144, 0.06, 0.32, p, 0.012)
    boite(1.74, 0.07, 0.74, CLAIR, 0, 0.8, 0.02, p, 0.025, { rugueux: 0.5 })
    const k = groupe(-0.28, 0.87, -0.02, p)
    boite(0.78, 0.1, 0.5, ACIER, 0, 0, 0, k, 0.03, { rugueux: 0.45 }) // le bac
    boite(0.78, 0.46, 0.26, '#3f6f78', 0, 0.06, -0.11, k, 0.05, { rugueux: 0.5 }) // le dos
    boite(0.82, 0.2, 0.52, '#3f6f78', 0, 0.42, 0, k, 0.06, { rugueux: 0.5 }) // la tête
    boite(0.7, 0.025, 0.42, ACIER, 0, 0.615, 0, k, 0.01)
    for (const x of [-0.19, 0.19]) { cyl(0.055, 0.045, 0.08, ACIER, x, 0.35, 0.12, k, { rugueux: 0.4 }); const m = boite(0.035, 0.03, 0.17, '#5a3b2a', x, 0.36, 0.25, k, 0.013); m.rotation.x = 0.1 }
    const vitre = new T.Mesh(geoBoite(0.24, 0.07, 0.02, 0.01), new T.MeshBasicMaterial({ color: O.couleur('#ffd98f'), toneMapped: false })); vitre.position.set(0, 0.52, 0.262); k.add(vitre); refs.vitre = vitre.material
    for (const x of [-0.27, 0.27]) boule(0.024, '#f3e6cf', x, 0.52, 0.262, k)
    tasse(k, -0.19, 0.1, 0.12, '#fbf3e4', true); for (let i = 0; i < 4; i++) tasse(k, -0.24 + i * 0.16, 0.63, 0.02 + (i % 2) * 0.05, ['#fbf3e4', '#d8a35c', '#7f9c93', '#fbf3e4'][i])
    refs.vapeur = groupe(-0.19, 0.24, 0.14, k)
    // le moulin et son bocal de grains
    const mo = groupe(0.42, 0.87, -0.02, p)
    boite(0.24, 0.3, 0.26, ACIER, 0, 0, 0, mo, 0.04, { rugueux: 0.45 }); maille(geoTour([[0.06, 0], [0.12, 0.06], [0.13, 0.24], [0, 0.25]]), matiere('#5a3826'), 0, 0.3, 0, mo); maille(geoTour([[0.075, 0], [0.14, 0.06], [0.145, 0.32], [0, 0.33]]), matiere('#dfeaea', { opacite: 0.34 }), 0, 0.3, 0, mo, false)
    refs.halo = lueur('#ffb266', 2, 0.3, p, 0, 1.5, 0.5)
    refs.feu = new T.PointLight(0xffa866, 0.9, 5, 2); refs.feu.position.set(0, 1.75, 0.95); p.add(refs.feu)
    // les tasses du jour, sur leurs deux étagères
    refs.stere = groupe(-1.72, 1.83, FOND + 0.17, g)
    for (const y of [-0.04, 0.32]) boite(1.24, 0.045, 0.26, bois, -1.72, 1.83 + y, FOND + 0.13, g, 0.015)
    // la fontaine à eau, où se tiennent les vraies réunions
    const e0 = groupe(-0.42, 0, -1.66, g); ombrePied(0.8, 0.7, 0, 0.05, e0, 0.42)
    boite(0.36, 0.84, 0.36, CLAIR, 0, 0, 0, e0, 0.05); boite(0.24, 0.2, 0.03, ACIER, 0, 0.52, 0.18, e0, 0.012)
    for (const x of [-0.05, 0.05]) boite(0.03, 0.05, 0.05, x < 0 ? '#5b83b0' : '#c96a50', x, 0.66, 0.2, e0, 0.01)
    maille(geoTour([[0.07, 0], [0.15, 0.09], [0.155, 0.34], [0.1, 0.4], [0, 0.41]]), matiere('#9cc3d8', { opacite: 0.6, rugueux: 0.3 }), 0, 0.84, 0, e0)
    // l'étagère aux souvenirs
    const e = groupe(1.55, 0, FOND, g)
    refs.etagere = e
    for (const y of [1.12, 1.68, 2.24]) boite(2.0, 0.055, 0.34, bois, 0, y + 0.015, 0.14, e, 0.02)
    for (const x of [-1, 1]) for (const z of [0.0, 0.28]) boite(0.035, 1.6, 0.035, ACIER, x * 1.0, 0.95, z, e, 0.012)
    // le meuble bas, et la radio qui joue la musique
    boite(1.9, 0.66, 0.5, CLAIR, 1.55, 0.1, -1.62, g, 0.05); ombrePied(2.5, 1.1, 1.55, -1.55, g, 0.5)
    for (const x of [-0.475, 0.475]) { boite(0.9, 0.56, 0.03, '#b98a5e', 1.55 + x, 0.15, -1.37, g, 0.03); boite(0.16, 0.025, 0.03, ACIER, 1.55 + x, 0.6, -1.345, g, 0.01) }
    for (const x of [0.75, 2.35]) boite(0.05, 0.12, 0.4, ACIER, x, 0, -1.62, g, 0.015)
    const r = groupe(2.12, 0.76, -1.55, g); refs.radio = r
    boite(0.5, 0.3, 0.2, '#718f88', 0, 0, 0, r, 0.06); boite(0.24, 0.2, 0.02, '#f0dfc2', -0.09, 0.05, 0.1, r, 0.03)
    const bt = maille(geoCyl(0.045, 0.045, 0.03, 16), matiere('#f0dfc2'), 0.14, 0.18, 0.11, r); bt.rotation.x = Math.PI / 2
    maille(geoTore(0.13, 0.013, Math.PI), matiere('#5b4636'), 0, 0.28, 0, r)
    plante(g, 1.0, -1.6, 0.62, '#cf925a', 0.76)
    // le canapé
    const f = groupe(1.78, 0, 0.42, g); f.rotation.y = -0.62
    ombrePied(1.9, 1.6, 0, 0, f, 0.45)
    boite(1.3, 0.26, 0.82, '#d09a4c', 0, 0.14, 0, f, 0.09); boite(1.3, 0.62, 0.22, '#d09a4c', 0, 0.22, -0.36, f, 0.09)
    for (const s of [-1, 1]) { boite(0.18, 0.44, 0.84, '#bd883e', s * 0.63, 0.12, 0, f, 0.07); boite(0.56, 0.13, 0.6, '#dcab62', s * 0.28, 0.38, 0.06, f, 0.05); for (const z of [-0.3, 0.3]) cyl(0.03, 0.022, 0.14, bois, s * 0.55, 0, z, f) }
    const c = boite(0.36, 0.36, 0.13, '#c96a50', 0.34, 0.5, -0.16, f, 0.05); c.rotation.set(-0.25, 0.1, 0.16)
    baie(g, 0.02, 1.8, ciel, colline, 0.86, 1.3)
    dome(g, -2.1, -0.75, '#c96a50'); dome(g, -1.32, -0.75, '#c96a50')
    suspension(g, 1.0, 0.25, 1.6)
  }

  // ---- Les zones des chantiers ----
  const DECORS = {
    etudes(g, a) {
      const b = groupe(-2.28, 0, -1.55, g); ombrePied(1.2, 1.1, 0.05, 0.05, b, 0.5)
      boite(0.78, 2.3, 0.42, a.bois, 0, 0, 0, b, 0.05)
      for (let i = 0; i < 4; i++) { boite(0.66, 0.46, 0.05, '#4f3930', 0, 0.12 + i * 0.54, 0.2, b, 0.02); livres(b, -0.3, 0.13 + i * 0.54, 0.16, i === 2 ? 4 : 7, 'etudes' + i, 0.36) }
      const q = groupe(0.24, 1.2, 0.2, b); boule(0.1, '#7fa9b8', 0, 0.16, 0, q); maille(geoTore(0.125, 0.01), matiere('#e0b35c'), 0, 0.16, 0, q)
      cadre(g, 1.75, 2.0, 1.25, 0.82, a.bois, (x, l, h) => {
        x.fillStyle = '#fbf8f0'; x.fillRect(0, 0, l, h); x.strokeStyle = '#3f6f8a'; x.lineWidth = 5; x.lineCap = 'round'
        x.beginPath(); x.moveTo(40, h - 40); x.lineTo(40, 34); x.moveTo(40, h - 40); x.lineTo(l * 0.52, h - 40); x.stroke()
        x.beginPath(); for (let i = 0; i <= 30; i++) x.lineTo(44 + i * 4.2, h - 44 - Math.pow(i / 30, 2) * (h - 95)); x.stroke()
        x.strokeStyle = '#c4604c'; x.beginPath(); x.arc(l * 0.78, h * 0.42, 34, 0, 7); x.moveTo(l * 0.78, h * 0.42); x.lineTo(l * 0.78 + 26, h * 0.42 - 20); x.stroke()
        x.strokeStyle = '#6a6379'; x.lineWidth = 3; x.beginPath(); x.moveTo(l * 0.64, h - 52); x.lineTo(l * 0.92, h - 52); x.moveTo(l * 0.64, h - 34); x.lineTo(l * 0.82, h - 34); x.stroke()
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
      boite(0.86, 0.05, 0.14, ACIER, 0, 0.6, 0.12, c, 0.02)
      const t = groupe(0, 1.08, 0.12, c); t.rotation.x = -0.09
      maille(geoBoite(0.84, 0.98, 0.04, 0.015), matiere('#fffaf0'), 0, 0.02, 0, t); boite(0.88, 0.08, 0.07, ACIER, 0, 0.47, 0, t, 0.02)
      const d = maille(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), O.eclairer(new T.MeshStandardMaterial({ map: O.toile(240, 280, (x, l, h) => {
        x.fillStyle = '#fffaf0'; x.fillRect(0, 0, l, h); x.lineCap = x.lineJoin = 'round'; x.lineWidth = 5
        x.strokeStyle = '#3f6f8a'; x.strokeRect(34, 40, 66, 46); x.strokeRect(144, 40, 62, 46); x.strokeRect(88, 140, 70, 48)
        x.strokeStyle = '#c4604c'; for (const [a1, b1, a2, b2] of [[102, 63, 140, 63], [72, 90, 108, 134], [172, 90, 140, 134]]) { x.beginPath(); x.moveTo(a1, b1); x.lineTo(a2, b2); x.stroke() }
        x.strokeStyle = '#cf925a'; x.beginPath(); x.moveTo(40, 226); x.lineTo(196, 226); x.moveTo(40, 248); x.lineTo(140, 248); x.stroke()
      }), roughness: 1 })), 0, -0.02, 0.022, t, false); d.scale.set(0.74, 0.84, 1)
      for (let i = 0; i < 3; i++) boite(0.022, 0.022, 0.11, ['#c4604c', '#3f6f8a', '#cf925a'][i], -0.2 + i * 0.07, 0.65, 0.16, c, 0.008)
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
      const t = groupe(-2.0, 0, -1.15, g); ombrePied(1.5, 1.4, 0, 0, t, 0.42)
      cyl(0.5, 0.5, 0.05, a.bois, 0, 0.86, 0, t); cyl(0.04, 0.04, 0.84, ACIER, 0, 0.02, 0, t); cyl(0.26, 0.28, 0.03, ACIER, 0, 0, 0, t)
      for (const [x, z] of [[-0.52, 0.42], [0.5, 0.45]]) { cyl(0.17, 0.17, 0.05, a.tapis, x, 0.56, z, t); cyl(0.025, 0.025, 0.54, ACIER, x, 0.02, z, t); cyl(0.15, 0.16, 0.025, ACIER, x, 0, z, t) }
      tasse(t, -0.15, 0.91, 0.1, '#fbf3e4', true); const c = boite(0.3, 0.014, 0.22, '#fffaf0', 0.14, 0.91, 0.02, t, 0.005); c.rotation.y = 0.35
      cadre(g, 1.75, 1.95, 1.25, 0.82, ACIER, (x, l, h) => {
        x.fillStyle = '#2f3550'; x.fillRect(0, 0, l, h)
        ;[0.35, 0.55, 0.42, 0.72, 0.9].forEach((v, i) => { x.fillStyle = ['#7fa5a3', '#7fa5a3', '#7fa5a3', '#cf925a', '#cf925a'][i]; x.fillRect(l * (0.12 + i * 0.16), h * 0.84 - v * h * 0.6, l * 0.1, v * h * 0.6) })
        x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(l * 0.1, h * 0.86, l * 0.8, 3); x.fillRect(l * 0.1, h * 0.12, l * 0.3, 6)
      })
    },
    // ---- ceux qui arrivent quand le nom du bureau en parle (voir Jeu.decorDe) ----
    code(g, a) {
      const b = groupe(-2.2, 0, -1.5, g); ombrePied(1.3, 1.1, 0, 0.05, b, 0.5)
      boite(0.84, 1.95, 0.56, '#343a4a', 0, 0.03, 0, b, 0.05); boite(0.7, 1.76, 0.04, '#22263a', 0, 0.13, 0.27, b, 0.02)
      for (let i = 0; i < 7; i++) { // une armoire de serveurs : des tiroirs, et de petites lumières
        const y = 0.17 + i * 0.245; boite(0.64, 0.19, 0.05, i % 3 === 1 ? '#5a6480' : '#4a5269', 0, y, 0.285, b, 0.02)
        for (let k = 0; k < 3; k++) boite(0.028, 0.028, 0.012, ['#8fe0b0', '#ffd27a', '#8fe0b0', '#7fc4e8'][(i + k * 2) % 4], 0.18 + k * 0.055, y + 0.08, 0.312, b, 0.006, { lueur: 1.05 }).castShadow = false
        for (let k = 0; k < 4; k++) boite(0.06, 0.012, 0.01, '#2b3044', -0.24 + k * 0.08, y + 0.085, 0.312, b, 0.004)
      }
      for (const [x, c, k] of [[-0.2, '#cf925a', 0.17], [0.02, '#4c9490', 0.23]]) { const f = maille(geoTore(k, 0.014, Math.PI), matiere(c), x, 1.95, 0.02, b); f.rotation.y = 0.5 }
      plante(b, 0.26, 0.05, 0.5, '#cf925a', 1.98)
      cadre(g, 1.72, 1.98, 1.42, 0.92, ACIER, (x, l, h) => {
        x.fillStyle = '#232844'; x.fillRect(0, 0, l, h); x.fillStyle = '#323959'; x.fillRect(0, 0, l, 26)
        ;['#e0705c', '#f2c45a', '#7fc79a'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(18 + i * 18, 13, 5, 0, 7); x.fill() })
        const t = ['#f2b06a', '#8fc7c4', '#e8d9b8', '#d98f86', '#a9b7e8']
        ;[[0, 3, 2], [1, 2, 4], [2, 1, 3, 2], [2, 4, 2], [3, 5], [2, 3, 3], [1, 2], [0, 1, 4]].forEach((m, j) => { let u = 24 + m[0] * 22; m.slice(1).forEach((n, i) => { x.fillStyle = t[(j * 2 + i) % 5]; x.fillRect(u, 42 + j * 22, n * 22, 9); u += n * 22 + 10 }) })
        x.fillStyle = '#ffe2a0'; x.fillRect(24 + 22 + 60, 42 + 7 * 22 - 3, 7, 15)
      })
    },
    musique(g, a) {
      const m = groupe(-2.32, 0, -1.5, g); ombrePied(1.1, 0.9, 0, 0, m, 0.45) // l'ampli
      boite(0.66, 0.62, 0.4, '#3d3a42', 0, 0.03, 0, m, 0.05); boite(0.56, 0.4, 0.03, '#d9c39a', 0, 0.07, 0.2, m, 0.02); boite(0.56, 0.08, 0.03, '#2b2930', 0, 0.51, 0.2, m, 0.012)
      for (let i = 0; i < 4; i++) { const c = cyl(0.022, 0.022, 0.03, '#efe6d7', -0.18 + i * 0.09, 0.55, 0.215, m); c.rotation.x = Math.PI / 2; c.position.y = 0.55 }
      const r = maille(geoTore(0.13, 0.012), matiere('#a78b5e'), 0, 0.27, 0.215, m); r.castShadow = false
      const q = groupe(-1.72, 0.04, -1.32, g); q.rotation.set(-0.16, 0.3, 0.05); ombrePied(0.9, 0.7, 0, 0, q, 0.42) // la guitare, sur son pied
      for (const [x, y, t] of [[0, 0.36, 0.27], [0, 0.66, 0.2]]) { const c = maille(geoBoule(1, 28), matiere('#c4683f', { rugueux: 0.55 }), x, y, 0, q); c.scale.set(t, t * 0.95, 0.065) }
      const o = maille(geoCyl(0.075, 0.075, 0.01, 24), matiere('#4a2a22'), 0, 0.55, 0.066, q); o.rotation.x = Math.PI / 2
      boite(0.16, 0.03, 0.03, '#4a2a22', 0, 0.3, 0.062, q, 0.01); boite(0.066, 0.86, 0.045, '#6d4632', 0, 0.62, 0.04, q, 0.015); boite(0.11, 0.2, 0.04, '#4a2a22', 0, 1.47, 0.03, q, 0.018)
      for (let i = 0; i < 5; i++) boite(0.062, 0.008, 0.008, '#d9c39a', 0, 0.82 + i * 0.13, 0.064, q, 0.002)
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) boule(0.017, '#efe6d7', s * 0.068, 1.52 + i * 0.05, 0.03, q)
      for (const s of [-1, 1]) { const p = cyl(0.014, 0.014, 0.5, ACIER, s * 0.17, -0.02, -0.12, q); p.rotation.set(0.35, 0, s * -0.3) }
      const disque = (x, y, c, t) => { const d = groupe(x, y, FOND + 0.03, g); d.rotation.x = Math.PI / 2; cyl(t, t, 0.02, '#26242b', 0, 0, 0, d, { rugueux: 0.4 }); maille(geoTore(t * 0.72, 0.004), matiere('#4a4751'), 0, 0.021, 0, d, false).rotation.x = Math.PI / 2; cyl(t * 0.36, t * 0.36, 0.022, c, 0, 0.001, 0, d); cyl(0.014, 0.014, 0.024, '#efe6d7', 0, 0.002, 0, d) }
      disque(1.32, 2.2, '#d99a45', 0.3); disque(1.98, 2.32, '#4c9490', 0.25); disque(1.86, 1.72, '#c96a50', 0.22)
    },
    atelier(g, a) {
      const c = groupe(-2.12, 0, -1.28, g); c.rotation.y = 0.42; ombrePied(1.4, 1.2, 0, 0, c, 0.42) // le chevalet
      for (const s of [-1, 1]) { const p = cyl(0.028, 0.034, 1.72, a.bois, s * 0.25, 0, 0.06, c); p.rotation.z = s * 0.13 }
      const p = cyl(0.028, 0.034, 1.66, a.bois, 0, 0, -0.26, c); p.rotation.x = 0.24; boite(0.9, 0.05, 0.13, a.bois, 0, 0.62, 0.12, c, 0.02)
      const t = groupe(0, 1.1, 0.13, c); t.rotation.x = -0.09; maille(geoBoite(0.96, 0.78, 0.05, 0.012), matiere('#fffaf0'), 0, -0.02, 0, t)
      const d = maille(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), O.eclairer(new T.MeshStandardMaterial({ map: O.toile(300, 244, (x, l, h) => {
        x.fillStyle = '#f7dcae'; x.fillRect(0, 0, l, h); x.fillStyle = '#f0a25e'; x.beginPath(); x.arc(l * 0.66, h * 0.36, 34, 0, 7); x.fill()
        ;[['#8fb7b0', 0.5], ['#5d9187', 0.64], ['#d98f6f', 0.78]].forEach(([k, v], i) => { x.fillStyle = k; x.beginPath(); x.moveTo(0, h); x.lineTo(0, h * v); x.bezierCurveTo(l * 0.3, h * (v - 0.2 + i * 0.06), l * 0.55, h * (v + 0.16), l, h * (v - 0.07)); x.lineTo(l, h); x.fill() })
        x.fillStyle = '#fffaf0'; x.beginPath(); x.moveTo(l, h * 0.2); x.lineTo(l, h); x.lineTo(l * 0.83, h); x.quadraticCurveTo(l * 0.9, h * 0.6, l, h * 0.2); x.fill() // pas fini : il reste un coin blanc
      }), roughness: 1 })), 0, -0.02, 0.028, t, false); d.scale.set(0.9, 0.72, 1)
      const s = groupe(-1.42, 0, -0.98, g); ombrePied(0.7, 0.6, 0, 0, s, 0.4); cyl(0.19, 0.19, 0.045, a.bois, 0, 0.44, 0, s); for (const k of [0, 2.1, 4.2]) { const j = cyl(0.018, 0.022, 0.45, a.bois, Math.cos(k) * 0.13, 0, Math.sin(k) * 0.13, s); j.rotation.set(Math.sin(k) * 0.1, 0, -Math.cos(k) * 0.1) }
      cyl(0.075, 0.065, 0.14, '#7fa5a3', 0.03, 0.485, 0, s); ['#c96a50', '#e2b25c', '#5b83b0', '#8f9a58'].forEach((k, i) => { const j = cyl(0.01, 0.01, 0.2, a.bois, 0.03 + (i - 1.5) * 0.026, 0.58, (i % 2) * 0.03 - 0.01, s); j.rotation.z = (1.5 - i) * 0.16; const e = cyl(0.004, 0.017, 0.06, k, 0.03 + (i - 1.5) * 0.06, 0.765, (i % 2) * 0.03 - 0.01, s); e.rotation.z = j.rotation.z })
      cadre(g, 1.75, 1.95, 1.42, 0.96, a.bois, (x, l, h) => { // le mur d'outils
        x.fillStyle = '#ead7b6'; x.fillRect(0, 0, l, h); x.fillStyle = 'rgba(120,85,60,.28)'; for (let i = 0; i < 15; i++) for (let j = 0; j < 10; j++) { x.beginPath(); x.arc(16 + i * 24, 16 + j * 24, 2.6, 0, 7); x.fill() }
        x.lineCap = x.lineJoin = 'round'; const tr = (c, e, ...pts) => { x.strokeStyle = c; x.lineWidth = e; x.beginPath(); pts.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](u, v)); x.stroke() }
        tr('#8a93a5', 9, [70, 40], [92, 118]); tr('#8a93a5', 9, [102, 40], [80, 118]); x.strokeStyle = '#c9594c'; x.lineWidth = 9; for (const u of [68, 106]) { x.beginPath(); x.ellipse(u, 142, 15, 21, u < 80 ? 0.4 : -0.4, 0, 7); x.stroke() }
        tr('#a5764d', 13, [160, 88], [160, 178]); tr('#5f6a80', 24, [140, 62], [184, 62]); tr('#5f6a80', 12, [186, 54], [196, 74])
        tr('#e2b25c', 20, [240, 46], [240, 184]); x.fillStyle = '#8b6a35'; for (let j = 0; j < 9; j++) x.fillRect(232, 50 + j * 15, j % 2 ? 8 : 14, 3)
        tr('#7fa5a3', 11, [292, 104], [292, 180]); tr('#c4c8d2', 7, [292, 46], [292, 100]); tr('#c96a50', 5, [322, 60], [334, 60], [334, 150], [322, 150])
      })
    },
    ecriture(g, a) {
      const t = groupe(-2.05, 0, -1.25, g); t.rotation.y = 0.28; ombrePied(1.5, 1.2, 0, 0, t, 0.45) // la machine à écrire, sur sa petite table
      boite(1.0, 0.05, 0.62, a.bois, 0, 0.6, 0, t, 0.02); for (const x of [-0.44, 0.44]) for (const z of [-0.25, 0.25]) cyl(0.022, 0.018, 0.6, a.bois, x, 0, z, t)
      const m = groupe(-0.12, 0.65, 0.02, t); boite(0.5, 0.11, 0.42, '#4c9490', 0, 0, 0, m, 0.045); const v = boite(0.46, 0.1, 0.22, '#5aa6a1', 0, 0.09, -0.08, m, 0.04); v.rotation.x = -0.1
      const r = maille(geoCyl(0.042, 0.042, 0.56, 18), matiere('#2f323c'), 0, 0.22, -0.13, m); r.rotation.z = Math.PI / 2
      for (const s of [-1, 1]) { const b = maille(geoCyl(0.05, 0.05, 0.03, 16), matiere('#efe6d7'), s * 0.29, 0.22, -0.13, m); b.rotation.z = Math.PI / 2 }
      const f = boite(0.32, 0.36, 0.008, '#fffaf0', 0, 0.23, -0.16, m, 0.003); f.rotation.x = -0.2; for (let i = 0; i < 4; i++) { const l = boite(0.22 - (i % 2) * 0.05, 0.012, 0.004, '#8b8592', -0.02, 0.44 - i * 0.05, -0.176 + i * 0.01, m, 0.001); l.rotation.x = -0.2 }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 8; i++) cyl(0.019, 0.019, 0.022, '#fbf3e4', -0.18 + i * 0.051 + j * 0.012, 0.105 - j * 0.004, 0.06 + j * 0.052, m)
      ;[['#c9685a', 0.3], ['#e2b25c', 0.27], ['#5f8a8b', 0.31]].forEach(([c, l], i) => { boite(l, 0.06, 0.2, c, 0.33, 0.65 + i * 0.06, 0.02, t, 0.012).rotation.y = (i - 1) * 0.2 })
      const pile = groupe(-1.2, 0, -1.55, g); ombrePied(0.6, 0.5, 0, 0, pile, 0.4); for (let i = 0; i < 6; i++) boite(0.36 - (i % 3) * 0.03, 0.075, 0.26, LIVRES[(i * 3) % 8], (i % 2) * 0.03, i * 0.075, 0, pile, 0.012).rotation.y = (i % 3 - 1) * 0.16
      const e = groupe(1.75, 2.35, FOND + 0.03, g); boite(1.5, 0.014, 0.014, ACIER, 0, 0, 0, e, 0.004) // des pages qui sèchent sur un fil
      ;[-0.5, 0, 0.5].forEach((x, k) => { const q = groupe(x, 0, 0.012, e); q.rotation.z = [0.05, -0.03, 0.04][k]; boite(0.36, 0.5, 0.008, '#fffaf0', 0, -0.52, 0, q, 0.003); boite(0.05, 0.07, 0.03, '#cf925a', 0, -0.045, 0.012, q, 0.008); for (let i = 0; i < 6; i++) boite(0.26 - ((i + k) % 3) * 0.05, 0.014, 0.004, i === 0 ? '#c9594c' : '#a39bab', -0.02, -0.13 - i * 0.055, 0.007, q, 0.001) })
    },
    vie(g, a) {
      const c = groupe(-2.2, 0, -1.5, g); ombrePied(1.4, 1.1, 0, 0, c, 0.45) // un buffet, des bocaux, une grande plante
      boite(1.0, 0.78, 0.46, a.bois, 0, 0.06, 0, c, 0.04); for (const s of [-1, 1]) { boite(0.44, 0.62, 0.03, '#e8d6b8', s * 0.235, 0.13, 0.235, c, 0.02); boule(0.022, '#e0b35c', s * 0.05, 0.46, 0.262, c) }
      ;[['#e2a95c', -0.36, 0.2], ['#a9583f', -0.17, 0.26], ['#8f9a58', 0.01, 0.17]].forEach(([k, x, h]) => { cyl(0.075, 0.075, h, k, x, 0.85, 0.03, c, { rugueux: 0.4 }); cyl(0.08, 0.08, 0.035, '#f0dfc2', x, 0.84 + h, 0.03, c) })
      plante(c, 0.32, 0.0, 0.62, '#c9795f', 0.84)
      const p = groupe(-1.28, 0, -1.45, g); ombrePied(0.8, 0.7, 0, 0, p, 0.4); maille(geoTour([[0, 0], [0.17, 0.01], [0.21, 0.18], [0.19, 0.34], [0.15, 0.33], [0, 0.3]]), matiere('#d9bb82'), 0, 0, 0, p); plante(p, 0, 0, 0.92, '#d9bb82', 0.05)
      const b = boule(0.17, '#c96a50', 1.2, 0.17, -1.5, g); maille(geoTore(0.171, 0.008), matiere('#fbf3e4'), 0, 0, 0, b, false).rotation.x = 1.1; ombrePied(0.5, 0.45, 1.2, -1.5, g, 0.4)
      cadre(g, 1.75, 1.98, 1.3, 0.9, a.bois, (x, l, h) => { // le calendrier de la maison
        x.fillStyle = '#fffaf0'; x.fillRect(0, 0, l, h); x.fillStyle = '#c96a50'; x.fillRect(0, 0, l, 40); x.fillStyle = 'rgba(255,250,240,.85)'; x.fillRect(l * 0.34, 16, l * 0.32, 9)
        const n = 6, u = (l - 36) / n, v = (h - 66) / 4; x.strokeStyle = '#e3d3b8'; x.lineWidth = 3; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(18 + i * u, 52); x.lineTo(18 + i * u, 52 + 4 * v); x.stroke() } for (let j = 0; j <= 4; j++) { x.beginPath(); x.moveTo(18, 52 + j * v); x.lineTo(l - 18, 52 + j * v); x.stroke() }
        ;[[0, 0, '#8f9a58'], [2, 0, '#e2b25c'], [4, 1, '#5b83b0'], [1, 1, '#c98489'], [3, 2, '#8f9a58'], [5, 2, '#c96a50'], [0, 3, '#5b83b0'], [2, 3, '#e2b25c']].forEach(([i, j, c]) => { x.fillStyle = c; x.beginPath(); x.arc(18 + (i + 0.5) * u, 52 + (j + 0.5) * v, 12, 0, 7); x.fill() })
      })
    },
  }

  /** Un poste de travail : un bureau, un siège, et l'ordinateur qui s'allume quand il travaille. */
  function bureau(parent, x, z, bois, graine) {
    const g = groupe(x, 0, z, parent), r = hasard(graine)
    ombrePied(1.6, 1.05, 0, 0, g, 0.5)
    boite(1.16, 0.05, 0.56, bois, 0, 0.39, 0, g, 0.02)
    for (const s of [-1, 1]) { for (const d of [-0.22, 0.22]) boite(0.035, 0.39, 0.035, ACIER, s * 0.52, 0, d, g, 0.012); boite(0.035, 0.035, 0.44, ACIER, s * 0.52, 0.34, 0, g, 0.012) }
    // l'ordinateur portable, vu de dos : bas, pour qu'on voie ses yeux
    const o = groupe(0.02, 0.44, 0.02, g)
    boite(0.42, 0.018, 0.27, '#c9c5cd', 0, 0, -0.06, o, 0.008)
    const e = groupe(0, 0.014, 0.075, o); e.rotation.x = 0.3
    boite(0.42, 0.19, 0.018, '#d6d2d9', 0, 0, 0, e, 0.012); boite(0.045, 0.045, 0.008, '#fff4dc', 0, 0.075, 0.01, e, 0.01, { lueur: 0.5 }).castShadow = false
    // une tasse, et des affaires qui changent d'un bureau à l'autre
    if (r() > 0.45) tasse(g, 0.42, 0.44, 0.06, LIVRES[Math.floor(r() * 7)], true)
    else for (let i = 0; i < 3; i++) boite(0.24 - i * 0.02, 0.045, 0.18, LIVRES[Math.floor(r() * 8)], 0.42, 0.44 + i * 0.045, 0.0, g, 0.01).rotation.y = (r() - 0.5) * 0.5
    const f = boite(0.17, 0.01, 0.23, '#fff8ea', -0.4, 0.44, 0.06, g, 0.004); f.rotation.y = 0.2
    // le siège
    const s = groupe(0, 0, -0.52, g)
    for (let i = 0; i < 5; i++) { const q = groupe(0, 0.03, 0, s); q.rotation.y = i * Math.PI * 0.4; boite(0.24, 0.03, 0.05, ACIER, 0.12, 0, 0, q, 0.012); boule(0.026, '#2f323c', 0.24, -0.005, 0, q) }
    cyl(0.03, 0.03, 0.16, ACIER, 0, 0.05, 0, s); boite(0.62, 0.07, 0.52, '#4f5563', 0, 0.19, 0, s, 0.03)
    boite(0.05, 0.34, 0.04, ACIER, 0, 0.24, -0.3, s, 0.015); boite(0.66, 0.4, 0.06, '#4f5563', 0, 0.5, -0.31, s, 0.03)
    const h = lueur('#dbe6ff', 0.72, 0.05, o, 0, 0.13, -0.12)
    return { g, halo: h }
  }

  function piece(g, decor, a, ciel, colline) {
    tapis(g, a.tapis, 0.1, 0.5, 4.3, 2.35)
    ;(DECORS[decor] || DECORS.autre)(g, a)
    baie(g, -0.42, 1.8, ciel, colline)
    suspension(g, 0.2, 0.1, 2.9)
  }

  /**
   * Le tableau du projet, sur roulettes : une carte par étape.
   * etapes : 2 = faite (cochée), 1 = celle d'aujourd'hui (miel), 0 = à venir.
   */
  function tableau(parent, etapes) {
    const g = groupe(1.68, 0, -1.34, parent), l = 1.7, h = 1.16, bas = 1.4, GRIS = '#d8d1c8'
    g.rotation.y = -0.05; ombrePied(2.4, 0.95, 0, 0, g, 0.42)
    for (const s of [-1, 1]) {
      boite(0.05, bas + h - 0.02, 0.05, ACIER, s * (l / 2 + 0.03), 0.07, -0.01, g, 0.014); boite(0.06, 0.045, 0.56, ACIER, s * (l / 2 + 0.03), 0.07, 0, g, 0.015)
      for (const z of [-0.24, 0.24]) boule(0.04, '#2f323c', s * (l / 2 + 0.03), 0.04, z, g)
    }
    boite(l, h, 0.06, GRIS, 0, bas, 0, g, 0.025); boite(l * 0.62, 0.03, 0.1, GRIS, 0, bas - 0.03, 0.06, g, 0.012)
    for (const [x, c] of [[-0.34, '#c9594c'], [-0.17, '#3f6f8a'], [0.24, '#4f7a6b']]) boite(0.13, 0.024, 0.024, c, x, bas, 0.078, g, 0.009)
    const texture = O.toile(560, 372, (x, L, HH) => {
      x.fillStyle = '#fdfbf6'; x.fillRect(0, 0, L, HH); x.lineCap = 'round'
      const trait = (c, e, x0, y, x1) => { x.strokeStyle = c; x.lineWidth = e; x.beginPath(); x.moveTo(x0, y); x.lineTo(x1, y); x.stroke() }
      trait('#3f6f8a', 11, 36, 42, L * 0.4); trait('#e2b25c', 6, 36, 64, L * 0.27)
      // les cartes : une rangée, ou deux ; reliées dans l'ordre
      const n = etapes.length, rang = n <= 3 ? n : Math.ceil(n / 2), rangs = Math.ceil(n / rang), ecart = 26, haut = 92
      const c = Math.min(150, (L - 60 - (rang - 1) * ecart) / rang), v = Math.min(150, (HH - haut - 24 - (rangs - 1) * 20) / rangs)
      const place = i => { const j = Math.floor(i / rang), dans = Math.min(rang, n - j * rang); return [(L - rang * c - (rang - 1) * ecart) / 2 + (i % rang) * (c + ecart), haut + (HH - haut - 24 - rangs * v - (rangs - 1) * 20) / 2 + j * (v + 20), dans] }
      x.setLineDash([2, 13]); for (let i = 0; i < n - 1; i++) { const [a, b] = place(i), [d, e] = place(i + 1); if (b === e) trait('#b9a88c', 6, a + c, b + v / 2, d) } x.setLineDash([])
      etapes.forEach((e, i) => {
        const [a, b] = place(i), t = Math.min(c, v)
        x.save(); x.translate(a + c / 2, b + v / 2); x.rotate(((i * 7) % 5 - 2) * 0.012); if (e === 1) x.scale(1.07, 1.07)
        x.fillStyle = 'rgba(70,50,60,.16)'; carte(x, -c / 2 + 3, -v / 2 + 6, c, v, 15); x.fillStyle = ['#efe3ce', '#f2b544', '#8fb096'][e]; carte(x, -c / 2, -v / 2, c, v, 15)
        x.strokeStyle = x.fillStyle = ['#8d8391', '#2e2a45', '#fffdf6'][e]
        if (e === 2) { x.lineWidth = t * 0.13; x.lineJoin = 'round'; x.beginPath(); x.moveTo(-t * 0.21, t * 0.02); x.lineTo(-t * 0.05, t * 0.18); x.lineTo(t * 0.23, -t * 0.17); x.stroke() } else { x.font = `600 ${Math.round(t * 0.56)}px "Sitka Text", "Palatino Linotype", Georgia, serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), 0, t * 0.05) }
        x.fillStyle = '#c9594c'; x.beginPath(); x.arc(0, -v / 2 + 6, 6.5, 0, 7); x.fill(); x.restore()
      })
    })
    const m = maille(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), O.eclairer(new T.MeshStandardMaterial({ map: texture, roughness: 0.75 })), 0, bas + h / 2, 0.034, g, false); m.scale.set(l - 0.07, h - 0.07, 1)
    return { g, haut: bas + h, jeter() { texture.dispose(); O.jeter(g) } }
  }
  function carte(x, a, b, l, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + l, b, a + l, b + h, r); x.arcTo(a + l, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + l, b, r); x.fill() }

  /** Entre deux zones, pas de mur : un bac de plantes, à hauteur de collègue. */
  function bacPlantes(parent, x, y, z, long = 1.5) {
    const g = groupe(x, y, z, parent), r = hasard('bac' + x + y)
    ombrePied(0.8, long * 1.3, 0, 0, g, 0.42)
    boite(0.36, 0.4, long, '#e4d8c6', 0, 0, 0, g, 0.03); boite(0.3, 0.02, long - 0.08, '#6b4a3a', 0, 0.385, 0, g, 0.008)
    for (let i = 0; i < 10; i++) {
      const q = groupe((r() - 0.5) * 0.12, 0.38, -long / 2 + 0.16 + i * (long - 0.32) / 9, g); q.rotation.y = r() * 6
      const n = 3
      for (let k = 0; k < n; k++) { const f = maille(geoBoule(0.1, 10), matiere(['#6f9a72', '#84a878', '#5c8767'][(i + k) % 3]), (k - 1) * 0.07, 0.15 + r() * 0.16, 0, q); f.scale.set(0.42, 1.5 + r() * 0.8, 0.3); f.rotation.z = (1 - k) * 0.5 }
    }
    return g
  }

  // ---- Les douze souvenirs, en tout petit ----
  const OBJETS = {
    interrupteur(g) { boite(0.24, 0.3, 0.05, '#fbf3e4', 0, 0, 0, g, 0.02); boite(0.11, 0.17, 0.02, '#e4d8c6', 0, 0.065, 0.026, g, 0.01); const b = boite(0.09, 0.08, 0.04, '#cf925a', 0, 0.14, 0.035, g, 0.012); b.rotation.x = -0.25 },
    enveloppe(g) { const e = boite(0.32, 0.22, 0.03, '#fff3dd', 0, 0, 0, g, 0.012); e.rotation.x = -0.16; boule(0.032, '#c9594c', 0, 0.12, 0.03, g) },
    boussole(g) { const b = maille(geoCyl(0.13, 0.13, 0.05, 26), matiere('#e0b35c', { rugueux: 0.4 }), 0, 0.14, 0, g); b.rotation.x = Math.PI / 2 - 0.2; const c = maille(geoCyl(0.105, 0.105, 0.052, 26), matiere('#fff3dd'), 0, 0.142, 0.004, g); c.rotation.x = Math.PI / 2 - 0.2; const n = boite(0.022, 0.16, 0.012, '#c9594c', 0, 0.06, 0.036, g, 0.005); n.rotation.z = 0.6 },
    loupe(g) { const t = maille(geoTore(0.1, 0.018), matiere('#e0b35c', { rugueux: 0.4 }), 0, 0.2, 0, g); t.rotation.x = -0.1; maille(geoCyl(0.095, 0.095, 0.01, 24), matiere('#cfe6ea', { opacite: 0.55 }), 0, 0.2, 0, g).rotation.x = Math.PI / 2; const m = cyl(0.02, 0.024, 0.14, '#7c4a3a', 0.1, 0, 0, g); m.rotation.z = 0.7 },
    talkie(g) { boite(0.15, 0.24, 0.08, '#4c9490', 0, 0, 0, g, 0.025); cyl(0.012, 0.014, 0.14, '#3b3a45', -0.045, 0.23, 0, g); boite(0.1, 0.05, 0.012, '#dfe9d6', 0, 0.155, 0.038, g, 0.008); for (let i = 0; i < 3; i++) boite(0.09, 0.01, 0.012, '#2f5f5c', 0, 0.04 + i * 0.028, 0.038, g, 0.004); boule(0.016, '#cf925a', 0.045, 0.245, 0, g) },
    gomme(g) { const a = boite(0.22, 0.1, 0.12, '#f1a7a0', 0.03, 0, 0, g, 0.035); a.rotation.y = 0.35; const b = boite(0.12, 0.108, 0.128, '#54798a', -0.035, 0, 0.025, g, 0.02); b.rotation.y = 0.35 },
    balance(g) { cyl(0.08, 0.09, 0.03, '#e0b35c', 0, 0, 0, g); cyl(0.012, 0.012, 0.28, '#e0b35c', 0, 0.02, 0, g); const f = boite(0.3, 0.016, 0.016, '#e0b35c', 0, 0.28, 0, g, 0.007); f.rotation.z = 0.12; for (const s of [-1, 1]) maille(geoTour([[0, 0], [0.05, 0.012], [0.065, 0.035]]), matiere('#e0b35c', { double: true }), s * 0.14, 0.16 + s * 0.018, 0, g) },
    cadenas(g) { boite(0.19, 0.16, 0.08, '#e0b35c', 0, 0, 0, g, 0.03, { rugueux: 0.45 }); maille(geoTore(0.062, 0.018, Math.PI), matiere('#a9a7b3', { rugueux: 0.4 }), 0, 0.16, 0, g); boule(0.02, '#4a3a3a', 0, 0.09, 0.04, g) },
    lunettes(g) { for (const s of [-1, 1]) maille(geoTore(0.065, 0.013), matiere('#7c4a3a'), s * 0.085, 0.08, 0.05, g); boite(0.05, 0.014, 0.014, '#7c4a3a', 0, 0.08, 0.05, g, 0.006); for (const s of [-1, 1]) boite(0.012, 0.012, 0.16, '#7c4a3a', s * 0.15, 0.08, -0.03, g, 0.005) },
    cafe(g) { boite(0.2, 0.25, 0.12, '#8a5a3e', 0, 0, 0, g, 0.03); boite(0.2, 0.045, 0.05, '#7a4d34', 0, 0.235, 0, g, 0.015); boite(0.13, 0.12, 0.012, '#fbf3e4', 0, 0.06, 0.058, g, 0.01); const b = boule(0.03, '#5a3826', 0, 0.12, 0.066, g); b.scale.set(0.75, 1.1, 0.4); boite(0.008, 0.05, 0.008, '#8a5a3e', 0, 0.095, 0.077, g, 0.003); for (const [x, z] of [[0.15, 0.06], [0.17, -0.01]]) boule(0.02, '#5a3826', x, 0.015, z, g).scale.set(1.2, 0.7, 0.8) },
    sablier(g) { for (const y of [0, 0.25]) cyl(0.09, 0.09, 0.022, '#8d5f45', 0, y, 0, g); maille(geoTour([[0, 0], [0.07, 0.01], [0.06, 0.07], [0.012, 0.115], [0.06, 0.16], [0.07, 0.22], [0, 0.23]]), matiere('#e9f2f0', { opacite: 0.55 }), 0, 0.02, 0, g); maille(geoTour([[0, 0], [0.058, 0.004], [0.03, 0.05], [0, 0.07]]), matiere('#f0b445'), 0, 0.03, 0, g) },
    engrenages(g) { for (const [x, y, t, c, n, a] of [[-0.055, 0.11, 0.075, '#cf925a', 8, 0.1], [0.09, 0.2, 0.055, '#718f88', 6, 0.3]]) { const q = groupe(x, y, 0, g); q.rotation.z = a; maille(geoCyl(t, t, 0.045, 24), matiere(c, { rugueux: 0.5 }), 0, 0, 0, q).rotation.x = Math.PI / 2; for (let i = 0; i < n; i++) { const d = groupe(0, 0, 0, q); d.rotation.z = i * Math.PI * 2 / n; boite(0.034, 0.034, 0.045, c, 0, t - 0.004, 0, d, 0.007, { rugueux: 0.5 }) } const m = maille(geoCyl(t * 0.35, t * 0.35, 0.05, 16), matiere('#fbf3e4'), 0, 0, 0, q); m.rotation.x = Math.PI / 2 } boite(0.26, 0.025, 0.1, '#8a5a3e', 0, 0, 0, g, 0.01) },
  }

  window.Meubles = { tableau, L, H, P, FOND, ACIER, CLAIR, foyer, piece, bureau, bacPlantes, OBJETS, tasse, plante }
})()
