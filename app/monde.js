// OpenSpace 3 — le monde : un open space sur une colline, vu en coupe.
// Chaque chantier est une zone, et l'immeuble pousse avec eux. Le ciel suit la
// vraie heure, et le temps qu'il fait suit la vraie saison.
;(function () {
  'use strict'
  const T = window.THREE, O = window.Outils, M = window.Meubles, J = window.Jeu, F = window.Foret
  const { couleur, matiere, maille, boite, cyl, boule, groupe, geoTour, geoCyl, geoBoule, geoTore, geoBoite, lueur, ombrePied, hasard, melange, douceur, rebond, jeter } = O
  const { L, H, P } = M, solY = F.solY
  const PAS_X = L + 0.16, PAS_Y = H + 0.18

  // L'ordre dans lequel l'open space pousse : [colonne, étage]. Jamais de trou.
  const PLANS = [[1, 0], [0, 1], [1, 1], [-1, 0], [2, 0], [-1, 1], [2, 1], [0, 2], [1, 2], [-1, 2], [2, 2], [0, 3]]
  const POSTES = [[0.15, -0.55], [1.55, -0.55], [-1.15, -0.55], [-1.75, 0.75], [1.8, 0.85]]
  const MAX_POSTES = POSTES.length

  let rendu, scene, camera, conteneur, monde, exterieur, toits, vivants, neige
  let hote = null
  const lumieres = {}
  const pieces = new Map()     // clé → { g, x, y, cle, signature, naissance, lampe }
  const collegues = new Map()  // id → { l, zone, poste, x, z, but, ... }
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
    if (refs.fenetres) refs.fenetres.opacity = Math.max(0, nuit - 0.25) * 0.62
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
  const COLLINES = [[0, -20, -14, -46, 19, 0.75], [0, 19, -15, -48, 21, 0.7], [1, -4, -16.5, -38, 18, 0.8], [1, 26, -14, -36, 15, 0.8], [2, -23, -13, -29, 13, 0.8], [2, 15, -14.4, -28, 13, 0.75]]
  function dehors() {
    if (exterieur) jeter(exterieur)
    exterieur = groupe(0, 0, 0, scene)
    const s = saison(), hiver = s === 'hiver'
    // les abords dépendent de la largeur de l'immeuble : le sol est plat dessous, et la colline commence après
    const { x0, x1 } = etendue()
    const fete = (() => { const d = new Date(); return (d.getMonth() === 11) || (d.getMonth() === 0 && d.getDate() < 7) })() && hiver
    F.planter(exterieur, { x0, x1, saison: s, fete })
    // les collines au loin : quelques silhouettes, et des arbres sur les crêtes
    for (const [i, x, y, z, r, a] of COLLINES) {
      const c = new T.Mesh(geoBoule(1, 48), matLoin[i]); c.scale.set(r * 1.25, r * a, r * 0.4); c.position.set(x, y, z); exterieur.add(c)
    }
    F.lisiere(exterieur, matLoin, COLLINES)
    refs.fenetres = F.ville(exterieur, matLoin[0])
    const r = hasard('etoiles'), pos = []
    for (let i = 0; i < 240; i++) pos.push((r() - 0.5) * 92, 3 + r() * 34, -44 - r() * 6)
    const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    refs.etoiles = new T.Points(ge, new T.PointsMaterial({ map: O.halo(), color: 0xfff4dc, size: 0.55, transparent: true, depthWrite: false, toneMapped: false })); exterieur.add(refs.etoiles)
    refs.astre = new T.Mesh(geoBoule(1.25, 32), new T.MeshBasicMaterial({ toneMapped: false })); exterieur.add(refs.astre)
    refs.haloAstre = lueur('#ffe9bd', 11, 0.3, exterieur)

    const hz = hasard('foret')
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
    // deux vélos au râtelier : certains sont venus tôt
    const vx = x1 + 2.6, vz = 3.1, v = groupe(vx, solY(vx, vz), vz, exterieur); v.rotation.y = -0.35
    boite(1.5, 0.05, 0.05, M.ACIER, 0, 0.34, -0.12, v, 0.02); for (const x of [-0.7, 0.7]) boite(0.05, 0.36, 0.05, M.ACIER, x, 0, -0.12, v, 0.02)
    ;['#c96a50', '#4c9490'].forEach((c, i) => {
      const b = groupe(-0.3 + i * 0.6, 0.24, 0.1, v); b.rotation.y = Math.PI / 2 + 0.12
      for (const x of [-0.31, 0.31]) maille(geoTore(0.215, 0.022), matiere('#33343d'), x, 0, 0, b)
      const barre = (x0, y0, x1, y1, e = 0.026) => { const l = Math.hypot(x1 - x0, y1 - y0), q = maille(geoCyl(e, e, 1, 10), matiere(c, { rugueux: 0.5 }), (x0 + x1) / 2, (y0 + y1) / 2, 0, b); q.scale.y = l; q.rotation.z = Math.atan2(x0 - x1, y1 - y0) }
      barre(-0.31, 0, -0.12, 0.34); barre(-0.12, 0.34, 0.2, 0.36); barre(-0.02, 0, 0.2, 0.36); barre(-0.31, 0, -0.02, 0); barre(-0.02, 0, -0.14, 0.42); barre(0.31, 0, 0.18, 0.46)
      boite(0.2, 0.05, 0.1, '#33343d', -0.15, 0.42, 0, b, 0.02); boite(0.03, 0.03, 0.3, '#33343d', 0.17, 0.46, 0, b, 0.012)
    })
    // la lumière des bureaux sur le sol
    refs.nappe = new T.Mesh(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), new T.MeshBasicMaterial({ map: O.halo(), color: couleur('#ffb060'), transparent: true, opacity: 0.2, blending: T.AdditiveBlending, depthWrite: false }))
    refs.nappe.rotation.x = -Math.PI / 2; refs.nappe.position.set((x0 + x1) / 2, 0.03, 2.7); refs.nappe.scale.set((x1 - x0) * 1.7, 6, 1); exterieur.add(refs.nappe)
    refs.drapeau.rotation.x = etat.courrier ? 0 : 1.35
    refs.drapeau.userData.vivant = refs.astre.userData.vivant = true
    O.souder(exterieur)
    faireNeige()
    peindreCiel()
  }

  /** Neige, pétales, lucioles ou feuilles : le temps qu'il fait. Jamais à l'intérieur. */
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
  //  L'immeuble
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

  const DALLE = '#e6dccb'
  function construirePiece(cle, x, y, a, contenu) {
    const g = groupe(x * PAS_X, y * PAS_Y, 0, monde)
    const plan = O.garder('plan1', () => new T.PlaneGeometry(1, 1))
    boite(PAS_X + 0.01, 0.18, P + 0.12, DALLE, 0, -0.18, 0, g, 0.015)
    // le même parquet partout : c'est un seul grand espace
    const sol = new T.Mesh(plan, O.eclairer(new T.MeshStandardMaterial({ map: O.parquet('#c39a6c'), roughness: 0.75 }))); sol.rotation.x = -Math.PI / 2; sol.scale.set(PAS_X, P, 1); sol.position.y = 0.004; sol.receiveShadow = true; g.add(sol)
    const mur = new T.Mesh(plan, O.eclairer(new T.MeshStandardMaterial({ map: O.mural(a, L, H), roughness: 0.95 })))
    mur.scale.set(PAS_X, H, 1); mur.position.set(0, H / 2, -P / 2 + 0.03); mur.receiveShadow = true; g.add(mur)
    boite(PAS_X, 0.1, 0.05, '#f6eddd', 0, 0, -P / 2 + 0.05, g, 0.01)
    // le plafond, et sa gaine d'aération apparente
    const plafond = new T.Mesh(plan, matiere('#e9dfd0')); plafond.rotation.x = Math.PI / 2; plafond.scale.set(PAS_X, P, 1); plafond.position.y = H - 0.002; g.add(plafond)
    const gaine = maille(geoCyl(0.11, 0.11, 1, 18), matiere('#cfc8c0', { rugueux: 0.5 }), 0, H - 0.17, -1.35, g); gaine.rotation.z = Math.PI / 2; gaine.scale.y = PAS_X
    for (const d of [-0.33, 0.33]) { const c = maille(geoTore(0.112, 0.014), matiere('#b7b0aa'), d * PAS_X, H - 0.17, -1.35, g); c.rotation.y = Math.PI / 2 }
    contenu(g)
    if (cle === 'foyer') for (const x of [refs.stere, refs.vapeur, refs.radio]) x.userData.vivant = true
    O.souder(g)
    zone(g, 'piece', cle, PAS_X, H, 0.1, 0, H / 2, -P / 2)
    return { g }
  }

  /** L'enseigne, sur le toit : lisible le jour, allumée la nuit. */
  function enseigne(parent, x, y, z) {
    const g = groupe(x, y, z, parent), l = 3.3, h = 0.82
    for (const s of [-0.36, 0, 0.36]) { boite(0.05, 0.6, 0.05, M.ACIER, s * l, 0, -0.03, g, 0.014); const j = boite(0.04, 0.8, 0.04, M.ACIER, s * l, 0, -0.4, g, 0.014); j.rotation.x = 0.5 }
    boite(l, h, 0.1, '#33405a', 0, 0.3, 0, g, 0.05); boite(l - 0.12, h - 0.12, 0.1, '#3d4c69', 0, 0.36, 0.012, g, 0.04)
    const t = new T.Mesh(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), new T.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false, map: O.toile(1024, 254, (c, L, HH) => {
      c.font = '600 168px "Sitka Text", "Palatino Linotype", Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.fillText('OpenSpace', L / 2, HH / 2 + 2)
    }) })); t.scale.set(l, h, 1); t.position.set(0, 0.3 + h / 2, 0.068); t.renderOrder = 3; g.add(t); refs.enseigne = t.material; t.userData.vivant = true
    refs.haloEnseigne = lueur('#ffc987', 1, 0.2, g, 0, 0.72, 0.1); refs.haloEnseigne.scale.set(l * 1.4, 2.1, 1); refs.haloEnseigne.material.depthTest = false // sinon il traverse l'enseigne, et n'en éclaire que la moitié
  }

  /** L'enveloppe de l'immeuble et son toit-terrasse : refaits dès qu'il change de forme. */
  function construireToits() {
    if (toits) jeter(toits)
    toits = groupe(0, 0, 0, monde)
    const pris = new Map() // colonne → nombre d'étages
    for (const p of pieces.values()) pris.set(p.x, Math.max(pris.get(p.x) || 0, p.y + 1))
    O.allumerPieces(Object.fromEntries(pris))
    const hiver = saison() === 'hiver', FACADE = '#efe5d5', neigeux = matiere('#f7f9ff', { lueur: 0.05 }), prof = P + 0.16
    const verre = matiere('#c4dbe2', { opacite: 0.2, rugueux: 0.2 }), etages = Math.max(...pris.values())
    // l'enseigne : au milieu du plus haut toit, devant la guirlande
    const cime = Math.min(...[...pris].filter(([, n]) => n === etages).map(([x]) => x)); let bout = cime; while (pris.get(bout + 1) === etages) bout++
    const xEnseigne = (cime + bout) / 2 * PAS_X
    for (const [x, n] of pris) {
      const cx = x * PAS_X, base = n * PAS_Y - 0.18
      boite(PAS_X, base, 0.12, FACADE, cx, 0, -P / 2 - 0.04, toits, 0.015)
      boite(PAS_X + 0.16, 0.36, P + 0.34, '#a8a09c', cx, -0.52, 0, toits, 0.05)
      for (const s of [-1, 1]) {
        const v = pris.get(x + s) || 0, bx = cx + s * PAS_X / 2
        // au bout du plateau : une façade vitrée
        for (let e = v; e < n; e++) {
          const y = e * PAS_Y, px = bx + s * 0.03
          const vi = maille(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), verre, px, y + H / 2, 0, toits, false); vi.rotation.y = Math.PI / 2; vi.scale.set(P, H, 1); vi.receiveShadow = false; vi.renderOrder = 4
          const vj = maille(O.garder('plan1', () => new T.PlaneGeometry(1, 1)), verre, px, y + H / 2, 0, toits, false); vj.rotation.y = -Math.PI / 2; vj.scale.set(P, H, 1); vj.receiveShadow = false; vj.renderOrder = 4
          for (let i = 0; i <= 4; i++) boite(0.07, H + 0.02, 0.06, M.ACIER, px, y, -P / 2 + 0.02 + i * (P - 0.02) / 4, toits, 0.015)
          boite(0.06, 0.05, P, M.ACIER, px, y + H * 0.7, 0, toits, 0.012); boite(0.08, 0.1, P, M.ACIER, px, y, 0, toits, 0.015)
        }
        // entre deux zones : un poteau, et un bac de plantes au lieu d'un mur
        if (s > 0) for (let e = 0; e < Math.min(n, v); e++) {
          cyl(0.1, 0.1, H, '#f3ead9', bx, e * PAS_Y, -0.75, toits)
          boite(0.14, H, 0.06, '#f3ead9', bx, e * PAS_Y, -P / 2 + 0.05, toits, 0.015)
          M.bacPlantes(toits, bx, e * PAS_Y, 0.15 + (e % 2) * 0.1, 1.35)
        }
      }
      // le toit : une terrasse, d'un seul tenant pour les colonnes voisines de même hauteur
      if ((pris.get(x - 1) || 0) !== n) {
        let fin = x; while ((pris.get(fin + 1) || 0) === n) fin++
        const g = (pris.get(x - 1) || 0) < n ? 0.14 : 0, d = (pris.get(fin + 1) || 0) < n ? 0.14 : 0
        const lt = (fin - x + 1) * PAS_X + g + d, ct = (x + fin) / 2 * PAS_X + (d - g) / 2, haut = base + 0.24
        boite(lt, 0.26, prof + 0.12, DALLE, ct, base - 0.02, 0, toits, 0.03)
        for (const z of [-1, 1]) boite(lt, 0.3, 0.14, FACADE, ct, haut - 0.02, z * (prof / 2 - 0.02), toits, 0.03)
        for (const s of [-1, 1]) if (s < 0 ? g : d) boite(0.14, 0.3, prof, FACADE, ct + s * (lt / 2 - 0.07), haut - 0.02, 0, toits, 0.03)
        if (hiver) {
          boite(lt - 0.26, 0.16, prof - 0.2, neigeux, ct, haut - 0.02, 0, toits, 0.06)
          for (const z of [-1, 1]) boite(lt + 0.03, 0.1, 0.2, neigeux, ct, haut + 0.25, z * (prof / 2 - 0.02), toits, 0.05)
          const nb = Math.round(lt * 0.9)
          for (let i = 0; i < nb; i++) { const b = boule(0.24, '#f7f9ff', ct - lt / 2 + 0.4 + i * (lt - 0.8) / (nb - 1), haut + 0.29, prof / 2 + 0.03, toits, { lueur: 0.05 }); b.scale.set(1.5, 0.34 + (i % 3) * 0.07, 0.55) }
        } else boite(lt - 0.26, 0.03, prof - 0.2, '#c7ab85', ct, haut - 0.01, 0, toits, 0.01)
        // la guirlande, d'un bout à l'autre
        const pas = Math.max(2, Math.round(lt / 2.7)), yp = haut + 1.35
        for (let i = 0; i <= pas; i++) {
          const px = ct - lt / 2 + 0.3 + i * (lt - 0.6) / pas; cyl(0.026, 0.03, 1.4, M.ACIER, px, haut, prof / 2 - 0.32, toits)
          if (i < pas) { const lp = (lt - 0.6) / pas; for (let q = 1; q < 7; q++) { const k = q / 7; boule(0.05, '#ffdc97', px + k * lp, yp - Math.sin(k * Math.PI) * 0.3, prof / 2 - 0.32, toits, { lueur: 1.05 }).castShadow = false } for (let q = 0; q < 7; q++) { const f = k => [k * lp, -Math.sin(k * Math.PI) * 0.3 + 0.05], [ax, ay] = f(q / 7), [bx, by] = f((q + 1) / 7); const c = boite(Math.hypot(bx - ax, by - ay) + 0.01, 0.014, 0.014, M.ACIER, px + (ax + bx) / 2, yp + (ay + by) / 2 - 0.007, prof / 2 - 0.32, toits, 0.004); c.rotation.z = Math.atan2(by - ay, bx - ax) } }
        }
        if (x === cime) enseigne(toits, xEnseigne, haut + (hiver ? 0.12 : 0), prof / 2 - 0.12)
      }
      // ce qu'il y a sur la terrasse
      const yt = n * PAS_Y + 0.06 + (hiver ? 0.12 : 0), k = Math.abs(x) % 2
      if (x === 0) { // la sortie d'air du coin café
        const c = groupe(-1.75, yt, -1.3, toits); boite(0.7, 0.5, 0.6, '#cfc8c0', 0, 0, 0, c, 0.05); cyl(0.13, 0.13, 0.75, '#b7b0aa', 0, 0.45, 0, c); maille(geoTour([[0.05, 0.12], [0.2, 0.06], [0.22, 0]]), matiere('#b7b0aa', { double: true }), 0, 1.22, 0, c)
        if (hiver) boite(0.68, 0.08, 0.58, neigeux, 0, 0.48, 0, c, 0.04)
        refs.fumee = [0, 1, 2, 3, 4, 5].map(i => { const s = new T.Sprite(new T.SpriteMaterial({ map: O.halo(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); c.add(s); s.userData.k = i / 6; return s })
      } else if (k) { // des panneaux solaires
        for (let i = 0; i < 2; i++) { const q = groupe(cx + (x === 1 ? 0.1 + i * 1.3 : -1.0 + i * 1.75), yt + 0.1, -0.85, toits); q.rotation.x = 0.5; boite(x === 1 ? 1.2 : 1.5, 0.06, 1.0, '#33415f', 0, 0.2, 0, q, 0.015, { rugueux: 0.35 }); for (let j = -1; j < 2; j++) boite(0.02, 0.065, 1.0, '#8d9ab5', j * (x === 1 ? 0.3 : 0.375), 0.2, 0, q, 0.005); if (hiver) boite(x === 1 ? 1.14 : 1.44, 0.07, 0.34, neigeux, 0, 0.25, 0.32, q, 0.035) }
      }
      if (!k && (n < etages || Math.abs(cx - 0.4 - xEnseigne) > 2.3)) { // une table, et un parasol
        const t = groupe(cx - 0.4, yt, 0.45, toits); cyl(0.42, 0.42, 0.05, '#a5764d', 0, 0.46, 0, t); cyl(0.03, 0.03, hiver ? 1.5 : 1.7, '#a5764d', 0, 0, 0, t)
        if (hiver) maille(geoTour([[0, 0.95], [0.05, 0.85], [0.13, 0.35], [0.07, 0]]), matiere('#c96a50'), 0, 0.72, 0, t); else maille(geoTour([[0, 0.34], [0.35, 0.24], [0.85, 0]]), matiere('#c96a50', { double: true }), 0, 1.4, 0, t)
        for (const a of [0.5, 2.6, 4.4]) cyl(0.16, 0.14, 0.26, '#cfae84', Math.cos(a) * 0.72, 0, Math.sin(a) * 0.6, t)
      }
      { const b = groupe(cx + (x === 0 ? -1.5 : 1.9), yt - 0.02, 1.1, toits); b.rotation.y = Math.PI / 2; b.scale.setScalar(0.95); M.bacPlantes(b, 0, 0, 0, 1.3) }
    }
    O.souder(toits)
  }

  /** Les tasses qui restent aujourd'hui, sur l'étagère au-dessus de la machine. */
  function poserTasses() {
    const g = refs.stere; if (!g) return
    while (g.children.length) g.remove(g.children[0])
    const n = Math.max(0, Math.min(10, Math.round(etat.reste)))
    for (let i = 0; i < n; i++) M.tasse(g, -0.48 + (i % 5) * 0.235, i < 5 ? 0.005 : 0.365, 0, ['#fbf3e4', '#d8a35c', '#718f88', '#c96a50', '#fbf3e4'][(i + (i > 4 ? 2 : 0)) % 5])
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
   * Dessine l'open space. d = { pieces:[{cle, nom}], ambiances, souvenirs, reste, courrier }.
   * Seules les zones qui ont changé sont refaites ; les nouvelles poussent.
   */
  function definir(d) {
    const avant = [...pieces.values()].map(p => p.x + ',' + p.y).sort().join()
    const premiere = pieces.size === 0
    if (d.souvenirs) etat.souvenirs = d.souvenirs
    if (typeof d.reste === 'number') etat.reste = d.reste
    if (typeof d.courrier === 'number') etat.courrier = d.courrier
    if (!pieces.has('foyer')) {
      const p = construirePiece('foyer', 0, 0, { ...J.AMBIANCES.miel, mur: '#ecdcc0', motif: '#dcc39b', dessin: 'panneaux' }, g => {
        M.foyer(g, matCiel, matLoin[2], refs)
        zone(g, 'cafe', '', 1.8, 2.3, 0.9, -1.72, 1.15, -1.3); zone(g, 'etagere', '', 2.1, 1.7, 0.5, 1.55, 1.85, -1.7)
      })
      for (let i = 0; i < 3; i++) refs.vapeur.add(new T.Sprite(new T.SpriteMaterial({ map: O.halo(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })))
      refs.radio.updateMatrixWorld(); zone(refs.radio, 'radio', '', 0.6, 0.5, 0.4, 0, 0.2, 0)
      pieces.set('foyer', { ...p, x: 0, y: 0, cle: 'foyer', signature: 'foyer', ne: premiere ? -9 : temps })
    }
    if (d.pieces) {
      const voulues = new Set(['foyer', ...d.pieces.map(p => p.cle)])
      for (const [cle, p] of pieces) if (!voulues.has(cle)) { jeter(p.g); pieces.delete(cle) }
      d.pieces.slice(0, PLANS.length).forEach((q, i) => {
        const [x, y] = PLANS[i], a = (d.ambiances && d.ambiances[q.cle]) || J.ambianceDe(q.cle, q.nom), decor = J.decorDe(q.cle, q.nom)
        const signature = [x, y, a, decor].join(), la = pieces.get(q.cle)
        if (la && la.signature === signature) return
        if (la) { for (const u of collegues.values()) if (u.zone === q.cle) la.g.remove(u.l.g); jeter(la.g) }
        const p = construirePiece(q.cle, x, y, J.AMBIANCES[a], g => M.piece(g, decor, J.AMBIANCES[a], matCiel, matLoin[2]))
        // un bureau qui arrive pousse du sol ; un bureau dont les meubles changent rebondit
        pieces.set(q.cle, { ...p, x, y, cle: q.cle, ambiance: a, decor, signature, ne: premiere || (la && la.decor === decor) ? -9 : temps - (la ? 0.45 : 0), bureaux: [] })
        for (const u of collegues.values()) if (u.zone === q.cle) p.g.add(u.l.g)
      })
    }
    poserTasses(); poserSouvenirs(); poserTableaux()
    const apres = [...pieces.values()].map(p => p.x + ',' + p.y).sort().join()
    if (avant !== apres || premiere) { construireToits(); dehors() }
    meublerBureaux(); nettoyerZones(); peindreCiel()
    if (refs.drapeau) refs.drapeau.userData.but = etat.courrier ? 0 : 1.35
  }

  /** Un bureau qui a un projet a son tableau : une carte par étape. projets = { clé : [2, 1, 0, 0] } */
  function tableaux(projets) { etat.projets = projets; poserTableaux(); nettoyerZones() }
  function poserTableaux() {
    for (const p of pieces.values()) {
      const e = (etat.projets || {})[p.cle] || [], sig = e.join('')
      if (p.cle === 'foyer' || (p.sigTableau || '') === sig) continue
      const la = p.tableau; if (la) la.t.jeter()
      p.sigTableau = sig; p.tableau = null
      if (!sig) continue
      const t = M.tableau(p.g, e); O.souder(t.g); zone(t.g, 'tableau', p.cle, 1.8, 1.3, 0.3, 0, 1.98, 0)
      p.tableau = { t, ne: !etat.prete ? -9 : la ? temps - 0.42 : temps } // il arrive en rebondissant ; une carte cochée le fait frémir
    }
  }
  function meublerBureaux() {
    for (const p of pieces.values()) {
      if (p.cle === 'foyer') continue
      const la = [...collegues.values()].filter(u => u.zone === p.cle && u.poste < MAX_POSTES)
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
  /** equipe = [{ id, zone, allure, ia, travaille }] */
  function peupler(equipe) {
    let nes = 0
    const voulus = new Set(equipe.map(c => c.id))
    for (const [id, u] of collegues) if (!voulus.has(id)) { jeter(u.l.g); collegues.delete(id) }
    for (const c of equipe) {
      const p = pieces.get(c.zone); if (!p) continue
      const allure = { ...c.allure, ia: c.ia }, sig = allure.teinte + allure.accessoire + (c.ia || '')
      let u = collegues.get(c.id)
      if (u && u.sig !== sig) { const n = window.Collegues.creer(allure); n.g.position.copy(u.l.g.position); n.g.rotation.copy(u.l.g.rotation); n.courrier(u.l.enveloppe.visible); n.travailler(u.mode === 'travail'); jeter(u.l.g); u.l = n; u.sig = sig; p.g.add(n.g); marquer(u); n.sauter() }
      if (!u) {
        const pris = [...collegues.values()].filter(v => v.zone === c.zone).map(v => v.poste)
        let poste = 0; while (pris.includes(poste)) poste++
        const r = hasard(c.id)
        u = { id: c.id, zone: c.zone, poste, sig, l: window.Collegues.creer(allure), x: [-0.95, 0.55, 1.5, -1.8, 2.1][poste % 5], z: 0.8 + r() * 0.6, mode: 'repos', attente: 4 + r() * 8, ne: etat.prete ? temps + 0.4 * nes++ : -9 } // l'un après l'autre
        // sa place habituelle est prise par quelqu'un qui s'est promené : il se met à côté
        if ([...collegues.values()].some(v => v.zone === c.zone && Math.abs(v.l.g.position.x - u.x) < 0.95)) [u.x, u.z] = placeLibre(u)
        u.bx = u.x; u.bz = u.z; u.l.g.position.set(u.x, 0, u.z)
        p.g.add(u.l.g); collegues.set(c.id, u); marquer(u)
      }
      if (c.travaille && u.mode !== 'travail') travailler(c.id, true)
    }
    meublerBureaux(); nettoyerZones()
    etat.prete = true
  }
  function marquer(u) { u.l.cible.userData = { type: 'collegue', id: u.id }; zones.push(u.l.cible) }

  function travailler(id, oui) {
    const u = collegues.get(id); if (!u) return
    u.mode = oui ? 'travail' : 'repos'
    if (oui) {
      u.l.courrier(false); u.l.etat.dort = false
      const [x, z] = POSTES[Math.min(u.poste, MAX_POSTES - 1)]
      u.bx = x; u.bz = z - 0.52
      // on passe par le côté du bureau, pas à travers
      u.via = u.z > z ? [x - 0.86, z + 0.35, x - 0.8, z - 0.5] : null
      degager(u)
    } else { u.l.travailler(false); u.via = null; const [x, z] = POSTES[Math.min(u.poste, MAX_POSTES - 1)]; u.via = [x - 0.8, z - 0.5, x - 0.86, z + 0.35]; u.bx = x * 0.7; u.bz = 1.15; u.attente = 5; if (enVue(u)) degager(u) }
  }
  const courrier = (id, oui) => { const u = collegues.get(id); if (u) { u.l.courrier(oui); if (oui) u.l.sauter() } }

  /** Debout en (x, z), on cacherait v, là où il est ou là où il va : la caméra regarde de face, un peu par la droite. */
  const devant = (x, z, vx, vz) => z > vz - 0.3 && Math.abs(x - vx - (z - vz) * 0.2) < 1
  const cache = (x, z, v) => devant(x, z, v.bx, v.bz) || devant(x, z, v.x, v.z)
  /** Celui qu'on regarde, et ceux qui travaillent : personne ne se plante devant. */
  const enVue = v => v.mode === 'travail' || (cam.type === 'collegue' && cam.cle === v.id)
  function degager(v) { for (const u of collegues.values()) if (u !== v && u.zone === v.zone && !enVue(u) && cache(u.bx, u.bz, v)) { [u.bx, u.bz] = placeLibre(u); u.attente = 5 + Math.random() * 10 } }
  /** Un endroit où aller, à distance des autres habitants de la pièce. */
  function placeLibre(u) {
    const autres = [...collegues.values()].filter(v => v !== u && v.zone === u.zone)
    let mieux = [u.x, u.z], score = -9
    for (let i = 0; i < 14; i++) {
      const p = [-1.7 + Math.random() * 3.4, 0.65 + Math.random() * 0.95]
      const s = Math.min(3, ...autres.map(v => Math.abs(v.bx - p[0]) + Math.abs(v.bz - p[1]) * 0.4)) - (autres.some(v => enVue(v) && cache(p[0], p[1], v)) ? 4 : 0)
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
        const h = heure(), tard = u === guide ? etat.eteinte : (h >= 23 || h < 6.5) && !u.l.enveloppe.visible && (etat.eteinte || t > (u.reveil || 0))
        if (u.l.etat.dort !== tard) { u.l.etat.dort = tard }
        if (u.attente < 0 && !tard && !u.l.enveloppe.visible && u.l !== (guide && guide.l)) { u.attente = 5 + Math.random() * 10; [u.bx, u.bz] = placeLibre(u); u.face = (Math.random() - 0.5) * 0.9 }
      }
    }
    if (u.mode !== 'travail') u.assis = false
    const ne = u.ne > 0 ? rebond((t - u.ne) / 1.1) : 1
    u.y = melange(u.y || 0, u.assis ? 0.24 : 0, Math.min(1, dt * 7)); g.position.set(u.x, u.y, u.z)
    if (u.ne > 0) g.scale.setScalar(Math.max(0.001, ne))
    u.l.animer(t, dt)
    const p = pieces.get(u.zone), b = p && p.bureaux && p.bureaux.find(q => q.poste === u.poste)
    if (b) b.halo.material.opacity = melange(b.halo.material.opacity, u.assis ? 0.34 : 0.03, Math.min(1, dt * 3))
  }
  function tourner(g, vers, k) { let d = vers - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y += d * Math.min(1, k) }

  /** Clawd réfléchit à une idée : les trois carrés, au-dessus de lui. */
  function reflechir(oui) { if (guide) guide.l.travailler(oui) }
  function accueillirGuide() {
    if (guide) return
    guide = { id: 'clawd', l: window.Collegues.creer({}, { guide: true }), x: -0.35, z: 0.45, bx: -0.35, bz: 0.45, mode: 'repos', attente: 1e9, face: 0.25, zone: 'foyer' }
    guide.l.cible.userData = { type: 'guide', id: 'clawd' }; zones.push(guide.l.cible)
    ;(pieces.get('foyer') ? pieces.get('foyer').g : scene).add(guide.l.g)
  }

  // ---------------------------------------------------------------------------
  //  La caméra : toujours douce, toujours un peu à droite et un peu au-dessus
  // ---------------------------------------------------------------------------
  const cam = { type: 'maison', cle: '', tx: 0, ty: 2, tz: 0, d: 26, yaw: 0.36, pitch: 0.13, libreYaw: 0, librePitch: 0, zoom: 1, decal: 0, decalBut: 0, bas: 0, basBut: 0, pret: false }
  function objectif() {
    // dans une petite fenêtre, la barre du bas prend plus de place : la vue remonte d'autant
    if (cam.type === 'maison') cam.basBut = Math.max(0, 95 / innerHeight - 0.115)
    const asp = camera.aspect * (1 - Math.abs(cam.decalBut) * 2), tan = Math.tan(camera.fov * Math.PI / 360)
    const cadrer = (l, h) => Math.max(h / 2 / tan / (1 - cam.basBut * 1.5), l / 2 / tan / Math.max(0.35, asp))
    const p = pieces.get(cam.cle)
    if (cam.type === 'intro') return { x: -0.55, y: 1.15, z: -0.3, d: cadrer(5, 3.3), yaw: 0.14, pitch: 0.05 }
    if (cam.type === 'etagere') return { x: 1.5, y: 1.62, z: -1.6, d: cadrer(3, 3), yaw: 0.06, pitch: 0.03 }
    if (cam.type === 'cafe') return { x: -1.55, y: 1.12, z: -1.1, d: cadrer(2.7, 3), yaw: -0.02, pitch: 0.05 }
    if (cam.type === 'guide' && guide) return { x: guide.x + 0.1, y: 0.78, z: guide.z, d: cadrer(3.4, 2.2), yaw: 0.2, pitch: 0.06 }
    if (cam.type === 'collegue' && collegues.get(cam.cle)) { const u = collegues.get(cam.cle), q = pieces.get(u.zone); return { x: q.x * PAS_X + u.x, y: q.y * PAS_Y + 0.76, z: u.z, d: cadrer(3.5, 2.25), yaw: 0.2, pitch: 0.07 } }
    if (cam.type === 'tableau' && p) return { x: p.x * PAS_X + 1.32, y: p.y * PAS_Y + 1.5, z: -0.8, d: cadrer(3.7, 2.8), yaw: 0.1, pitch: 0.05 }
    if (cam.type === 'piece' && p) return { x: p.x * PAS_X, y: p.y * PAS_Y + H * 0.47, z: 0, d: cadrer(L * 1.12, H * 1.16) + P / 2, yaw: 0.2, pitch: 0.075 }
    if (cam.type === 'creation' && p) return { x: p.x * PAS_X + (essai ? xEssai : 0), y: p.y * PAS_Y + 0.72, z: 1.15, d: cadrer(3.2, 2.3), yaw: 0.12, pitch: 0.06 }
    const e = etendue()
    return { x: (e.x0 + e.x1) / 2, y: e.haut / 2 + 0.55, z: 0, d: cadrer((e.x1 - e.x0) + 5.2, e.haut + 4.7) + 1.5, yaw: 0.25, pitch: 0.11 }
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
  /** type : maison (tout l'immeuble) | piece | tableau | collegue | guide | cafe | etagere | creation | intro */
  function vue(type, cle = '', { decal = 0, bas = 0 } = {}) {
    if (type !== cam.type || cle !== cam.cle) { cam.libreYaw = cam.librePitch = 0; cam.zoom = 1 }
    cam.type = type; cam.cle = cle; cam.decalBut = decal; cam.basBut = bas
    if (type === 'collegue' && collegues.has(cle)) degager(collegues.get(cle))
  }

  // ---------------------------------------------------------------------------
  //  Toucher
  // ---------------------------------------------------------------------------
  const rayon = new T.Raycaster(), souris = new T.Vector2()
  const PRIORITE = ['collegue', 'guide', 'radio', 'cafe', 'etagere', 'boite', 'tableau', 'piece']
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
    if (type === 'collegue' || type === 'guide') { const u = type === 'guide' ? guide : collegues.get(id); if (!u) return null; u.l.g.getWorldPosition(v3); v3.y += u.l.haut + (u.l.enveloppe.visible ? 0.75 : u.l.etat.travaille ? 0.53 : 0.25) }
    else if (type === 'piece') { const p = pieces.get(id); if (!p) return null; v3.set(p.x * PAS_X - L / 2 + 0.55, p.y * PAS_Y + H + 0.1, P / 2) }
    else if (type === 'tableau') { const p = pieces.get(id); if (!p || !p.tableau) return null; v3.set(0, p.tableau.t.haut + 0.05, 0); p.tableau.t.g.localToWorld(v3) }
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
      if (p.tableau) { const q = p.tableau.ne > 0 ? (t - p.tableau.ne) / 1.1 : 1, f = q < 1 ? Math.max(0.001, rebond(q)) : 1; if (p.tableau.t.g.scale.y !== f) p.tableau.t.g.scale.setScalar(f) }
    }
    lumieres.lampe.intensity = (0.5 + (refs.nuit || 0) * 0.75) * (refs.allume === undefined ? 1 : refs.allume) * (1 + Math.sin(t * 1.7) * 0.015)
    if (toits) { const n = Math.max(...[...pieces.values()].map(p => p.ne)); const k = n > 0 ? (t - n) / 1.3 : 1; toits.position.y = k < 1 ? (1 - rebond(k)) * 0.7 : 0 }
    if (refs.vitre) { // la machine et les lampes s'éteignent et s'allument ensemble
      const a = refs.allume = melange(refs.allume === undefined ? 1 : refs.allume, etat.eteinte ? 0 : 1, Math.min(1, dt * 2.2))
      refs.feu.intensity = 0.8 * a; refs.halo.material.opacity = 0.26 * a; refs.vitre.color.copy(refs.vitreAllumee || (refs.vitreAllumee = refs.vitre.color.clone())).multiplyScalar(0.05 + a * 0.95)
      for (const [hex, l] of [['#ffe7ae', 1.6], ['#ffdc97', 1.05]]) { const am = O.matiere(hex, { lueur: l }); am.emissiveIntensity = l * a; am.color.copy(am.userData.c || (am.userData.c = am.color.clone())).multiplyScalar(0.15 + a * 0.85) }
      refs.vapeur.children.forEach((s, i) => { const k = (t * 0.35 + i / 3) % 1; s.position.set(k * 0.06 + Math.sin(t + i) * 0.02, k * 0.42, 0); s.scale.setScalar(0.1 + k * 0.24); s.material.opacity = Math.sin(k * Math.PI) * 0.26 * a })
    }
    if (refs.enseigne) { const n = refs.nuit || 0, a = refs.allume === undefined ? 1 : refs.allume; refs.enseigne.color.copy(couleur('#f3e6cf')).lerp(couleur('#ffd98f'), n * a); refs.haloEnseigne.material.opacity = 0.34 * n * a }
    if (refs.fumee) for (const s of refs.fumee) { s.userData.k = (s.userData.k + dt * 0.1) % 1; const k = s.userData.k; s.position.set(Math.sin(t * 0.6 + k * 5) * 0.12 + k * 0.6, 1.35 + k * 1.7, 0); const q = 0.3 + k * 0.95; s.scale.set(q, q, 1); s.material.opacity = Math.sin(k * Math.PI) * 0.24 }
    if (refs.nappe) refs.nappe.material.opacity = etat.eteinte ? 0 : (refs.nuit || 0) * 0.15 + 0.01
    if (refs.lanterne) refs.lanterne.material.opacity = 0.08 + (refs.nuit || 0) * 0.4 + Math.sin(t * 5) * 0.015
    if (refs.drapeau && refs.drapeau.userData.but !== undefined) refs.drapeau.rotation.x = melange(refs.drapeau.rotation.x, refs.drapeau.userData.but, Math.min(1, dt * 6))
    if (refs.lettreBoite) refs.lettreBoite.material.opacity = etat.courrier ? 0.4 + Math.sin(t * 3) * 0.12 : 0
    if (refs.objets) for (const o of refs.objets.values()) { const k = (t - o.ne) / 1.2; o.g.scale.setScalar(o.ne > 0 && k < 1 ? Math.max(0.001, rebond(k)) * 1.05 : 1); if (o.ne > 0 && k < 3) o.g.rotation.y = Math.max(0, 1 - k / 3) * 7 }
    if (refs.radio) refs.radio.rotation.z = etat.musique ? Math.sin(t * 5.2) * 0.022 : 0
    const plein = refs.allume === undefined ? 1 : refs.allume
    monde.traverse(o => { if (o.userData.plein) o.material.opacity = o.userData.plein * plein; else if (o.userData.balance) o.rotation.z = Math.sin(t * 0.9 + o.id) * o.userData.balance })
    if (!etat.calme) F.souffler(t * 0.95)
    if (guide) vivre(guide, t, dt)
    for (const u of collegues.values()) vivre(u, t, dt)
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

  // le collègue qu'on est en train d'imaginer
  let essai = null, sigEssai = ''
  let xEssai = 0
  /** La place la plus libre du tapis, pour ne pas apparaître sur quelqu'un. */
  const coinLibre = cle => [0, -1.3, 1.3, -0.65, 0.65, 2, -2].map(x => [x, Math.min(1.1, ...[...collegues.values()].filter(u => u.zone === cle && !u.assis).map(u => Math.abs(u.x - x)))]).sort((a, b) => b[1] - a[1])[0][0]
  function imaginer(cle, allure) {
    const p = pieces.get(cle), sig = allure ? cle + allure.teinte + allure.accessoire + (allure.ia || '') : ''
    if (sig === sigEssai) return
    const avant = essai; sigEssai = sig
    if (avant) { jeter(avant.g); essai = null }
    if (!allure || !p) return
    if (!avant || avant.dans !== cle) xEssai = coinLibre(cle)
    essai = window.Collegues.creer(allure); essai.dans = cle; essai.g.position.set(xEssai, 0.03, 1.15); essai.g.scale.setScalar(1.12); p.g.add(essai.g); essai.sauter()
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
    // l'accueil commence sans immeuble : juste la colline, la nuit
    peindreCiel(); dehors()
    requestAnimationFrame(image)
  }
  /** L'accueil : tout est éteint, Clawd dort à côté de la machine à café. */
  function eteindre(oui) {
    if (!oui && etat.eteinte) etat.aube = 22
    etat.eteinte = oui
    accueillirGuide(); guide.l.etat.dort = oui
    peindreCiel()
  }

  // Des photos : un collègue ou un souvenir, pour les listes et l'étagère.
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
  const portrait = (allure, estGuide, px = 176) => photo('l' + px + (estGuide ? 'guide' : allure.teinte + allure.accessoire + (allure.ia && allure.ia !== 'claude' ? allure.ia : '')), g => { const l = window.Collegues.creer(allure || {}, { guide: estGuide }); l.animer(1, 0.016); g.add(l.g) }, { y: estGuide ? 0.42 : 0.4, haut: estGuide ? 1.32 : 1.2, taille: px, cote: 0.42 })
  const photoSouvenir = cle => photo('s' + cle, g => M.OBJETS[cle](g), { y: 0.13, haut: 0.42, cote: 0.45 })

  window.Monde = {
    portrait, photoSouvenir,
    demarrer, definir, peupler, tableaux, reflechir, vue, ou, travailler, courrier, eteindre, imaginer, accueillirGuide,
    surClic: f => { suites.clic = f }, surSurvol: f => { suites.survol = f }, surImage: f => { suites.image = f },
    sauter: id => { const u = id === 'clawd' ? guide : collegues.get(id); if (u) { u.reveil = temps + 25; u.l.sauter() } },
    lettres: n => { etat.courrier = n; if (refs.drapeau) refs.drapeau.userData.but = n ? 0 : 1.35 },
    reserve: n => { etat.reste = n; poserTasses() },
    souvenir: (tous, nouveau) => { etat.souvenirs = tous; poserSouvenirs(nouveau) },
    musique: oui => { etat.musique = oui }, calme: oui => { etat.calme = oui; faireNeige() },
    fixer: ({ heure: h, saison: s }) => { if (h !== undefined) etat.heure = h; if (s !== undefined) { etat.saison = s; construireToits(); dehors() } peindreCiel() },
    vueActuelle: () => cam.type, posteMax: MAX_POSTES, piecesMax: PLANS.length,
    _etat: () => ({ pieces: pieces.size, collegues: [...collegues.values()].map(u => [u.id, u.mode, u.assis]), appels: rendu.info.render.calls, triangles: rendu.info.render.triangles }),
  }
})()
