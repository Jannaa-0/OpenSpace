// OpenSpace 3 — le monde : une maison de poupée sur une colline, vue en coupe.
// Chaque chantier est une pièce, et la maison pousse avec eux. Le ciel suit la
// vraie heure, et le temps qu'il fait suit la vraie saison.
;(function () {
  'use strict'
  const T = window.THREE, O = window.Outils, M = window.Meubles, J = window.Jeu
  const { couleur, matiere, maille, boite, cyl, boule, groupe, geoTour, geoCyl, geoBoule, geoTore, geoBoite, lueur, ombrePied, hasard, melange, douceur, rebond, jeter } = O
  const { L, H, P } = M
  const PAS_X = L + 0.16, PAS_Y = H + 0.18

  // L'ordre dans lequel la maison pousse : [colonne, étage]. Jamais de trou.
  const PLANS = [[1, 0], [0, 1], [1, 1], [-1, 0], [2, 0], [-1, 1], [2, 1], [0, 2], [1, 2], [-1, 2], [2, 2], [0, 3]]
  const POSTES = [[0.15, -0.55], [1.55, -0.55], [-1.15, -0.55], [-1.75, 0.75], [1.8, 0.85]]
  const MAX_POSTES = POSTES.length

  let rendu, scene, camera, conteneur, monde, exterieur, toits, vivants, neige
  let hote = null
  const lumieres = {}
  const pieces = new Map()     // clé → { g, x, y, cle, signature, naissance, lampe }
  const lumignons = new Map()  // id → { l, zone, poste, x, z, but, ... }
  const etat = { souvenirs: [], reste: 6, courrier: 0, eteinte: false, heure: null, saison: null, calme: false, cachee: false }
  const refs = {}
  const suites = { clic: null, survol: null, image: null }
  let guide = null

  // ---------------------------------------------------------------------------
  //  Le ciel
  // ---------------------------------------------------------------------------
  const CIELS = [
    { h: 0,    haut: '#1a1f47', bas: '#4c4674', loin: '#2b2f5c', amb: ['#8d98dc', 0.5], sol: ['#a9b8ff', 0.42], nuit: 1 },
    { h: 5.5,  haut: '#232a59', bas: '#735a86', loin: '#363a69', amb: ['#959de0', 0.52], sol: ['#b9b8f5', 0.4], nuit: 1 },
    { h: 7.6,  haut: '#7f9cc4', bas: '#f6c3a4', loin: '#8b93b8', amb: ['#d9c6d8', 0.62], sol: ['#ffc59a', 0.75], nuit: 0.35 },
    { h: 10,   haut: '#a5cbdc', bas: '#f3ecd9', loin: '#a9c4c9', amb: ['#e6ecf0', 0.72], sol: ['#fff0d4', 0.95], nuit: 0 },
    { h: 15,   haut: '#a3c4da', bas: '#f9e6c6', loin: '#a8bdc8', amb: ['#eae4e4', 0.7], sol: ['#ffe6bd', 0.95], nuit: 0 },
    { h: 18.4, haut: '#5a5f9b', bas: '#f3a383', loin: '#77709c', amb: ['#c5aecb', 0.58], sol: ['#ffae85', 0.7], nuit: 0.5 },
    { h: 20.2, haut: '#262c5b', bas: '#79598a', loin: '#3a3b6b', amb: ['#979ddc', 0.52], sol: ['#b5b7f7', 0.42], nuit: 1 },
    { h: 24,   haut: '#1a1f47', bas: '#4c4674', loin: '#2b2f5c', amb: ['#8d98dc', 0.5], sol: ['#a9b8ff', 0.42], nuit: 1 },
  ]
  const saisonDe = d => { const m = d.getMonth(); return m === 11 || m < 2 ? 'hiver' : m < 5 ? 'printemps' : m < 8 ? 'ete' : 'automne' }
  const saison = () => etat.saison || saisonDe(new Date())
  function heure() {
    if (etat.eteinte) return 22
    if (etat.aube !== undefined) return etat.aube % 24
    if (etat.heure !== null) return etat.heure
    const d = new Date()
    return d.getHours() + d.getMinutes() / 60
  }
  /** En hiver, le soir tombe tôt ; en été, tard. */
  function heureDuCiel(h) {
    const d = { hiver: 1.5, printemps: -0.8, ete: -2, automne: 0 }[saison()]
    if (h <= 13) return h - (d > 0 ? d * 0.45 * Math.min(1, h / 6) * (h < 10 ? 1 : (13 - h) / 3) : 0)
    const k = Math.min(1, (h - 13) / 2) * Math.min(1, (24 - h) / 2)
    return Math.min(24, h + d * k)
  }
  const TERRES = { hiver: '#e9eef8', printemps: '#a9c78f', ete: '#93b878', automne: '#c4a868' }
  let ciel = null
  const matCiel = new T.MeshBasicMaterial({ toneMapped: false })
  const matLoin = [0, 1, 2].map(() => new T.MeshBasicMaterial({ toneMapped: false }))

  function peindreCiel(force) {
    const h = heureDuCiel(heure())
    const i = Math.max(0, CIELS.findIndex((c, k) => k && h <= c.h) - 1)
    const a = CIELS[i], b = CIELS[i + 1] || a, k = b === a ? 0 : (h - a.h) / (b.h - a.h)
    const mix = (x, y) => new T.Color(x).lerp(new T.Color(y), k)
    const haut = mix(a.haut, b.haut), bas = mix(a.bas, b.bas), loin = mix(a.loin, b.loin), nuit = melange(a.nuit, b.nuit, k)
    const eteinte = etat.eteinte ? 0.45 : 1
    if (etat.eteinte) { haut.lerp(new T.Color('#0c0f26'), 0.75); bas.lerp(new T.Color('#1c1d3d'), 0.8); loin.lerp(new T.Color('#14173a'), 0.75) }
    ciel = { nuit }
    conteneur.style.background = `linear-gradient(180deg, #${haut.getHexString()} 0%, #${haut.clone().lerp(bas, 0.55).getHexString()} 48%, #${bas.getHexString()} 82%)`
    document.documentElement.dataset.nuit = nuit > 0.45 || etat.eteinte ? 'oui' : 'non'
    lumieres.amb.color.copy(mix(a.amb[0], b.amb[0]).convertSRGBToLinear()); lumieres.amb.intensity = melange(a.amb[1], b.amb[1], k) * eteinte
    lumieres.soleil.color.copy(mix(a.sol[0], b.sol[0]).convertSRGBToLinear()); lumieres.soleil.intensity = melange(a.sol[1], b.sol[1], k) * (etat.eteinte ? 0.55 : 1)
    matCiel.color.copy(haut.clone().lerp(bas, 0.5).convertSRGBToLinear())
    matLoin.forEach((m, n) => m.color.copy(loin.clone().lerp(bas, 0.62 - n * 0.26).convertSRGBToLinear()))
    if (refs.etoiles) refs.etoiles.material.opacity = nuit * 0.9
    if (refs.astre) {
      const t = nuit > 0.5
      refs.astre.material.color.copy(couleur(t ? '#fdf0d0' : '#fff6da')); refs.haloAstre.material.opacity = t ? 0.28 : 0.16
      refs.astre.position.set(t ? -14.5 : 17, t ? 13 : 12.5, -34); refs.haloAstre.position.copy(refs.astre.position)
    }
    refs.nuit = nuit
  }

  // ---------------------------------------------------------------------------
  //  Dehors
  // ---------------------------------------------------------------------------
  function sapin(parent, x, z, t, neigeux, guirlande) {
    const g = groupe(x, solY(x, z) - 0.05, z, parent); g.scale.setScalar(t)
    ombrePied(2.8, 2.6, 0, 0, g, 0.32, 0.08)
    cyl(0.13, 0.17, 0.5, '#7a5140', 0, 0, 0, g)
    const a = groupe(0, 0, 0, g); a.userData.balance = 0.008
    const vert = saison() === 'automne' ? '#7d8a5c' : '#4f7a6c'
    for (let i = 0; i < 4; i++) {
      const r = 0.95 - i * 0.2, y = 0.36 + i * 0.55
      maille(geoTour([[0, 0.85], [r * 0.3, 0.55], [r * 0.72, 0.18], [r, 0], [r * 0.86, -0.05], [0, 0.02]], 22, 22), matiere(vert), 0, y, 0, a)
      if (neigeux) maille(geoTour([[0, 0.93], [r * 0.32, 0.64], [r * 0.6, 0.39], [r * 0.7, 0.27], [r * 0.6, 0.24], [r * 0.3, 0.3]], 22, 22), matiere('#f7f9ff', { lueur: 0.06 }), 0, y + 0.01, 0, a, false)
    }
    if (guirlande) for (let i = 0; i < 26; i++) {
      const k = i / 26, an = i * 1.15, r = 0.97 - k * 0.78
      const b = boule(0.045, ['#ffd27a', '#ff9d7a', '#ffe9b8'][i % 3], Math.cos(an) * r, 0.42 + k * 2.0, Math.sin(an) * r, a, { lueur: 1.7 }); b.castShadow = false
    }
    return g
  }
  const RAYON = 46
  /** La hauteur de la colline à cet endroit. */
  const solY = (x, z) => Math.sqrt(Math.max(1, RAYON * RAYON - x * x - z * z)) - RAYON

  function dehors() {
    if (exterieur) jeter(exterieur)
    exterieur = groupe(0, 0, 0, scene)
    const s = saison(), hiver = s === 'hiver'
    const terre = maille(O.garder('terre', () => new T.SphereGeometry(RAYON, 96, 64, 0, Math.PI * 2, 0, 0.75)), matiere(TERRES[s]), 0, -RAYON - 0.02, 0, exterieur, false)
    terre.receiveShadow = true
    // les collines au loin : trois silhouettes, rien de plus
    for (const [i, x, y, z, r, a] of [[0, -20, -14, -46, 19, 0.75], [0, 19, -15, -48, 21, 0.7], [1, -4, -16.5, -38, 18, 0.8], [1, 26, -14, -36, 15, 0.8], [2, -23, -13, -29, 13, 0.8], [2, 15, -14.4, -28, 13, 0.75]]) {
      const c = new T.Mesh(geoBoule(1, 48), matLoin[i]); c.scale.set(r * 1.25, r * a, r * 0.4); c.position.set(x, y, z); exterieur.add(c)
    }
    const r = hasard('etoiles'), pos = []
    for (let i = 0; i < 240; i++) pos.push((r() - 0.5) * 92, 3 + r() * 34, -44 - r() * 6)
    const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    refs.etoiles = new T.Points(ge, new T.PointsMaterial({ map: O.halo(), color: 0xfff4dc, size: 0.55, transparent: true, depthWrite: false, toneMapped: false })); exterieur.add(refs.etoiles)
    refs.astre = new T.Mesh(geoBoule(1.25, 32), new T.MeshBasicMaterial({ toneMapped: false })); exterieur.add(refs.astre)
    refs.haloAstre = lueur('#ffe9bd', 11, 0.3, exterieur)

    // les abords dépendent de la largeur de la maison
    const { x0, x1 } = etendue()
    const hz = hasard('foret')
    const fete = (() => { const d = new Date(); return (d.getMonth() === 11) || (d.getMonth() === 0 && d.getDate() < 7) })() && hiver
    ;[[x0 - 2.1, -1.7, 1.12, 0], [x0 - 4.1, -3.4, 1.4, 0], [x0 - 3.4, 0.6, 0.78, 0], [x1 + 2.3, -2.2, 1.3, 0], [x1 + 4.4, -0.8, 1.02, 0], [x1 + 1.9, 1.05, 0.86, 1], [x0 - 6.7, -1.4, 1.1, 0], [x1 + 7, -3.4, 1.5, 0], [x0 - 9, -5, 1.6, 0], [x1 + 9.6, -1.8, 1.2, 0]]
      .forEach(([x, z, t, f]) => sapin(exterieur, x, z, t * (0.94 + hz() * 0.12), hiver, f && fete))
    // le chemin, la boîte aux lettres, la lanterne
    for (let i = 0; i < 7; i++) { const x = -0.4 - i * 0.42 + Math.sin(i * 1.3) * 0.12, z = 2.75 + i * 0.62; const d = maille(geoCyl(0.32, 0.34, 0.07, 18), matiere(hiver ? '#c3bfd0' : '#cdbda6'), x, solY(x, z) + 0.015, z, exterieur); d.scale.set(1 + hz() * 0.25, 1, 0.72) }
    const bx = x0 - 0.75, bz = 2.75, b = groupe(bx, solY(bx, bz), bz, exterieur); b.rotation.y = 0.5
    ombrePied(1.1, 0.9, 0, 0, b, 0.4, 0.03)
    boite(0.13, 0.95, 0.13, '#8d5f45', 0, 0, 0, b, 0.03)
    boite(0.46, 0.36, 0.72, '#c9594c', 0, 0.92, 0, b, 0.14); boite(0.3, 0.05, 0.03, '#5b2f33', 0, 1.13, 0.36, b, 0.015)
    if (hiver) boite(0.44, 0.09, 0.66, '#f7f9ff', 0, 1.25, 0, b, 0.045)
    refs.drapeau = groupe(0.25, 1.1, -0.05, b); boite(0.03, 0.34, 0.05, '#e0b35c', 0, 0, 0, refs.drapeau, 0.01); boite(0.03, 0.13, 0.2, '#e0b35c', 0, 0.24, 0.07, refs.drapeau, 0.02)
    refs.lettreBoite = lueur('#ffd58a', 1.6, 0, b, 0, 1.2, 0.4)
    zone(b, 'boite', '', 0.95, 1.6, 1, 0, 0.8, 0)
    const lx = x1 + 0.95, lz = 2.6, l = groupe(lx, solY(lx, lz), lz, exterieur)
    cyl(0.045, 0.06, 1.45, '#454452', 0, 0, 0, l); boite(0.26, 0.32, 0.26, '#ffe2a0', 0, 1.45, 0, l, 0.06, { lueur: 1.1 }).castShadow = false
    boite(0.34, 0.06, 0.34, '#454452', 0, 1.41, 0, l, 0.02); maille(geoTour([[0, 0.17], [0.09, 0.12], [0.24, 0]]), matiere('#454452', { double: true }), 0, 1.76, 0, l)
    refs.lanterne = lueur('#ffc270', 3, 0.35, l, 0, 1.6, 0.1)
    // la lumière de la maison sur la neige
    refs.nappe = new T.Mesh(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), new T.MeshBasicMaterial({ map: O.halo(), color: couleur('#ffb060'), transparent: true, opacity: 0.2, blending: T.AdditiveBlending, depthWrite: false }))
    refs.nappe.rotation.x = -Math.PI / 2; refs.nappe.position.set((x0 + x1) / 2, 0.03, 2.7); refs.nappe.scale.set((x1 - x0) * 1.7, 6, 1); exterieur.add(refs.nappe)
    refs.drapeau.rotation.x = etat.courrier ? 0 : 1.35
    refs.drapeau.userData.vivant = refs.astre.userData.vivant = true
    O.souder(exterieur)
    faireNeige()
    peindreCiel()
  }

  /** Neige, pétales, lucioles ou feuilles : le temps qu'il fait. Jamais DANS la maison. */
  function faireNeige() {
    if (neige) { scene.remove(neige); neige.geometry.dispose(); neige.material.dispose() }
    const s = saison(), n = etat.calme ? 0 : { hiver: 420, printemps: 60, ete: 46, automne: 70 }[s]
    const pos = [], vit = [], r = hasard('neige')
    for (let i = 0; i < n; i++) { const devant = r() < 0.36; pos.push((r() - 0.5) * 44, r() * 20 - 1, devant ? 3 + r() * 6 : -3.4 - r() * 14); vit.push(0.4 + r() * 0.7, r() * 7) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    neige = new T.Points(g, new T.PointsMaterial({ map: O.halo(), color: couleur({ hiver: '#ffffff', printemps: '#ffd5da', ete: '#ffe98a', automne: '#e09a55' }[s]), size: { hiver: 0.17, printemps: 0.2, ete: 0.24, automne: 0.24 }[s], transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, blending: s === 'ete' ? T.AdditiveBlending : T.NormalBlending }))
    neige.userData = { vit, s }; neige.frustumCulled = false; scene.add(neige)
  }

  // ---------------------------------------------------------------------------
  //  La maison
  // ---------------------------------------------------------------------------
  const zones = [] // ce qu'on peut toucher
  function zone(parent, type, id, l, h, p, x, y, z) {
    const m = new T.Mesh(O.garder(['z', l, h, p].join(), () => new T.BoxGeometry(l, h, p)), new T.MeshBasicMaterial({ visible: false }))
    m.position.set(x, y, z); m.userData = { type, id }; parent.add(m); zones.push(m)
    return m
  }
  const nettoyerZones = () => { for (let i = zones.length - 1; i >= 0; i--) { let o = zones[i]; while (o.parent) o = o.parent; if (o !== scene) zones.splice(i, 1) } }

  function etendue() {
    let x0 = 0, x1 = 0, haut = 0
    for (const p of pieces.values()) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); haut = Math.max(haut, p.y) }
    return { x0: x0 * PAS_X - PAS_X / 2, x1: x1 * PAS_X + PAS_X / 2, haut: (haut + 1) * PAS_Y }
  }

  function construirePiece(cle, x, y, a, contenu) {
    const g = groupe(x * PAS_X, y * PAS_Y, 0, monde)
    const plan = O.garder('plan1', () => new T.PlaneGeometry(1, 1))
    boite(PAS_X, 0.18, P + 0.12, '#8a5e47', 0, -0.18, 0, g, 0.03)
    const sol = new T.Mesh(plan, O.eclairer(new T.MeshStandardMaterial({ map: O.parquet(a.bois), roughness: 0.75 }))); sol.rotation.x = -Math.PI / 2; sol.scale.set(L, P, 1); sol.position.y = 0.004; sol.receiveShadow = true; g.add(sol)
    const mur = (l, px, pz, ry) => {
      const m = new T.Mesh(plan, O.eclairer(new T.MeshStandardMaterial({ map: O.papierPeint(a, l, H), roughness: 0.95 })))
      m.scale.set(l, H, 1); m.position.set(px, H / 2, pz); m.rotation.y = ry; m.receiveShadow = true; g.add(m)
    }
    mur(L, 0, -P / 2 + 0.03, 0); mur(P, -L / 2, 0, Math.PI / 2); mur(P, L / 2, 0, -Math.PI / 2)
    // la plinthe et la moulure, sur les trois murs
    for (const [h, y0, e] of [[0.16, 0, 0.05], [0.07, H - 0.1, 0.06]]) {
      boite(L, h, e, '#fbeedb', 0, y0, -P / 2 + 0.05, g, 0.012)
      for (const s of [-1, 1]) boite(e, h, P - 0.12, '#fbeedb', s * (L / 2 - 0.02), y0, -0.06, g, 0.012)
    }
    const plafond = new T.Mesh(plan, matiere('#e9d3b4')); plafond.rotation.x = Math.PI / 2; plafond.scale.set(L, P, 1); plafond.position.y = H - 0.002; g.add(plafond)
    contenu(g)
    if (cle === 'foyer') for (const x of [refs.stere, refs.vapeur, refs.radio, ...refs.flammes]) x.userData.vivant = true
    O.souder(g)
    zone(g, 'piece', cle, L, H, 0.1, 0, H / 2, -P / 2)
    return { g }
  }

  /** Les murs extérieurs et les toits : refaits dès que la maison change de forme. */
  function construireToits() {
    if (toits) jeter(toits)
    toits = groupe(0, 0, 0, monde)
    const pris = new Map() // colonne → nombre d'étages
    for (const p of pieces.values()) pris.set(p.x, Math.max(pris.get(p.x) || 0, p.y + 1))
    O.allumerPieces(Object.fromEntries(pris))
    const hiver = saison() === 'hiver', TUILE = '#4f6f7e', CREPI = '#f1e2cb'
    const prof = P + 0.16, demi = prof / 2 + 0.42, haut = 1.72, pente = Math.atan2(haut, demi), long = Math.hypot(haut, demi)
    for (const [x, n] of pris) {
      const cx = x * PAS_X, base = n * PAS_Y - 0.18
      boite(PAS_X + 0.02, 0.2, prof, '#8a5e47', cx, base, 0, toits, 0.03)
      boite(PAS_X, base, 0.12, CREPI, cx, 0, -P / 2 - 0.04, toits, 0.02)
      if (x !== 9) boite(PAS_X + 0.16, 0.36, P + 0.34, '#a59a96', cx, -0.52, 0, toits, 0.07)
      for (const s of [-1, 1]) {
        const v = pris.get(x + s) || 0
        if (v < n) {
          const h = (n - v) * PAS_Y, y0 = v * PAS_Y - 0.18
          boite(0.12, h, prof, CREPI, cx + s * (PAS_X / 2 + 0.03), y0, 0, toits, 0.03)
          boite(0.17, h, 0.16, '#8a5e47', cx + s * (PAS_X / 2 + 0.03), y0, P / 2 + 0.02, toits, 0.04)
          // le pignon
          const f = new T.Shape(); f.moveTo(-prof / 2, 0); f.lineTo(prof / 2, 0); f.lineTo(0, haut * prof / 2 / demi); f.closePath()
          const m = maille(new T.ExtrudeGeometry(f, { depth: 0.12, bevelEnabled: false }), matiere(CREPI), cx + s * (PAS_X / 2 + 0.03) - 0.06, base + 0.18, 0, toits); m.rotation.y = Math.PI / 2
        }
        if (n > v || s < 0) { /* un poteau par séparation */ boite(0.17, Math.min(n, v || n) * PAS_Y, 0.14, '#8a5e47', cx + s * PAS_X / 2, -0.18, P / 2 + 0.03, toits, 0.04) }
      }
      // le toit : d'un seul tenant pour les colonnes voisines de même hauteur
      if ((pris.get(x - 1) || 0) !== n) {
        let fin = x; while ((pris.get(fin + 1) || 0) === n) fin++
        const g = (pris.get(x - 1) || 0) < n ? 0.38 : 0, d = (pris.get(fin + 1) || 0) < n ? 0.38 : 0
        const lt = (fin - x + 1) * PAS_X + g + d, ct = (x + fin) / 2 * PAS_X + (d - g) / 2
        for (const s of [-1, 1]) {
          const pan = groupe(ct, base + 0.18 + haut / 2 - 0.02, s * demi / 2, toits); pan.rotation.x = s * pente
          boite(lt, 0.16, long + 0.1, TUILE, 0, 0, 0, pan, 0.05)
          for (let i = 0; i < 6; i++) boite(lt + 0.01, 0.09, 0.4, i % 2 ? '#577a89' : '#4a6876', 0, 0.12, -long / 2 + 0.22 + i * (long - 0.36) / 5, pan, 0.045)
          if (hiver) {
            boite(lt + 0.05, 0.16, long * 0.8, matiere('#f7f9ff', { lueur: 0.05 }), 0, 0.18, -s * long * 0.11, pan, 0.08)
            const nb = Math.round(lt * 1.15)
            for (let i = 0; i < nb; i++) { const b = boule(0.24, '#f7f9ff', -lt / 2 + 0.35 + i * (lt - 0.7) / (nb - 1), 0.24, s * (long * 0.29 + Math.sin(i * 2.1 + x) * 0.09), pan, { lueur: 0.05 }); b.scale.set(2.1, 0.36, 1) }
          }
        }
        const f = maille(geoCyl(0.1, 0.1, 1, 14), matiere(hiver ? '#f7f9ff' : '#577a89'), ct, base + haut + 0.33, 0, toits); f.rotation.z = Math.PI / 2; f.scale.set(1.35, lt, 1.35)
      }
      // la lucarne, ronde et allumée
      const lu = groupe(cx + (x === 0 ? 0.85 : 0), base + 0.98, demi * 0.5 + 0.72, toits)
      const o = maille(geoCyl(0.46, 0.46, 1.1, 30), matiere(CREPI), 0, 0, -0.4, lu); o.rotation.x = Math.PI / 2
      const v = maille(geoCyl(0.33, 0.33, 0.06, 30), matiere('#ffdc97', { lueur: 1.05 }), 0, 0, 0.14, lu, false); v.rotation.x = Math.PI / 2
      maille(geoTore(0.37, 0.06), matiere('#8a5e47'), 0, 0, 0.17, lu); boite(0.04, 0.66, 0.04, '#8a5e47', 0, -0.33, 0.18, lu, 0.01); boite(0.66, 0.04, 0.04, '#8a5e47', 0, -0.02, 0.18, lu, 0.01)
      const ch = maille(geoCyl(0.6, 0.6, 1.25, 30), matiere(hiver ? '#f7f9ff' : TUILE), 0, 0.13, -0.46, lu); ch.rotation.x = Math.PI / 2; ch.scale.set(1, 1, 0.93)
      if (x === 0) { // la cheminée, au-dessus du poêle
        const c = groupe(-1.75, base + 0.95, -0.95, toits)
        boite(0.62, 1.85, 0.62, '#b9806a', 0, 0, 0, c, 0.05); boite(0.76, 0.16, 0.76, '#a06a58', 0, 1.75, 0, c, 0.05); cyl(0.17, 0.2, 0.26, '#c9795f', 0, 1.9, 0, c)
        if (hiver) boite(0.74, 0.1, 0.74, '#f7f9ff', 0, 1.88, 0, c, 0.05)
        refs.fumee = [0, 1, 2, 3, 4, 5].map(i => { const s = new T.Sprite(new T.SpriteMaterial({ map: O.halo(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); c.add(s); s.userData.k = i / 6; return s })
      }
    }
    O.souder(toits)
  }

  function poserBuches() {
    const g = refs.stere; if (!g) return
    while (g.children.length) g.remove(g.children[0])
    ombrePied(1, 0.95, 0, 0, g, 0.42)
    const n = Math.max(0, Math.min(10, Math.round(etat.reste)))
    let i = 0
    for (let rang = 0; rang < 4 && i < n; rang++) for (let k = 0; k < 4 - rang && i < n; k++, i++) M.buche(g, -0.33 + rang * 0.11 + k * 0.215, 0.11 + rang * 0.185, 0, i)
  }
  function poserSouvenirs(nouveau) {
    const e = refs.etagere; if (!e) return
    if (refs.objets) for (const o of refs.objets.values()) e.remove(o.g)
    refs.objets = new Map()
    J.SOUVENIRS.forEach((s, i) => {
      if (!etat.souvenirs.includes(s.cle)) return
      const g = groupe(-0.74 + (i % 4) * 0.49, [2.31, 1.75, 1.19][Math.floor(i / 4)], 0.17, e)
      M.OBJETS[s.cle](g); refs.objets.set(s.cle, { g, ne: s.cle === nouveau ? temps : -9 })
    })
  }

  /**
   * Dessine la maison. d = { pieces:[{cle}], ambiances, souvenirs, reste, courrier }.
   * Seules les pièces qui ont changé sont refaites ; les nouvelles poussent.
   */
  function definir(d) {
    const avant = [...pieces.values()].map(p => p.x + ',' + p.y).sort().join()
    const premiere = pieces.size === 0
    if (d.souvenirs) etat.souvenirs = d.souvenirs
    if (typeof d.reste === 'number') etat.reste = d.reste
    if (typeof d.courrier === 'number') etat.courrier = d.courrier
    if (!pieces.has('foyer')) {
      const p = construirePiece('foyer', 0, 0, { ...J.AMBIANCES.miel, mur: '#e9c594', motif: '#dfb67f' }, g => {
        M.foyer(g, matCiel, refs)
        zone(g, 'poele', '', 1.5, 2.2, 1.3, -1.75, 1.1, -0.9); zone(g, 'etagere', '', 2.1, 1.7, 0.5, 1.55, 1.85, -1.7)
      })
      for (let i = 0; i < 3; i++) refs.vapeur.add(new T.Sprite(new T.SpriteMaterial({ map: O.halo(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })))
      refs.radio.updateMatrixWorld(); zone(refs.radio, 'radio', '', 0.6, 0.5, 0.4, 0, 0.2, 0)
      pieces.set('foyer', { ...p, x: 0, y: 0, cle: 'foyer', signature: 'foyer', ne: premiere ? -9 : temps })
    }
    if (d.pieces) {
      const voulues = new Set(['foyer', ...d.pieces.map(p => p.cle)])
      for (const [cle, p] of pieces) if (!voulues.has(cle)) { jeter(p.g); pieces.delete(cle) }
      d.pieces.slice(0, PLANS.length).forEach((q, i) => {
        const [x, y] = PLANS[i], a = (d.ambiances && d.ambiances[q.cle]) || J.AMBIANCE_DEPART[q.cle] || Object.keys(J.AMBIANCES)[(i * 2) % 6]
        const signature = [x, y, a].join(), la = pieces.get(q.cle)
        if (la && la.signature === signature) return
        if (la) { for (const u of lumignons.values()) if (u.zone === q.cle) la.g.remove(u.l.g); jeter(la.g) }
        const p = construirePiece(q.cle, x, y, J.AMBIANCES[a], g => M.piece(g, q.cle, J.AMBIANCES[a], matCiel))
        pieces.set(q.cle, { ...p, x, y, cle: q.cle, ambiance: a, signature, ne: la || premiere ? -9 : temps, bureaux: [] })
        for (const u of lumignons.values()) if (u.zone === q.cle) p.g.add(u.l.g)
      })
    }
    poserBuches(); poserSouvenirs()
    const apres = [...pieces.values()].map(p => p.x + ',' + p.y).sort().join()
    if (avant !== apres || premiere) { construireToits(); dehors() }
    meublerBureaux(); nettoyerZones(); peindreCiel()
    if (refs.drapeau) refs.drapeau.userData.but = etat.courrier ? 0 : 1.35
  }

  function meublerBureaux() {
    for (const p of pieces.values()) {
      if (p.cle === 'foyer') continue
      const la = [...lumignons.values()].filter(u => u.zone === p.cle && u.poste < MAX_POSTES)
      const signature = la.map(u => u.poste).sort().join()
      if (p.sigBureaux === signature) continue
      p.sigBureaux = signature
      for (const b of p.bureaux || []) jeter(b.g)
      p.bureaux = []
      for (const u of la) { const [x, z] = POSTES[u.poste]; const b = M.bureau(p.g, x, z, J.AMBIANCES[p.ambiance].bois, u.id); O.souder(b.g); b.poste = u.poste; p.bureaux.push(b) }
    }
  }

  // ---------------------------------------------------------------------------
  //  Les habitants
  // ---------------------------------------------------------------------------
  /** equipe = [{ id, zone, allure, travaille }] */
  function peupler(equipe) {
    const voulus = new Set(equipe.map(c => c.id))
    for (const [id, u] of lumignons) if (!voulus.has(id)) { jeter(u.l.g); lumignons.delete(id) }
    for (const c of equipe) {
      const p = pieces.get(c.zone); if (!p) continue
      const sig = c.allure.teinte + c.allure.accessoire
      let u = lumignons.get(c.id)
      if (u && u.sig !== sig) { const n = window.Lumignons.creer(c.allure); n.g.position.copy(u.l.g.position); n.g.rotation.copy(u.l.g.rotation); n.courrier(u.l.enveloppe.visible); n.travailler(u.mode === 'travail'); jeter(u.l.g); u.l = n; u.sig = sig; p.g.add(n.g); marquer(u); n.sauter() }
      if (!u) {
        const pris = [...lumignons.values()].filter(v => v.zone === c.zone).map(v => v.poste)
        let poste = 0; while (pris.includes(poste)) poste++
        const r = hasard(c.id)
        u = { id: c.id, zone: c.zone, poste, sig, l: window.Lumignons.creer(c.allure), x: [-0.95, 0.55, 1.5, -1.8, 2.1][poste % 5], z: 0.8 + r() * 0.6, mode: 'repos', attente: 4 + r() * 8, ne: etat.prete ? temps : -9 }
        u.bx = u.x; u.bz = u.z; u.l.g.position.set(u.x, 0, u.z)
        p.g.add(u.l.g); lumignons.set(c.id, u); marquer(u)
      }
      if (c.travaille && u.mode !== 'travail') travailler(c.id, true)
    }
    meublerBureaux(); nettoyerZones()
    etat.prete = true
  }
  function marquer(u) { u.l.cible.userData = { type: 'lumignon', id: u.id }; zones.push(u.l.cible) }

  function travailler(id, oui) {
    const u = lumignons.get(id); if (!u) return
    u.mode = oui ? 'travail' : 'repos'
    if (oui) {
      u.l.courrier(false); u.l.etat.dort = false
      const [x, z] = POSTES[Math.min(u.poste, MAX_POSTES - 1)]
      u.bx = x; u.bz = z - 0.52
      // on passe par le côté du bureau, pas à travers
      u.via = u.z > z ? [x - 0.86, z + 0.35, x - 0.8, z - 0.5] : null
    } else { u.l.travailler(false); u.via = null; const [x, z] = POSTES[Math.min(u.poste, MAX_POSTES - 1)]; u.via = [x - 0.8, z - 0.5, x - 0.86, z + 0.35]; u.bx = x * 0.7; u.bz = 1.15; u.attente = 5 }
  }
  const courrier = (id, oui) => { const u = lumignons.get(id); if (u) { u.l.courrier(oui); if (oui) u.l.sauter() } }

  /** Un endroit où aller, à distance des autres habitants de la pièce. */
  function placeLibre(u) {
    const autres = [...lumignons.values()].filter(v => v !== u && v.zone === u.zone)
    let mieux = [u.x, u.z], score = -1
    for (let i = 0; i < 8; i++) {
      const p = [-1.7 + Math.random() * 3.4, 0.65 + Math.random() * 0.95]
      const s = Math.min(3, ...autres.map(v => Math.abs(v.bx - p[0]) + Math.abs(v.bz - p[1]) * 0.4))
      if (s > score) { score = s; mieux = p }
    }
    return mieux
  }
  function vivre(u, t, dt) {
    const g = u.l.g
    let cx = u.bx, cz = u.bz
    if (u.via && u.via.length) { cx = u.via[0]; cz = u.via[1] }
    const dx = cx - u.x, dz = cz - u.z, d = Math.hypot(dx, dz)
    if (d > 0.05) {
      const v = Math.min(d, dt * (u.mode === 'travail' ? 1.75 : 0.85))
      u.x += dx / d * v; u.z += dz / d * v
      u.l.etat.marche = melange(u.l.etat.marche, 1, Math.min(1, dt * 8))
      tourner(g, Math.atan2(dx, dz), dt * 8)
    } else if (u.via && u.via.length) u.via.splice(0, 2)
    else {
      u.l.etat.marche = melange(u.l.etat.marche, 0, Math.min(1, dt * 8))
      tourner(g, u.face || 0, dt * 5)
      if (u.mode === 'travail') { if (!u.assis) { u.assis = true; u.l.travailler(true) } } else {
        u.attente -= dt
        const h = heure(), tard = u !== guide && (h >= 23 || h < 6.5) && !u.l.enveloppe.visible && t > (u.reveil || 0)
        if (u.l.etat.dort !== tard) { u.l.etat.dort = tard; u.l.etat.but = tard ? 0.04 : u === guide ? 0.62 : 0.2 }
        if (u.attente < 0 && !tard && !u.l.enveloppe.visible && u.l !== (guide && guide.l)) { u.attente = 5 + Math.random() * 10; [u.bx, u.bz] = placeLibre(u); u.face = (Math.random() - 0.5) * 0.9 }
      }
    }
    if (u.mode !== 'travail') u.assis = false
    const ne = u.ne > 0 ? rebond((t - u.ne) / 1.1) : 1
    u.y = melange(u.y || 0, u.assis ? 0.25 : 0, Math.min(1, dt * 7)); g.position.set(u.x, u.y, u.z)
    if (u.ne > 0) g.scale.setScalar(Math.max(0.001, ne))
    u.l.animer(t, dt)
    const p = pieces.get(u.zone), b = p && p.bureaux && p.bureaux.find(q => q.poste === u.poste)
    if (b) b.halo.material.opacity = melange(b.halo.material.opacity, u.assis ? 0.75 : 0.16, Math.min(1, dt * 3))
  }
  function tourner(g, vers, k) { let d = vers - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y += d * Math.min(1, k) }

  function accueillirGuide() {
    if (guide) return
    guide = { id: 'meche', l: window.Lumignons.creer({}, { guide: true }), x: -0.45, z: 0.35, bx: -0.45, bz: 0.35, mode: 'repos', attente: 1e9, face: 0.25, zone: 'foyer' }
    guide.l.cible.userData = { type: 'guide', id: 'meche' }; zones.push(guide.l.cible)
    ;(pieces.get('foyer') ? pieces.get('foyer').g : scene).add(guide.l.g)
  }

  // ---------------------------------------------------------------------------
  //  La caméra : toujours douce, toujours un peu à droite et un peu au-dessus
  // ---------------------------------------------------------------------------
  const cam = { type: 'maison', cle: '', tx: 0, ty: 2, tz: 0, d: 26, yaw: 0.36, pitch: 0.13, libreYaw: 0, librePitch: 0, zoom: 1, decal: 0, decalBut: 0, bas: 0, basBut: 0, pret: false }
  function objectif() {
    const asp = camera.aspect * (1 - Math.abs(cam.decalBut) * 2), tan = Math.tan(camera.fov * Math.PI / 360)
    const cadrer = (l, h) => Math.max(h / 2 / tan / (1 - cam.basBut * 1.5), l / 2 / tan / Math.max(0.35, asp))
    const p = pieces.get(cam.cle)
    if (cam.type === 'intro') return { x: 0, y: 0.75, z: 3.4, d: 8.4, yaw: 0.12, pitch: 0.07 }
    if (cam.type === 'etagere') return { x: 1.5, y: 1.7, z: -1.6, d: cadrer(3, 2.5), yaw: 0.12, pitch: 0.04 }
    if (cam.type === 'poele') return { x: -1.35, y: 0.95, z: -0.6, d: cadrer(3, 2.6), yaw: 0.2, pitch: 0.05 }
    if (cam.type === 'guide' && guide) return { x: guide.x + 0.1, y: 0.85, z: guide.z, d: cadrer(3.4, 2.3), yaw: 0.2, pitch: 0.06 }
    if (cam.type === 'lumignon' && lumignons.get(cam.cle)) { const u = lumignons.get(cam.cle), q = pieces.get(u.zone); return { x: q.x * PAS_X + u.x, y: q.y * PAS_Y + 0.8, z: u.z, d: cadrer(3.5, 2.35), yaw: 0.2, pitch: 0.07 } }
    if (cam.type === 'piece' && p) return { x: p.x * PAS_X, y: p.y * PAS_Y + H * 0.47, z: 0, d: cadrer(L * 1.12, H * 1.16) + P / 2, yaw: 0.2, pitch: 0.075 }
    if (cam.type === 'creation' && p) return { x: p.x * PAS_X, y: p.y * PAS_Y + 0.82, z: 1.15, d: cadrer(3.2, 2.5), yaw: 0.12, pitch: 0.06 }
    const e = etendue()
    return { x: (e.x0 + e.x1) / 2, y: e.haut / 2 + 0.95, z: 0, d: cadrer((e.x1 - e.x0) + 5.6, e.haut + 5.9) + 1.5, yaw: 0.25, pitch: 0.11 }
  }
  function viser(dt) {
    const o = objectif(), k = cam.pret ? 1 - Math.exp(-dt * (cam.type === 'maison' ? 2.4 : 3.1)) : 1
    cam.pret = true
    cam.tx = melange(cam.tx, o.x, k); cam.ty = melange(cam.ty, o.y, k); cam.tz = melange(cam.tz, o.z, k)
    cam.d = melange(cam.d, o.d * cam.zoom, k); cam.yaw = melange(cam.yaw, o.yaw + cam.libreYaw, k * 1.4 > 1 ? 1 : k * 1.4); cam.pitch = melange(cam.pitch, o.pitch + cam.librePitch, k)
    cam.decal = melange(cam.decal, cam.decalBut, k)
    camera.position.set(cam.tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.d, cam.ty + Math.sin(cam.pitch) * cam.d, cam.tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.d)
    camera.lookAt(cam.tx, cam.ty, cam.tz)
    const l = conteneur.clientWidth, h = conteneur.clientHeight
    cam.bas = melange(cam.bas, cam.basBut, k)
    camera.setViewOffset(l, h, cam.decal * l, cam.bas * h, l, h)
  }
  /** type : maison | piece | lumignon | guide | poele | etagere | creation | intro */
  function vue(type, cle = '', { decal = 0, bas = 0 } = {}) {
    if (type !== cam.type || cle !== cam.cle) { cam.libreYaw = cam.librePitch = 0; cam.zoom = 1 }
    cam.type = type; cam.cle = cle; cam.decalBut = decal; cam.basBut = bas
  }

  // ---------------------------------------------------------------------------
  //  Toucher
  // ---------------------------------------------------------------------------
  const rayon = new T.Raycaster(), souris = new T.Vector2()
  const PRIORITE = ['lumignon', 'guide', 'radio', 'poele', 'etagere', 'boite', 'piece']
  function sous(e) {
    const r = conteneur.getBoundingClientRect()
    souris.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1)
    rayon.setFromCamera(souris, camera)
    const t = rayon.intersectObjects(zones, false)
    if (!t.length || etat.eteinte) return null
    for (const p of PRIORITE) { const x = t.find(i => i.object.userData.type === p); if (x) return { ...x.object.userData } }
    return null
  }
  function brancherSouris() {
    let depart = null, bouge = false
    conteneur.addEventListener('pointerdown', e => { depart = { x: e.clientX, y: e.clientY, yaw: cam.libreYaw, pitch: cam.librePitch }; bouge = false })
    window.addEventListener('pointermove', e => {
      if (depart) {
        const dx = e.clientX - depart.x, dy = e.clientY - depart.y
        if (Math.hypot(dx, dy) > 5) bouge = true
        if (bouge && cam.type !== 'intro') { cam.libreYaw = Math.max(-0.95, Math.min(0.55, depart.yaw - dx * 0.0032)); cam.librePitch = Math.max(-0.12, Math.min(0.45, depart.pitch + dy * 0.0024)); conteneur.style.cursor = 'grabbing' }
      } else if (e.target === rendu.domElement) { const s = sous(e); conteneur.style.cursor = s ? 'pointer' : 'grab'; if (suites.survol) suites.survol(s) }
    })
    window.addEventListener('pointerup', e => {
      if (depart && !bouge && e.target === rendu.domElement) { const s = sous(e); if (suites.clic) suites.clic(s) }
      depart = null; conteneur.style.cursor = 'grab'
    })
    conteneur.addEventListener('pointerleave', () => { if (suites.survol) suites.survol(null) })
    conteneur.addEventListener('wheel', e => { e.preventDefault(); if (cam.type !== 'intro') cam.zoom = Math.max(0.55, Math.min(1.45, cam.zoom * (1 + e.deltaY * 0.0008))) }, { passive: false })
    conteneur.addEventListener('dblclick', () => { cam.libreYaw = cam.librePitch = 0; cam.zoom = 1 })
  }

  const v3 = new T.Vector3()
  /** Où se trouve quelque chose à l'écran, en pixels. */
  function ou(type, id) {
    if (type === 'lumignon' || type === 'guide') { const u = type === 'guide' ? guide : lumignons.get(id); if (!u) return null; u.l.g.getWorldPosition(v3); v3.y += u.l.enveloppe.visible ? 1.72 : 1.42 }
    else if (type === 'piece') { const p = pieces.get(id); if (!p) return null; v3.set(p.x * PAS_X - L / 2 + 0.42, p.y * PAS_Y + H + 0.02, P / 2) }
    else return null
    v3.project(camera)
    if (v3.z > 1) return null
    return { x: (v3.x + 1) / 2 * conteneur.clientWidth, y: (1 - v3.y) / 2 * conteneur.clientHeight }
  }

  // ---------------------------------------------------------------------------
  //  Le temps qui passe
  // ---------------------------------------------------------------------------
  let temps = 0, dernier = 0, cielVu = 0, lent = 0, compte = 0
  function image(maintenant) {
    if (!etat.cachee) requestAnimationFrame(image)
    const dt = Math.min(0.05, (maintenant - dernier) / 1000 || 0.016); dernier = maintenant; temps += dt
    if (etat.aube !== undefined) { // la nuit de l'accueil file jusqu'à l'heure qu'il est vraiment
      const d = new Date(), but = etat.aubeVers || (etat.aubeVers = (h => h < 22 ? h + 24 : h)(etat.heure !== null ? etat.heure : d.getHours() + d.getMinutes() / 60))
      etat.aube = Math.min(but, etat.aube + dt * Math.max(0.8, (but - 22) / 3.2)); if (etat.aube >= but) { delete etat.aube; delete etat.aubeVers }
      peindreCiel()
    }
    if (temps - cielVu > 20) { cielVu = temps; peindreCiel() }
    const t = temps
    for (const p of pieces.values()) {
      const k = p.ne > 0 ? (t - p.ne) / 1.25 : 1
      const e = k < 1 ? Math.max(0.001, rebond(k)) : 1
      if (p.g.scale.y !== e) p.g.scale.set(0.6 + 0.4 * Math.min(1, e), e, 0.6 + 0.4 * Math.min(1, e))
    }
    lumieres.lampe.intensity = (0.55 + (refs.nuit || 0) * 0.55) * (refs.allume === undefined ? 1 : refs.allume) * (1 + Math.sin(t * 1.7) * 0.015)
    if (toits) { const n = Math.max(...[...pieces.values()].map(p => p.ne)); const k = n > 0 ? (t - n) / 1.3 : 1; toits.position.y = k < 1 ? (1 - rebond(k)) * 0.7 : 0 }
    if (refs.flammes) {
      refs.flammes.forEach((f, i) => { f.scale.y = 0.8 + Math.sin(t * (7 + i * 2.3) + i) * 0.16 + Math.sin(t * 17 + i * 5) * 0.08; f.rotation.z = Math.sin(t * 5 + i * 2) * 0.12 })
      const v = 1 + Math.sin(t * 9.3) * 0.06 + Math.sin(t * 21) * 0.04
      const a = refs.allume = melange(refs.allume === undefined ? 1 : refs.allume, etat.eteinte ? 0 : 1, Math.min(1, dt * 1.6))
      refs.feu.intensity = 1.15 * v * a; refs.halo.material.opacity = 0.4 * v * a; refs.flammes.forEach(f => { f.visible = a > 0.05 }); refs.vitre.color.copy(refs.vitreAllumee || (refs.vitreAllumee = refs.vitre.color.clone())).multiplyScalar(0.02 + a * 0.98)
      const am = O.matiere('#ffe7ae', { lueur: 1.6 }); am.emissiveIntensity = 1.6 * a; am.color.copy(am.userData.c || (am.userData.c = am.color.clone())).multiplyScalar(0.15 + a * 0.85)
      refs.vapeur.children.forEach((s, i) => { const k = (t * 0.35 + i / 3) % 1; s.position.set(k * 0.12 + Math.sin(t + i) * 0.02, k * 0.55, 0); s.scale.setScalar(0.12 + k * 0.3); s.material.opacity = Math.sin(k * Math.PI) * 0.22 * a })
    }
    if (refs.fumee) for (const s of refs.fumee) { s.userData.k = (s.userData.k + dt * 0.1) % 1; const k = s.userData.k; s.position.set(Math.sin(t * 0.6 + k * 5) * 0.16 + k * 0.75, 2.15 + k * 2.7, 0); const q = 0.45 + k * 1.5; s.scale.set(q, q, 1); s.material.opacity = Math.sin(k * Math.PI) * 0.3 }
    if (refs.nappe) refs.nappe.material.opacity = etat.eteinte ? 0 : (refs.nuit || 0) * 0.15 + 0.01
    if (refs.lanterne) refs.lanterne.material.opacity = 0.08 + (refs.nuit || 0) * 0.4 + Math.sin(t * 5) * 0.015
    if (refs.drapeau && refs.drapeau.userData.but !== undefined) refs.drapeau.rotation.x = melange(refs.drapeau.rotation.x, refs.drapeau.userData.but, Math.min(1, dt * 6))
    if (refs.lettreBoite) refs.lettreBoite.material.opacity = etat.courrier ? 0.4 + Math.sin(t * 3) * 0.12 : 0
    if (refs.objets) for (const o of refs.objets.values()) { const k = (t - o.ne) / 1.2; o.g.scale.setScalar(o.ne > 0 && k < 1 ? Math.max(0.001, rebond(k)) * 1.05 : 1); if (o.ne > 0 && k < 3) o.g.rotation.y = Math.max(0, 1 - k / 3) * 7 }
    if (refs.radio) refs.radio.rotation.z = etat.musique ? Math.sin(t * 5.2) * 0.022 : 0
    monde.traverse(o => { if (o.userData.balance) o.rotation.z = Math.sin(t * 0.9 + o.id) * o.userData.balance })
    if (guide) vivre(guide, t, dt)
    for (const u of lumignons.values()) vivre(u, t, dt)
    if (essai) essai.animer(t, dt)
    if (neige && neige.userData.vit.length) {
      const a = neige.geometry.attributes.position, { vit, s } = neige.userData
      for (let i = 0; i < a.count; i++) {
        const v = vit[i * 2], f = vit[i * 2 + 1]
        if (s === 'ete') { a.setY(i, 0.6 + (f % 2.4) + Math.sin(t * v + f) * 0.5); a.setX(i, a.getX(i) + Math.sin(t * 0.7 * v + f * 3) * dt * 0.4) } else {
          let y = a.getY(i) - dt * v * (s === 'hiver' ? 0.85 : 0.55); if (y < -1.5) y = 18
          a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t * 0.6 + f) * dt * (s === 'hiver' ? 0.22 : 0.6))
        }
      }
      a.needsUpdate = true
      if (s === 'ete') neige.material.opacity = (refs.nuit || 0) * 0.9
    }
    viser(dt)
    if (++compte % 3 === 0) rendu.shadowMap.needsUpdate = true // les ombres, une image sur trois : ça ne se voit pas
    rendu.render(scene, camera)
    if (suites.image) suites.image()
    // un ordinateur modeste ? on baisse la finesse plutôt que la fluidité
    lent = dt > 0.034 ? lent + 1 : Math.max(0, lent - 0.4)
    if (lent > 90 && rendu.getPixelRatio() > 1) { rendu.setPixelRatio(1); taille(); lent = 0 } else if (lent > 200 && rendu.shadowMap.enabled) { lumieres.soleil.castShadow = false; lent = 0 }
  }

  // le Lumignon qu'on est en train d'imaginer
  let essai = null, sigEssai = ''
  function imaginer(cle, allure) {
    const p = pieces.get(cle), sig = allure ? cle + allure.teinte + allure.accessoire : ''
    if (sig === sigEssai) return
    const avant = essai; sigEssai = sig
    if (avant) { jeter(avant.g); essai = null }
    if (!allure || !p) return
    essai = window.Lumignons.creer(allure); essai.g.position.set(0, 0.03, 1.15); essai.g.scale.setScalar(1.12); p.g.add(essai.g); essai.sauter()
  }

  function taille() {
    const l = conteneur.clientWidth, h = conteneur.clientHeight
    if (!l || !h) return
    rendu.setSize(l, h); camera.aspect = l / h; camera.updateProjectionMatrix()
  }
  function demarrer(ou) {
    conteneur = ou
    rendu = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    rendu.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1))
    rendu.outputEncoding = T.sRGBEncoding; rendu.toneMapping = T.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.12
    rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFSoftShadowMap; rendu.shadowMap.autoUpdate = false
    conteneur.appendChild(rendu.domElement)
    scene = new T.Scene(); lumieres.lampe = new T.PointLight(0xffbd78, 1, 7.4, 2); scene.add(lumieres.lampe) // la première : voir Outils.eclairer
    camera = new T.PerspectiveCamera(26, 1, 0.5, 160)
    monde = groupe(0, 0.34, 0, scene)
    lumieres.amb = new T.HemisphereLight(0xffffff, 0x9a7a6a, 0.6); scene.add(lumieres.amb)
    const s = lumieres.soleil = new T.DirectionalLight(0xffffff, 0.8); s.position.set(-9, 15, 17); s.castShadow = true
    s.shadow.mapSize.set(2048, 2048); s.shadow.radius = 5; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.03
    Object.assign(s.shadow.camera, { left: -17, right: 17, top: 17, bottom: -9, near: 1, far: 55 }); scene.add(s, s.target); s.target.position.set(2, 3, 0)
    window.addEventListener('resize', taille); taille()
    brancherSouris()
    document.addEventListener('visibilitychange', () => { const a = etat.cachee; etat.cachee = document.hidden; if (a && !etat.cachee) { dernier = performance.now(); requestAnimationFrame(image) } })
    // l'accueil commence sans maison : juste la colline, la nuit
    peindreCiel(); dehors()
    requestAnimationFrame(image)
  }
  /** L'accueil : tout est éteint, Mèche attend dans la neige. */
  function eteindre(oui) {
    if (!oui && etat.eteinte) etat.aube = 22
    etat.eteinte = oui
    if (oui) { accueillirGuide(); scene.add(guide.l.g); guide.x = guide.bx = 0; guide.z = guide.bz = 3.4; guide.l.etat.but = guide.l.etat.ardeur = 0; guide.face = 0.1; guide.sol = true } else if (guide && pieces.get('foyer')) {
      guide.sol = false; pieces.get('foyer').g.add(guide.l.g); guide.x = guide.bx = -0.45; guide.z = guide.bz = 0.35; guide.face = 0.25; guide.l.travailler(false)
    }
    peindreCiel()
  }

  // Des photos : un Lumignon ou un souvenir, pour les listes et l'étagère.
  const photos = new Map()
  function photo(cle, remplir, { y = 0.5, haut = 1.5, taille: px = 176, cote = 0.35 } = {}) {
    if (photos.has(cle)) return photos.get(cle)
    const s = new T.Scene(), c = new T.PerspectiveCamera(20, 1, 0.1, 20), d = haut / 2 / Math.tan(Math.PI / 18)
    s.add(new T.HemisphereLight(0xfff2e0, 0xc99a86, 0.75)); const k = new T.DirectionalLight(0xffe2bd, 0.95); k.position.set(-2, 3, 4); s.add(k)
    c.position.set(Math.sin(cote) * d, y + d * 0.13, Math.cos(cote) * d); c.lookAt(0, y, 0)
    const g = new T.Group(); s.add(g); remplir(g)
    const cible = new T.WebGLRenderTarget(px * 2, px * 2, { encoding: T.sRGBEncoding }), avant = rendu.shadowMap.enabled
    rendu.shadowMap.enabled = false; rendu.setRenderTarget(cible); rendu.setClearColor(0, 0); rendu.clear(); rendu.render(s, c)
    const p = new Uint8Array(px * px * 16); rendu.readRenderTargetPixels(cible, 0, 0, px * 2, px * 2, p)
    rendu.setRenderTarget(null); lumieres.lampe.visible = true; rendu.shadowMap.enabled = avant; cible.dispose()
    const t = document.createElement('canvas'), f = document.createElement('canvas'); t.width = t.height = px * 2; f.width = f.height = px
    const im = new ImageData(new Uint8ClampedArray(p.buffer), px * 2, px * 2); t.getContext('2d').putImageData(im, 0, 0)
    const x = f.getContext('2d'); x.translate(0, px); x.scale(1, -1); x.imageSmoothingQuality = 'high'; x.drawImage(t, 0, 0, px, px)
    const u = f.toDataURL(); photos.set(cle, u)
    return u
  }
  const portrait = (allure, estGuide, px = 176) => photo('l' + px + (estGuide ? 'guide' : allure.teinte + allure.accessoire), g => { const l = window.Lumignons.creer(allure || {}, { guide: estGuide }); l.animer(1, 0.016); g.add(l.g) }, { y: estGuide ? 0.66 : 0.58, haut: estGuide ? 1.5 : 1.24, taille: px })
  const photoSouvenir = cle => photo('s' + cle, g => M.OBJETS[cle](g), { y: 0.13, haut: 0.42, cote: 0.45 })

  window.Monde = {
    portrait, photoSouvenir,
    demarrer, definir, peupler, vue, ou, travailler, courrier, eteindre, imaginer, accueillirGuide,
    surClic: f => { suites.clic = f }, surSurvol: f => { suites.survol = f }, surImage: f => { suites.image = f },
    sauter: id => { const u = id === 'meche' ? guide : lumignons.get(id); if (u) { u.reveil = temps + 25; u.l.sauter() } },
    flammeGuide: k => { if (guide) guide.l.etat.but = k },
    lettres: n => { etat.courrier = n; if (refs.drapeau) refs.drapeau.userData.but = n ? 0 : 1.35 },
    reserve: n => { etat.reste = n; poserBuches() },
    souvenir: (tous, nouveau) => { etat.souvenirs = tous; poserSouvenirs(nouveau) },
    musique: oui => { etat.musique = oui }, calme: oui => { etat.calme = oui; faireNeige() },
    fixer: ({ heure: h, saison: s }) => { if (h !== undefined) etat.heure = h; if (s !== undefined) { etat.saison = s; construireToits(); dehors() } peindreCiel() },
    vueActuelle: () => cam.type, posteMax: MAX_POSTES, piecesMax: PLANS.length,
    _etat: () => ({ pieces: pieces.size, lumignons: [...lumignons.values()].map(u => [u.id, u.mode, u.assis]), appels: rendu.info.render.calls, triangles: rendu.info.render.triangles }),
  }
})()
