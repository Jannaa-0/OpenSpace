// OpenSpace — la scène 3D. Grammaire visuelle reprise de OpenSpace4.html :
// caméra en perspective (30°), blocs aux arêtes sombres à 17 %, sols en
// textures pixel (carrelage, parquet, moquette), murs crème à casquette bois,
// haies, totems. Script navigateur : expose window.Scene3D. Dépend de THREE.
;(function () {
  'use strict'
  const T = window.THREE

  // ---------------------------------------------------------------------------
  //  Palette (celle de la maquette)
  // ---------------------------------------------------------------------------
  const P = {
    base: 0xd8cfbf, wall: 0xfaf6ee, wallIn: 0xf6f1e7,
    wood: 0xd4b48a, woodDark: 0xb8905f, woodLight: 0xe8d6b8,
    white: 0xfdfbf6, cream: 0xf3ead8, grey: 0xd3ccc0, greyDark: 0xa39b8f,
    ink: 0x4a443d, inkSoft: 0x5c5650, glass: 0xd4eaf4,
    terra: 0xe7b08f, terraDark: 0xd08a66, powder: 0xbfd5e4,
    leaf: 0x8fbf86, leaf2: 0x76aa72, leaf3: 0xa7cf98, pot: 0xece4d6,
  }
  const LIVRES = [0xe58a6e, 0x7fb0d8, 0x8cc59a, 0xeccb6a, 0xb9a3dc, 0xf3efe6]

  // Clawd : la terre cuite du personnage
  const CORPS = 0xc96f52
  const CORPS_CLAIR = 0xd98465
  const CORPS_SOMBRE = 0xa9553a

  // Le sol de chaque pièce porte sa couleur (règle de la maquette)
  const SOL = {
    bureau: 0xdde8f0, etudes: 0xf1e4bf, travail: 0xcfe0ec,
    perso: 0xe4dcef, emploi: 0xdbe7d2, autre: 0xf3e2d4,
  }
  const ACCENT = {
    bureau: '#6f9fbf', etudes: '#cfa23a', travail: '#6f9fbf',
    perso: '#9d8cc4', emploi: '#7fa37a', autre: '#d08a66',
  }

  // Le bâtiment est découpé en cases de 14 m (voir « Le bâtiment » plus bas).
  const CELLULE = 14
  const DEMI = CELLULE / 2
  const H_MUR = 3.2

  let scene, camera, renderer, hote, calqueEtiquettes
  let horloge = 0
  const ANIMS = [] // fonctions (dt) => true tant qu'elles continuent
  const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // ---------------------------------------------------------------------------
  //  Outils 3D (repris de la maquette)
  // ---------------------------------------------------------------------------
  const GEO = {}, EGEO = {}
  const ARETE = new T.LineBasicMaterial({ color: 0x4a4036, transparent: true, opacity: 0.17 })
  const boxGeo = (w, h, l) => GEO[w + '|' + h + '|' + l] || (GEO[w + '|' + h + '|' + l] = new T.BoxGeometry(w, h, l))
  const edgeGeo = (w, h, l) => EGEO[w + '|' + h + '|' + l] || (EGEO[w + '|' + h + '|' + l] = new T.EdgesGeometry(boxGeo(w, h, l)))

  /**
   * Une boîte aux coins arrondis (même principe que RoundedBoxGeometry de
   * three.js) : chaque sommet est ramené sur une sphère de rayon r centrée
   * dans le coin. seg = nombre de facettes par quart de rond.
   */
  function geoArrondie(w, h, l, r, seg) {
    const n = seg * 2 + 1
    const g = new T.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed()
    const pos = g.attributes.position.array, nor = g.attributes.normal.array
    const coin = new T.Vector3(w, h, l).divideScalar(2).subScalar(r)
    const p = new T.Vector3(), v = new T.Vector3(), demi = 0.5 / n
    for (let i = 0; i < pos.length; i += 3) {
      p.fromArray(pos, i)
      v.copy(p)
      v.x -= Math.sign(v.x) * demi; v.y -= Math.sign(v.y) * demi; v.z -= Math.sign(v.z) * demi
      v.normalize()
      pos[i] = coin.x * Math.sign(p.x) + v.x * r
      pos[i + 1] = coin.y * Math.sign(p.y) + v.y * r
      pos[i + 2] = coin.z * Math.sign(p.z) + v.z * r
      nor[i] = v.x; nor[i + 1] = v.y; nor[i + 2] = v.z
    }
    return g
  }
  const GEO_R = {}
  function geoDe(w, h, l) {
    const petit = Math.min(w, h, l)
    const r = Math.min(0.12, petit * 0.22)
    const seg = Math.max(w, h, l) < 0.35 ? 1 : 2 // les tout petits objets : un seul pan suffit
    const k = w + '|' + h + '|' + l
    return GEO_R[k] || (GEO_R[k] = geoArrondie(w, h, l, r, seg))
  }

  /**
   * Une boîte posée : y est le BAS de l'objet. Ses coins sont arrondis, sans
   * arête dessinée ; « carre: true » la garde droite (les pièces du bâtiment,
   * qu'on étire ensuite à la taille du plateau).
   */
  function box(w, h, l, col, x, y, z, parent, opts = {}) {
    const { edge: edgeVoulue = true, cast = true, std = false, carre = false, ...mo } = opts
    const edge = edgeVoulue && carre
    const mat = std
      ? new T.MeshStandardMaterial({ color: col, roughness: 0.95, metalness: 0, ...mo })
      : new T.MeshLambertMaterial({ color: col, ...mo })
    const m = new T.Mesh(carre ? boxGeo(w, h, l) : geoDe(w, h, l), mat)
    m.position.set(x, y + h / 2, z)
    m.castShadow = cast
    m.receiveShadow = true
    parent.add(m)
    if (edge && w + h + l > 0.9) m.add(new T.LineSegments(edgeGeo(w, h, l), ARETE))
    return m
  }

  function cyl(rt, rb, h, col, x, y, z, parent, opts = {}) {
    const { seg: segVoulu = 10, ...mo } = opts
    const seg = Math.max(segVoulu, 24)
    const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), new T.MeshLambertMaterial({ color: col, ...mo }))
    m.position.set(x, y + h / 2, z)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  function teinte(hex, k) {
    const c = new T.Color(hex)
    c.lerp(new T.Color(k > 0 ? 0xffffff : 0x000000), Math.abs(k))
    return '#' + c.getHexString()
  }

  function texturePixel(taille, dessin, rx, ry) {
    const c = document.createElement('canvas')
    c.width = c.height = taille
    dessin(c.getContext('2d'), taille)
    const t = new T.CanvasTexture(c)
    t.magFilter = T.NearestFilter
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.repeat.set(rx, ry)
    return t
  }

  const TEX = {
    parquet: (col, rx, ry) => texturePixel(32, (g, s) => {
      for (let r = 0; r < 8; r++) {
        const y = r * 4
        g.fillStyle = teinte(col, (r % 3 - 1) * 0.04); g.fillRect(0, y, s, 4)
        g.fillStyle = teinte(col, -0.14); g.fillRect(0, y + 3, s, 1)
        const off = (r * 11) % 32
        g.fillRect(off, y, 1, 3); g.fillRect((off + 16) % 32, y, 1, 3)
      }
    }, rx, ry),
    moquette: (col, rx, ry) => texturePixel(16, (g, s) => {
      g.fillStyle = teinte(col, 0); g.fillRect(0, 0, s, s)
      for (let i = 0; i < 22; i++) {
        g.fillStyle = teinte(col, (i * 7) % 3 === 0 ? -0.06 : 0.08)
        g.fillRect((i * 5) % s, (i * 11) % s, 1, 1)
      }
    }, rx, ry),
    carrelage: (col, rx, ry) => texturePixel(16, (g, s) => {
      g.fillStyle = teinte(col, 0); g.fillRect(0, 0, s, s)
      g.fillStyle = teinte(col, -0.04); g.fillRect(8, 0, 8, 8); g.fillRect(0, 8, 8, 8)
      g.fillStyle = teinte(col, -0.12); g.fillRect(0, 0, s, 1); g.fillRect(0, 0, 1, s)
    }, rx, ry),
  }

  function sol(w, l, col, type, x, z, parent, y = 0, h = 0.14) {
    return box(w, h, l, 0xffffff, x, y, z, parent, {
      cast: false, edge: true,
      map: TEX[type](col, Math.max(1, w / 3), Math.max(1, l / 3)),
    })
  }

  /** Un plan dessiné au canevas (panneaux, totems, écrans). */
  function plaqueCanevas(w, h, px, dessin, x, y, z, parent, rotY = 0) {
    const c = document.createElement('canvas')
    c.width = Math.round(w * px)
    c.height = Math.round(h * px)
    dessin(c.getContext('2d'), c.width, c.height)
    const t = new T.CanvasTexture(c)
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t }))
    m.position.set(x, y, z)
    m.rotation.y = rotY
    parent.add(m)
    return { m, c, t, dessin }
  }

  // ---------------------------------------------------------------------------
  //  Mobilier (repris et simplifié de la maquette)
  // ---------------------------------------------------------------------------
  function plante(x, z, parent, s = 1, sorte = 0) {
    const g = new T.Group(); g.position.set(x, 0.14, z); parent.add(g)
    box(0.9 * s, 0.85 * s, 0.9 * s, P.pot, 0, 0, 0, g)
    box(1.0 * s, 0.14 * s, 1.0 * s, P.terra, 0, 0.78 * s, 0, g)
    const f = new T.Group(); f.position.y = 0.92 * s; g.add(f)
    if (sorte === 0) {
      box(1.1 * s, 0.9 * s, 1.1 * s, P.leaf, 0, 0, 0, f)
      box(0.7 * s, 0.7 * s, 0.7 * s, P.leaf3, 0.2 * s, 0.75 * s, -0.1 * s, f)
      box(0.55 * s, 0.55 * s, 0.55 * s, P.leaf2, -0.3 * s, 0.6 * s, 0.3 * s, f)
    } else {
      box(0.16 * s, 1.6 * s, 0.16 * s, P.woodDark, 0, 0, 0, f)
      box(1.2 * s, 0.8 * s, 1.2 * s, P.leaf2, 0, 1.3 * s, 0, f)
      box(0.8 * s, 0.6 * s, 0.8 * s, P.leaf, 0.15 * s, 2.0 * s, 0.1 * s, f)
    }
    const ph = x * 0.7 + z
    ANIMS.push(() => { f.rotation.z = Math.sin(horloge * 0.35 + ph) * 0.035; return g.parent !== null })
    return g
  }

  function etagere(x, z, parent, rotY = 0) {
    const g = new T.Group(); g.position.set(x, 0.14, z); g.rotation.y = rotY; parent.add(g)
    box(2.6, 4.0, 1.0, P.woodLight, 0, 0, 0, g)
    ;[0.23, 1.33, 2.43].forEach((yy, r) => {
      box(2.4, 0.08, 0.85, P.wood, 0, yy - 0.08, 0.08, g, { edge: false })
      for (let i = 0; i < 7; i++) {
        const h = 0.55 + ((i * 7 + r * 3) % 4) * 0.06
        box(0.28, h, 0.7, LIVRES[(i + r) % 6], -0.96 + i * 0.32, yy, 0.12, g, { edge: false })
      }
    })
    return g
  }

  function chaise(x, z, rotY, col, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); g.rotation.y = rotY; parent.add(g)
    cyl(0.38, 0.38, 0.06, P.inkSoft, 0, 0, 0, g)
    cyl(0.08, 0.08, 0.7, P.inkSoft, 0, 0.06, 0, g)
    box(1.0, 0.14, 1.0, col, 0, 0.76, 0, g)
    box(1.0, 0.9, 0.14, col, 0, 0.9, -0.43, g)
    return g
  }

  function meubleBureau(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); parent.add(g)
    box(3.6, 0.16, 1.7, P.woodLight, 0, 1.3, 0, g)
    box(1.0, 1.3, 1.5, P.white, 1.2, 0, 0, g)
    box(0.18, 1.3, 1.5, P.grey, -1.7, 0, 0, g)
    // l'écran, qui s'allume
    box(0.3, 0.06, 0.3, P.inkSoft, -0.3, 1.46, -0.35, g, { edge: false })
    box(0.08, 0.3, 0.08, P.inkSoft, -0.3, 1.5, -0.35, g, { edge: false })
    box(1.5, 0.9, 0.08, P.ink, -0.3, 1.8, -0.42, g)
    box(1.36, 0.76, 0.02, 0xcfe3ef, -0.3, 1.87, -0.37, g,
      { edge: false, emissive: 0xcfe3ef, emissiveIntensity: 0.55 })
    // tasse et post-it
    cyl(0.14, 0.12, 0.25, P.terraDark, 1.2, 1.46, 0.4, g)
    box(0.4, 0.04, 0.4, 0xf6e27a, 0.6, 1.46, 0.45, g, { edge: false })
    box(0.32, 0.3, 0.32, P.terra, -1.4, 1.46, -0.3, g); box(0.4, 0.4, 0.4, P.leaf, -1.4, 1.76, -0.3, g)
    return g
  }

  function fenetre(x, zMur, parent) {
    box(4.2, 2.6, 0.55, P.woodLight, x, 0.6, zMur, parent)
    VITRES.push(box(3.8, 2.2, 0.6, P.glass, x, 0.8, zMur, parent,
      { edge: false, cast: false, emissive: 0xdff1fa, emissiveIntensity: 0.35 }).material)
    box(0.12, 2.2, 0.64, P.woodLight, x, 0.8, zMur, parent, { cast: false })
    box(3.8, 0.12, 0.64, P.woodLight, x, 1.85, zMur, parent, { cast: false })
  }

  function tableauBlanc(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); parent.add(g)
    ;[-1, 1].forEach(s => box(0.12, 3.2, 0.12, P.woodDark, s * 1.55, 0, 0, g))
    box(3.2, 1.9, 0.1, P.wood, 0, 1.2, 0, g)
    plaqueCanevas(3.0, 1.7, 80, (c, W, H) => {
      c.fillStyle = '#fdfbf6'; c.fillRect(0, 0, W, H)
      c.strokeStyle = '#6f9fbf'; c.lineWidth = 6
      for (let i = 0; i < 4; i++) {
        c.beginPath(); c.moveTo(20, 30 + i * 30); c.lineTo(20 + (i % 2 ? 120 : 180), 30 + i * 30); c.stroke()
      }
      c.strokeStyle = '#d08a66'; c.strokeRect(W - 90, 20, 60, 60)
    }, 0, 2.15, 0.06, g)
    return g
  }

  function chevalet(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); g.rotation.y = 0.5; parent.add(g)
    const pied = (px, rz) => { const m = box(0.12, 3.0, 0.12, P.woodDark, px, 0, 0, g); m.rotation.z = rz }
    pied(-0.6, -0.12); pied(0.6, 0.12)
    box(1.8, 1.4, 0.08, P.white, 0, 1.3, 0.1, g)
    box(1.4, 0.5, 0.1, 0xb9a3dc, -0.1, 1.9, 0.12, g, { edge: false })
    box(0.6, 0.6, 0.1, 0xeccb6a, 0.4, 1.5, 0.12, g, { edge: false })
    return g
  }

  function panneauAnnonces(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); parent.add(g)
    ;[-1, 1].forEach(s => box(0.12, 3.0, 0.12, P.woodDark, s * 1.4, 0, 0, g))
    box(2.9, 1.7, 0.12, 0xd9b98f, 0, 1.2, 0, g)
    const couleurs = [0xf6e27a, 0xf3c1c1, 0xcfe7dd, 0xbfd5e4, 0xf6e27a]
    couleurs.forEach((c, i) => box(0.5, 0.5, 0.04, c, -1.0 + i * 0.5, 1.5 + (i % 2) * 0.6, 0.08, g, { edge: false }))
    return g
  }

  function coinDetente(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); parent.add(g)
    cyl(0.9, 0.9, 0.12, P.terra, 0, 0, 0, g, { seg: 16 })
    cyl(0.5, 0.5, 0.7, P.woodLight, 0, 0, 0, g, { seg: 12 })
    cyl(0.5, 0.55, 0.5, 0xb9a3dc, -1.5, 0, 0.3, g, { seg: 12 })
    cyl(0.5, 0.55, 0.5, 0x8cc59a, 1.4, 0, -0.4, g, { seg: 12 })
    return g
  }

  // ---------------------------------------------------------------------------
  //  Les petits détails : objets des zones, cadres, horloge, vapeur, chat,
  //  lampes. Tout est posé HORS des trajets de Clawd (la croix au milieu de
  //  chaque case, et la diagonale vers sa place) et hors des postes.
  // ---------------------------------------------------------------------------
  const LAMPES = [] // { g, abat, halo } : allumées le soir et la nuit
  const VITRES = [] // les matériaux des fenêtres (bleu nuit la nuit)
  const LUMIERE = { lampes: 0 }

  const dansScene = o => { while (o) { if (o === scene) return true; o = o.parent } return false }

  let texHalo = null
  const degradeHalo = () => texHalo || (texHalo = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128
    const x = c.getContext('2d'), d = x.createRadialGradient(64, 64, 0, 64, 64, 64)
    d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.45, 'rgba(255,255,255,.55)'); d.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = d; x.fillRect(0, 0, 128, 128)
    return new T.CanvasTexture(c)
  })())

  /** Un halo au sol et un abat-jour qui brille : la lampe du soir. */
  function lampe(g, abat, x, z, rayon) {
    const halo = new T.Mesh(new T.PlaneGeometry(rayon * 2, rayon * 2), new T.MeshBasicMaterial({
      color: 0xffd27a, map: degradeHalo(), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
    }))
    halo.rotation.x = -Math.PI / 2
    halo.position.set(x, 0.07, z)
    g.add(halo)
    LAMPES.push({ g, abat, halo })
  }

  function lampadaire(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); parent.add(g)
    cyl(0.32, 0.36, 0.08, P.inkSoft, 0, 0, 0, g, { seg: 12 })
    cyl(0.05, 0.05, 2.3, P.inkSoft, 0, 0.08, 0, g, { seg: 6 })
    const abat = cyl(0.28, 0.46, 0.5, 0xf6ead2, 0, 2.3, 0, g, { seg: 12, emissive: 0xffd27a, emissiveIntensity: 0 })
    lampe(g, abat, 0, 0, 1.6)
    return g
  }

  function pileLivres(x, z, parent, n = 4, rot = 0.3) {
    const g = new T.Group(); g.position.set(x, 0.14, z); g.rotation.y = rot; parent.add(g)
    for (let i = 0; i < n; i++) {
      const b = box(0.9 - (i % 2) * 0.12, 0.16, 0.62, LIVRES[(i * 2 + 1) % 6], (i % 2) * 0.05, i * 0.16, 0, g, { edge: i === n - 1 })
      b.rotation.y = (i % 3 - 1) * 0.18
    }
    return g
  }

  function petiteTable(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); parent.add(g)
    cyl(0.3, 0.34, 0.06, P.woodDark, 0, 0, 0, g, { seg: 12 })
    cyl(0.07, 0.07, 0.86, P.woodDark, 0, 0.06, 0, g, { seg: 8 })
    cyl(0.5, 0.5, 0.08, P.woodLight, 0, 0.9, 0, g, { seg: 16 })
    return g // le dessus est à 0,98
  }

  function globe(x, z, parent) {
    const g = petiteTable(x, z, parent)
    cyl(0.13, 0.17, 0.08, P.woodDark, 0, 0.98, 0, g, { seg: 10 })
    const axe = new T.Group(); axe.position.y = 1.42; axe.rotation.z = 0.41; g.add(axe)
    cyl(0.025, 0.025, 0.9, P.woodDark, 0, -0.45, 0, axe, { seg: 6 })
    const boule = new T.Mesh(new T.IcosahedronGeometry(0.34, 1), new T.MeshLambertMaterial({ color: 0x7fb0d8, flatShading: true }))
    boule.castShadow = true; axe.add(boule)
    ;[[0.2, 0.1, 0.22], [-0.24, -0.05, 0.18], [0.05, 0.22, -0.24], [-0.1, -0.2, -0.25]].forEach(([a, b, c]) =>
      box(0.16, 0.12, 0.12, P.leaf, a, b, c, boule, { edge: false, cast: false }))
    ANIMS.push(dt => { boule.rotation.y += dt * 0.25; return g.parent !== null })
    return g
  }

  function imprimante(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); g.rotation.y = 0.25; parent.add(g)
    box(1.3, 0.9, 0.9, P.white, 0, 0, 0, g)
    box(1.1, 0.42, 0.8, P.grey, 0, 0.9, 0, g)
    box(0.7, 0.04, 0.5, 0xffffff, 0, 1.32, 0.05, g, { edge: false })
    const voyant = box(0.1, 0.06, 0.04, 0x8cc59a, 0.4, 1.1, 0.41, g, { edge: false, emissive: 0x6fbf7a, emissiveIntensity: 0.8 })
    ANIMS.push(() => { voyant.material.emissiveIntensity = Math.sin(horloge * 2.2) > 0.6 ? 0.2 : 0.8; return g.parent !== null })
    return g
  }

  function classeur(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); g.rotation.y = -0.2; parent.add(g)
    box(1.0, 1.7, 0.8, P.grey, 0, 0, 0, g)
    ;[0.5, 1.05, 1.6].forEach(y => {
      box(0.92, 0.04, 0.02, P.greyDark, 0, y - 0.04, 0.41, g, { edge: false })
      box(0.3, 0.07, 0.04, P.inkSoft, 0, y - 0.28, 0.42, g, { edge: false })
    })
    box(0.6, 0.06, 0.45, 0xf6e27a, 0.05, 1.7, 0, g, { edge: false }) // un dossier posé dessus
    return g
  }

  function corbeille(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); parent.add(g)
    cyl(0.32, 0.26, 0.55, P.greyDark, 0, 0, 0, g, { seg: 10 })
    box(0.2, 0.18, 0.2, 0xfdfbf6, 0.05, 0.5, 0.02, g, { edge: false }).rotation.y = 0.6
    return g
  }

  function potsPeinture(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); parent.add(g)
    ;[[0, 0, 0xe58a6e], [0.48, 0.12, 0x7fb0d8], [0.16, 0.5, 0xeccb6a]].forEach(([a, b, c]) => {
      cyl(0.21, 0.2, 0.34, P.white, a, 0, b, g, { seg: 12 })
      cyl(0.19, 0.19, 0.03, c, a, 0.34, b, g, { seg: 12 })
    })
    const pinceau = box(0.06, 0.06, 0.7, P.woodDark, 0.1, 0.4, 0.05, g, { edge: false })
    pinceau.rotation.x = 0.5; pinceau.rotation.y = 0.7
    return g
  }

  function tabouretCarnet(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); parent.add(g)
    cyl(0.42, 0.38, 0.12, 0xb9a3dc, 0, 0.7, 0, g, { seg: 12 })
    ;[[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(0.08, 0.7, 0.08, P.woodDark, a * 0.22, 0, b * 0.22, g, { edge: false }))
    const c = box(0.5, 0.06, 0.38, 0x8e79c0, 0, 0.82, 0, g, { edge: false }); c.rotation.y = 0.4
    return g
  }

  function mallette(x, z, parent) {
    const g = new T.Group(); g.position.set(x, 0.14, z); g.rotation.y = 0.5; parent.add(g)
    box(0.95, 0.66, 0.28, 0x9a6b45, 0, 0, 0, g)
    ;[-0.2, 0.2].forEach(a => box(0.06, 0.14, 0.06, 0x6f4a2e, a, 0.66, 0, g, { edge: false }))
    box(0.46, 0.06, 0.08, 0x6f4a2e, 0, 0.78, 0, g, { edge: false })
    ;[-0.3, 0.3].forEach(a => box(0.1, 0.08, 0.02, 0xeccb6a, a, 0.5, 0.15, g, { edge: false }))
    return g
  }

  function papiers(x, z, parent) {
    const g = petiteTable(x, z, parent)
    for (let i = 0; i < 4; i++) box(0.5, 0.03, 0.66, 0xffffff, 0, 0.98 + i * 0.03, 0, g, { edge: false }).rotation.y = (i - 1.5) * 0.12
    box(0.22, 0.02, 0.22, 0xf6e27a, 0.15, 1.1, 0.1, g, { edge: false })
    return g
  }

  /** Un cadre au mur, face à la pièce (rotY : vers où il regarde). */
  function cadre(x, y, z, parent, rotY, dessin, w = 1.3, h = 0.95) {
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = rotY; parent.add(g)
    box(w, h, 0.08, P.woodDark, 0, -h / 2, 0, g, { edge: false, cast: false })
    plaqueCanevas(w - 0.18, h - 0.18, 90, dessin, 0, 0, 0.05, g)
    return g
  }
  const PAYSAGE = (c, W, H) => {
    c.fillStyle = '#cfe3ef'; c.fillRect(0, 0, W, H)
    c.fillStyle = '#f6e27a'; c.beginPath(); c.arc(W * 0.75, H * 0.3, H * 0.13, 0, 7); c.fill()
    c.fillStyle = '#8fbf86'; c.beginPath(); c.moveTo(0, H); c.lineTo(W * 0.35, H * 0.4); c.lineTo(W * 0.7, H); c.fill()
    c.fillStyle = '#76aa72'; c.beginPath(); c.moveTo(W * 0.35, H); c.lineTo(W * 0.7, H * 0.55); c.lineTo(W, H * 0.85); c.lineTo(W, H); c.fill()
  }
  const AFFICHE_CAFE = (c, W, H) => {
    c.fillStyle = '#fdfbf6'; c.fillRect(0, 0, W, H)
    c.fillStyle = '#d08a66'; c.fillRect(W * 0.3, H * 0.38, W * 0.34, H * 0.36)
    c.fillRect(W * 0.62, H * 0.45, W * 0.1, H * 0.16)
    c.strokeStyle = '#b8905f'; c.lineWidth = 5
    ;[0.38, 0.48, 0.58].forEach(k => { c.beginPath(); c.moveTo(W * k, H * 0.32); c.quadraticCurveTo(W * (k + 0.05), H * 0.2, W * k, H * 0.1); c.stroke() })
    c.fillStyle = '#4a443d'; c.font = 'bold ' + (H * 0.16 | 0) + 'px "Segoe UI", system-ui, sans-serif'
    c.textAlign = 'center'; c.fillText('PAUSE', W / 2, H * 0.92)
  }

  /** L'horloge du bureau de Clawd : elle donne l'heure de ton PC. */
  function horlogeMurale(x, y, z, parent) {
    const g = new T.Group(); g.position.set(x, y, z); parent.add(g)
    cyl(0.5, 0.5, 0.08, P.woodDark, 0, -0.04, 0, g, { seg: 24 }).rotation.x = Math.PI / 2
    const face = plaqueCanevas(0.86, 0.86, 120, (c, W) => {
      c.clearRect(0, 0, W, W)
      c.fillStyle = '#fdfbf6'; c.beginPath(); c.arc(W / 2, W / 2, W / 2, 0, 7); c.fill()
      c.fillStyle = '#4a443d'
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2, r = W * 0.4
        c.fillRect(W / 2 + Math.sin(a) * r - 3, W / 2 - Math.cos(a) * r - 3, 6, i % 3 ? 6 : 12)
      }
    }, 0, 0, 0.06, g)
    face.m.material.transparent = true
    const aiguille = (long, epais, col) => {
      const p = new T.Group(); p.position.z = 0.08; g.add(p)
      box(epais, long, 0.02, col, 0, 0, 0, p, { edge: false, cast: false })
      return p
    }
    const heures = aiguille(0.24, 0.06, P.ink), minutes = aiguille(0.34, 0.04, P.ink), secondes = aiguille(0.36, 0.015, 0xd08a66)
    ANIMS.push(() => {
      const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60
      secondes.rotation.z = -s / 60 * Math.PI * 2
      minutes.rotation.z = -m / 60 * Math.PI * 2
      heures.rotation.z = -h / 12 * Math.PI * 2
      return g.parent !== null
    })
    return g
  }

  /** De la vapeur qui monte, en trois petits nuages. */
  function vapeur(x, y, z, parent) {
    const nuages = [0, 1, 2].map(() => box(0.14, 0.14, 0.14, 0xffffff, x, y, z, parent,
      { edge: false, cast: false, transparent: true, opacity: 0, depthWrite: false }))
    ANIMS.push(() => {
      nuages.forEach((n, i) => {
        const ph = (horloge * 0.45 + i / 3) % 1
        n.position.set(x + Math.sin((horloge + i) * 2) * 0.05, y + 0.07 + ph * 0.8, z)
        n.material.opacity = Math.sin(ph * Math.PI) * 0.55
        n.scale.setScalar(0.7 + ph * 0.9)
      })
      return parent.parent !== null
    })
  }

  /** Le chat de l'open space : il dort sur un pouf de l'Agora. */
  function chat(x, y, z, parent) {
    const ROUX = 0xe9a55f, FONCE = 0xc98a4a
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = Math.PI / 4; parent.add(g)
    const corps = box(0.62, 0.28, 0.44, ROUX, 0, 0, 0, g)
    box(0.5, 0.04, 0.3, FONCE, -0.02, 0.28, 0, g, { edge: false })
    const tete = new T.Group(); tete.position.set(0.3, 0.06, 0.12); g.add(tete)
    box(0.3, 0.26, 0.3, ROUX, 0, 0, 0, tete)
    ;[-0.09, 0.09].forEach(k => box(0.08, 0.1, 0.06, FONCE, k, 0.26, -0.06, tete, { edge: false }))
    ;[-0.07, 0.07].forEach(k => box(0.08, 0.02, 0.01, 0x3a2f28, k, 0.14, 0.151, tete, { edge: false, cast: false }))
    box(0.06, 0.04, 0.01, 0xe88a8a, 0, 0.08, 0.152, tete, { edge: false, cast: false })
    const queue = new T.Group(); queue.position.set(-0.3, 0.06, 0.1); g.add(queue)
    box(0.08, 0.08, 0.42, FONCE, 0, 0, 0.17, queue, { edge: false })
    const ph = Math.random() * 10
    ANIMS.push(() => {
      corps.scale.y = 1 + Math.sin(horloge * 1.6) * 0.04 // il respire
      tete.rotation.z = Math.sin(horloge * 0.4) * 0.03
      // de temps en temps, la queue remue
      const t = (horloge + ph) % 9
      queue.rotation.y = t < 1.6 ? Math.sin(t * 8) * 0.45 : Math.sin(horloge) * 0.05
      return g.parent !== null
    })
    return g
  }

  // Les objets en plus, par sorte de zone : les quatre coins libres de la case
  // (au fond à gauche, au fond à droite, à droite, devant à gauche).
  const COINS = { fondG: [-2.4, -2.6], fondD: [1.9, -5.7], droite: [5.7, -1.9], devantG: [-2.0, 5.3] }
  const DETAILS = {
    etudes: g => { pileLivres(...COINS.fondG, g, 5); globe(...COINS.fondD, g); lampadaire(...COINS.droite, g); pileLivres(...COINS.devantG, g, 3, -0.4) },
    travail: g => { imprimante(...COINS.fondG, g); classeur(...COINS.fondD, g); plante(...COINS.droite, g, 0.8, 1); corbeille(...COINS.devantG, g) },
    perso: g => { potsPeinture(...COINS.fondG, g); tabouretCarnet(...COINS.fondD, g); lampadaire(...COINS.droite, g); plante(...COINS.devantG, g, 0.7, 0) },
    emploi: g => { mallette(...COINS.fondG, g); papiers(...COINS.fondD, g); plante(...COINS.droite, g, 0.8, 1); pileLivres(...COINS.devantG, g, 2) },
    autre: g => { pileLivres(...COINS.fondG, g, 3); lampadaire(...COINS.fondD, g); plante(...COINS.droite, g, 0.8, 1) },
  }

  // ---- La lumière suit l'heure de ton PC -------------------------------------
  const AMB = {
    nuit: { soleil: 0xa3b3e2, si: 0.28, ciel: 0xc0cbea, terre: 0x938ea2, hi: 0.43, ai: 0.1, fond: 0x3b4054, vitre: 0x2d3f70, vi: 0.75, lampes: 1 },
    matin: { soleil: 0xffc488, si: 0.58, ciel: 0xffe8cf, terre: 0xead2b6, hi: 0.44, ai: 0.12, fond: 0xf2dfc6, vitre: 0xffdcae, vi: 0.48, lampes: 0 },
    jour: { soleil: 0xfff2dc, si: 0.62, ciel: 0xfffaf0, terre: 0xe6dccb, hi: 0.46, ai: 0.12, fond: 0xebe4d7, vitre: 0xdff1fa, vi: 0.35, lampes: 0 },
    soir: { soleil: 0xffad70, si: 0.5, ciel: 0xffe3cb, terre: 0xd9c4ae, hi: 0.4, ai: 0.12, fond: 0xe8d3c0, vitre: 0xffc993, vi: 0.5, lampes: 0.6 },
  }
  const JOURNEE = [[0, 'nuit'], [5.5, 'nuit'], [7.5, 'matin'], [10, 'jour'], [17, 'jour'], [19.5, 'soir'], [21.5, 'nuit'], [24, 'nuit']]
  let heureForcee = null, heureLue = 12, heureQuand = -1
  let ciel, ambiante, fondActuel = ''
  const c1 = new T.Color(), c2 = new T.Color()
  const melange = (a, b, k) => c1.set(a).lerp(c2.set(b), k)

  function ambiance() {
    if (heureForcee === null && horloge - heureQuand > 10) { // l'heure, relue toutes les 10 s
      const d = new Date(); heureLue = d.getHours() + d.getMinutes() / 60; heureQuand = horloge
    }
    const h = heureForcee ?? heureLue
    let i = 0
    while (i < JOURNEE.length - 2 && h >= JOURNEE[i + 1][0]) i++
    const [h0, n0] = JOURNEE[i], [h1, n1] = JOURNEE[i + 1]
    const k = Math.min(1, Math.max(0, (h - h0) / (h1 - h0))), a = AMB[n0], b = AMB[n1]
    const nb = x => a[x] + (b[x] - a[x]) * k
    soleil.color.copy(melange(a.soleil, b.soleil, k)); soleil.intensity = nb('si')
    ciel.color.copy(melange(a.ciel, b.ciel, k)); ciel.groundColor.copy(melange(a.terre, b.terre, k)); ciel.intensity = nb('hi')
    ambiante.intensity = nb('ai')
    const fond = '#' + melange(a.fond, b.fond, k).getHexString()
    if (fond !== fondActuel) { hote.style.backgroundColor = fond; fondActuel = fond }
    const vitre = melange(a.vitre, b.vitre, k), vi = nb('vi')
    for (const m of VITRES) { m.emissive.copy(vitre); m.emissiveIntensity = vi; m.color.copy(vitre) }
    LUMIERE.lampes = nb('lampes')
    for (let j = LAMPES.length - 1; j >= 0; j--) {
      const l = LAMPES[j]
      if (!l.g.parent) { LAMPES.splice(j, 1); continue }
      l.abat.material.emissiveIntensity = LUMIERE.lampes * 0.9
      l.halo.material.opacity = LUMIERE.lampes * 0.6
    }
  }

  // ---- Sur le bureau de chaque collègue : un objet qui dit ce qu'il fait ------
  const sansAccents = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const OBJETS = [
    [/reseau|serveur|cyber|securite|pentest|tcp|\bip\b|routeur|vpn/, 'routeur'],
    [/code|program|script|\bbug|developp|site web|appli|python|javascript|html/, 'canard'],
    [/math|calcul|exercice|equation|compta|budget|factur|chiffre|statist/, 'calculette'],
    [/tradu|langue|anglais|espagnol|allemand/, 'globe'],
    [/redig|ecri|texte|message|mail|lettre|article|\bcv\b|candidature/, 'carnet'],
    [/resum|cours|fiche|revis|lecture|livre|expliqu|notion|apprend|etud/, 'livre'],
    [/\bplann|\bplanifi|organis|agenda|calendrier|emploi du temps|rappel/, 'calendrier'],
    [/dessin|image|design|graphi|\bart|photo|video/, 'crayons'],
  ]
  const objetDe = mission => (OBJETS.find(([re]) => re.test(sansAccents(mission))) || [, 'tasse'])[1]

  function objetBureau(sorte, g, accent) {
    const o = new T.Group(); o.position.set(-0.56, 0.9, 0.1); o.rotation.y = 0.35; g.add(o)
    const sans = { edge: false }
    if (sorte === 'routeur') {
      box(0.36, 0.08, 0.22, P.inkSoft, 0, 0, 0, o, sans)
      ;[-0.12, 0.12].forEach(k => box(0.025, 0.22, 0.025, P.inkSoft, k, 0.08, -0.08, o, sans))
      const led = box(0.04, 0.03, 0.01, 0x8cc59a, 0.1, 0.03, 0.111, o, { edge: false, emissive: 0x6fbf7a, emissiveIntensity: 0.9 })
      ANIMS.push(() => { led.material.emissiveIntensity = Math.sin(horloge * 11) > 0 ? 0.9 : 0.15; return g.parent !== null })
    } else if (sorte === 'canard') {
      box(0.2, 0.14, 0.16, 0xf6d64a, 0, 0, 0, o, sans)
      box(0.12, 0.12, 0.12, 0xf6d64a, 0.05, 0.14, 0, o, sans)
      box(0.07, 0.03, 0.06, 0xe58a3e, 0.13, 0.18, 0, o, sans)
    } else if (sorte === 'calculette') {
      box(0.22, 0.04, 0.3, P.inkSoft, 0, 0, 0, o, sans)
      box(0.16, 0.01, 0.07, 0xbfe0b8, 0, 0.04, -0.09, o, sans)
      box(0.16, 0.01, 0.14, P.greyDark, 0, 0.04, 0.05, o, sans)
    } else if (sorte === 'carnet') {
      box(0.26, 0.03, 0.34, accent, 0, 0, 0, o, sans)
      const cr = box(0.03, 0.03, 0.34, 0xeccb6a, 0.17, 0.03, 0, o, sans); cr.rotation.y = 0.5
    } else if (sorte === 'livre') {
      ;[-1, 1].forEach(k => { const p = box(0.2, 0.025, 0.28, 0xfdfbf6, k * 0.1, 0.02, 0, o, sans); p.rotation.z = -k * 0.12 })
      box(0.42, 0.02, 0.3, accent, 0, 0, 0, o, sans)
    } else if (sorte === 'globe') {
      box(0.12, 0.03, 0.12, P.woodDark, 0, 0, 0, o, sans)
      const b = new T.Mesh(new T.IcosahedronGeometry(0.11, 1), new T.MeshLambertMaterial({ color: 0x7fb0d8, flatShading: true }))
      b.position.y = 0.15; o.add(b)
    } else if (sorte === 'calendrier') {
      const c = box(0.26, 0.22, 0.06, 0xfdfbf6, 0, 0, 0, o, sans); c.rotation.x = -0.2
      box(0.26, 0.06, 0.065, 0xe58a6e, 0, 0.16, 0, o, sans)
    } else if (sorte === 'crayons') {
      cyl(0.07, 0.07, 0.14, accent, 0, 0, 0, o, { seg: 8 })
      ;[[0xe58a6e, -0.03], [0x7fb0d8, 0.03], [0x8cc59a, 0]].forEach(([c, k], i) => {
        const s = box(0.025, 0.18, 0.025, c, k, 0.1, (i - 1) * 0.02, o, sans); s.rotation.z = k * 4
      })
    } else { // une tasse, de la couleur de sa zone
      cyl(0.08, 0.07, 0.14, accent, 0, 0, 0, o, { seg: 10 })
      box(0.03, 0.07, 0.02, accent, 0.09, 0.04, 0, o, sans)
    }
    return o
  }

  /**
   * Le nom de la pièce : une plaque au FOND, sur le mur ou sur la haie du nord,
   * à droite du passage. Elle ne cache jamais rien : tout ce qui est derrière
   * elle, vu de la caméra, c'est le mur.
   */
  function plaqueNom(titre, accent, surMur, parent) {
    const g = new T.Group(); parent.add(g)
    const z = surMur ? -DEMI + 0.42 : -DEMI + 0.5
    const y = surMur ? 1.55 : 1.75
    g.position.set(4.4, 0.14, z)
    if (!surMur) [-1, 1].forEach(s => box(0.14, y + 0.5, 0.14, P.woodDark, s * 1.3, 0, -0.08, g))
    box(3.0, 1.1, 0.1, P.wood, 0, y, 0, g, { edge: false })
    const dessin = (c, W, H) => {
      c.fillStyle = '#fdfbf6'; c.fillRect(0, 0, W, H)
      c.fillStyle = g.userData.accent; c.fillRect(0, 0, W, H * 0.16); c.fillRect(0, H * 0.84, W, H * 0.16)
      c.textAlign = 'center'; c.textBaseline = 'middle'
      c.fillStyle = '#3f3a33'; c.font = 'bold ' + (H * 0.34 | 0) + 'px "Segoe UI", system-ui, sans-serif'
      c.fillText(g.userData.titre, W / 2, H * 0.5, W - 20)
    }
    g.userData = { titre, accent }
    const face = plaqueCanevas(2.8, 0.9, 100, dessin, 0, y + 0.55, 0.06, g)
    g.userData.renommer = nouveau => {
      g.userData.titre = nouveau
      face.dessin(face.c.getContext('2d'), face.c.width, face.c.height)
      face.t.needsUpdate = true
    }
    return g
  }

  function haie(axe, a1, a2, at, parent) {
    const len = a2 - a1, c = (a1 + a2) / 2, n = Math.floor(len / 1.4)
    if (axe === 'x') {
      box(len, 0.9, 0.5, P.wood, c, 0.14, at, parent)
      box(len - 0.1, 0.4, 0.42, P.leaf2, c, 1.04, at, parent)
      for (let k = 0; k < n; k++) box(0.5, 0.35, 0.5, P.leaf3, a1 + 0.7 + k * 1.4, 1.44, at, parent, { edge: false })
    } else {
      box(0.5, 0.9, len, P.wood, at, 0.14, c, parent)
      box(0.42, 0.4, len - 0.1, P.leaf2, at, 1.04, c, parent)
      for (let k = 0; k < n; k++) box(0.5, 0.35, 0.5, P.leaf3, at, 1.44, a1 + 0.7 + k * 1.4, parent, { edge: false })
    }
  }

  // ---------------------------------------------------------------------------
  //  Le bâtiment (sur le modèle de OpenSpace4.html) : UN seul plateau, entouré
  //  de murs à fenêtres, qui S'AGRANDIT à chaque chantier. Au fond, des pièces
  //  fermées (le bureau vitré de Clawd) ; au centre, l'Agora ; autour, les
  //  zones ouvertes : un tapis de couleur et des haies basses aux coins.
  //
  //      colonne :   -1        0        1
  //      rang -1 : [lecture][BUREAU ][ café  ]   ← le fond
  //      rang  0 : [ zone1 ][ AGORA ][ zone2 ]
  //      rang  1 : [ zone3 ][ zone5 ][ zone4 ]
  // ---------------------------------------------------------------------------
  const ZONES = [[-1, 0], [1, 0], [-1, 1], [1, 1], [0, 1]]
  const CASES = ZONES // (nom historique, utilisé par definirPieces)
  const BUREAU = [0, -1], AGORA = [0, 0]
  const H_BAS = 0.7 // murs de devant (est, sud) : bas, pour qu'on voie dedans

  const cle2 = ([cx, cz]) => cx + ',' + cz
  const memeCase = (a, b) => a[0] === b[0] && a[1] === b[1]

  /** Les cases couvertes par le bâtiment : le rectangle qui contient tout. */
  function emprise(zonesPrises) {
    let x0 = 0, x1 = 0, z0 = -1, z1 = 0
    for (const [cx, cz] of zonesPrises) { x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); z1 = Math.max(z1, cz) }
    return { x0, x1, z0, z1 }
  }
  let EMPRISE = emprise([])

  // Les bords réels (en mètres), animés quand le bâtiment s'agrandit
  const bordsDe = e => ({ x0: e.x0 * CELLULE - DEMI, x1: e.x1 * CELLULE + DEMI, z0: e.z0 * CELLULE - DEMI, z1: e.z1 * CELLULE + DEMI })
  let bords = bordsDe(EMPRISE), bordsCible = { ...bords }
  const bat = {} // les morceaux du bâtiment qui suivent les bords

  function construireBatiment() {
    const g = new T.Group(); scene.add(g)
    bat.g = g
    bat.socle = box(1, 1.0, 1, P.base, 0, -1.0, 0, g, { cast: false, carre: true })
    bat.sol = box(1, 0.14, 1, 0xffffff, 0, 0, 0, g, { cast: false, carre: true, map: TEX.carrelage(0xe9e4da, 1, 1) })
    const mur = (h, ep) => ({ corps: box(1, h, ep, P.wallIn, 0, 0, 0, g, { std: true, carre: true }), cap: box(1, 0.16, ep + 0.06, P.woodLight, 0, h, 0, g, { carre: true }) })
    bat.nord = mur(H_MUR, 0.4)
    bat.ouest = mur(H_MUR, 0.4)
    bat.sud = mur(H_BAS, 0.4)
    bat.est = mur(H_BAS, 0.4)
    // est/ouest : la boîte s'allonge en x, on la tourne d'un quart de tour
    for (const m of [bat.ouest, bat.est]) { m.corps.rotation.y = Math.PI / 2; m.cap.rotation.y = Math.PI / 2 }
    bat.fenOuest = new T.Group(); g.add(bat.fenOuest)
    bat.fenNord = new T.Group(); g.add(bat.fenNord)
    bat.decor = new Map() // case → groupe de décor (bureau, agora, coins)
    placerBords()
    majFenetres()
    majDecor(true)
  }

  /** Recale sol, socle et murs sur les bords actuels. */
  function placerBords() {
    const { x0, x1, z0, z1 } = bords, w = x1 - x0, l = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
    bat.socle.scale.set(w + 0.6, 1, l + 0.6); bat.socle.position.set(cx, -0.5, cz)
    bat.sol.scale.set(w, 1, l); bat.sol.position.set(cx, 0.07, cz)
    bat.sol.material.map.repeat.set(w / 3, l / 3)
    const poser = (m, h, x, z, sx, sz) => {
      m.corps.scale.set(sx, 1, sz); m.corps.position.set(x, h / 2, z)
      m.cap.scale.set(sx, 1, sz); m.cap.position.set(x, h + 0.08, z)
    }
    poser(bat.nord, H_MUR, cx, z0 + 0.2, w, 1)
    poser(bat.sud, H_BAS, cx, z1 - 0.2, w, 1)
    // les murs est/ouest : la boîte fait 1 de long en x → on la tourne via l'échelle
    poser(bat.ouest, H_MUR, x0 + 0.2, cz, l, 1)
    poser(bat.est, H_BAS, x1 - 0.2, cz, l, 1)
    bat.fenOuest.position.x = x0
  }

  /** Les fenêtres : une par colonne au nord, une par rang à l'ouest. */
  function majFenetres() {
    VITRES.length = 0
    for (const grp of [bat.fenNord, bat.fenOuest]) while (grp.children.length) grp.remove(grp.children[0])
    for (let c = EMPRISE.x0; c <= EMPRISE.x1; c++) fenetre(c * CELLULE + 3.2, EMPRISE.z0 * CELLULE - DEMI + 0.25, bat.fenNord)
    for (let r = EMPRISE.z0; r <= EMPRISE.z1; r++) {
      const f = new T.Group(); f.position.set(0.25, 0, r * CELLULE + (r === -1 ? 3 : 0)); f.rotation.y = Math.PI / 2
      fenetre(0, 0, f); bat.fenOuest.add(f)
    }
  }

  // ---- Les pièces du fond et les coins libres --------------------------------
  function decorBureau(g) {
    sol(CELLULE - 0.6, CELLULE - 0.6, SOL.bureau, 'parquet', 0, 0, g, 0.14, 0.04)
    sol(7, 5.5, 0xa9c4da, 'moquette', 0.6, -1.2, g, 0.18, 0.03)
    etagere(-3.6, -DEMI + 1.0, g)
    meubleBureau(0.6, -3.4, g)
    chaise(0.6, -2.3, Math.PI, P.terra, g)
    plante(5.6, -5.6, g, 0.9, 0)
    vapeur(1.8, 1.85, -3.0, g) // la tasse de Clawd est chaude
    horlogeMurale(-0.2, 2.3, -DEMI + 0.5, g)
    lampadaire(-1.6, -5.4, g)
    // les cloisons vitrées, et la façade sur l'Agora avec sa porte au milieu
    const vitre = (w, l, x, z) => {
      box(w, 0.5, l, P.wood, x, 0, z, g)
      box(w, H_MUR - 0.8, l, P.glass, x, 0.5, z, g, { transparent: true, opacity: 0.3, depthWrite: false, edge: false, cast: false })
      box(w, 0.3, l, P.wood, x, H_MUR - 0.3, z, g, { cast: false })
    }
    vitre(0.3, CELLULE - 0.4, -DEMI + 0.15, 0)
    vitre(0.3, CELLULE - 0.4, DEMI - 0.15, 0)
    vitre(5.2, 0.3, -4.6, DEMI - 0.15)
    vitre(5.2, 0.3, 4.6, DEMI - 0.15)
    ;[-1, 1].forEach(k => box(0.3, 2.9, 0.4, P.wood, k * 1.85, 0, DEMI - 0.15, g))
    box(3.4, H_MUR - 2.9, 0.3, P.wood, 0, 2.9, DEMI - 0.15, g, { cast: false })
    plaqueCanevas(2.6, 0.5, 100, (c, W, H) => {
      c.fillStyle = '#fdfbf6'; c.fillRect(0, 0, W, H)
      c.strokeStyle = '#d4b48a'; c.lineWidth = 6; c.strokeRect(3, 3, W - 6, H - 6)
      c.fillStyle = '#4a443d'; c.font = 'bold ' + (H * 0.5 | 0) + 'px "Segoe UI", system-ui, sans-serif'
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BUREAU DE CLAWD', W / 2, H / 2)
    }, 0, H_MUR + 0.35, DEMI + 0.05, g)
  }

  function decorAgora(g) {
    cyl(4.6, 4.6, 0.04, 0xf3d6c2, 0, 0.14, 0, g, { seg: 32 }).castShadow = false
    cyl(4.1, 4.1, 0.045, 0xf8e5d6, 0, 0.14, 0, g, { seg: 32 }).castShadow = false
    // les poufs et la table basse, dans le quart du fond (hors des allées)
    cyl(0.8, 0.8, 0.55, P.woodLight, -4.3, 0.14, -4.3, g, { seg: 12 })
    ;[[-5.6, -3.0, 0xb9a3dc], [-3.0, -5.6, 0x8cc59a], [-5.8, -5.4, P.terra]].forEach(([x, z, c]) => cyl(0.5, 0.55, 0.5, c, x, 0.14, z, g, { seg: 12 }))
    plante(5.4, -5.4, g, 1.0, 1)
    plante(-5.6, 5.6, g, 0.8, 0)
    chat(-3.0, 0.64, -5.6, g) // il dort sur le pouf vert
    // la lampe de la table basse
    const l = new T.Group(); l.position.set(-4.3, 0.14, -4.3); g.add(l)
    cyl(0.12, 0.14, 0.05, P.inkSoft, 0, 0.55, 0, l, { seg: 10 })
    cyl(0.03, 0.03, 0.42, P.inkSoft, 0, 0.6, 0, l, { seg: 6 })
    lampe(l, cyl(0.16, 0.27, 0.3, 0xf6ead2, 0, 0.98, 0, l, { seg: 12, emissive: 0xffd27a, emissiveIntensity: 0 }), 0, 0, 1.5)
  }

  function decorLecture(g) {
    etagere(-3.6, -DEMI + 1.0, g); etagere(-DEMI + 1.0, -3.6, g, Math.PI / 2)
    cyl(0.55, 0.6, 0.5, 0xbfd5e4, -3.4, 0.14, -3.2, g, { seg: 12 })
    plante(4.8, -5.6, g, 1, 0)
    cadre(-DEMI + 0.45, 1.9, -0.6, g, Math.PI / 2, PAYSAGE)
  }

  function decorCafe(g) {
    box(5.0, 1.5, 1.4, 0xd9cfc0, -2.6, 0.14, -DEMI + 1.1, g)
    box(5.2, 0.14, 1.6, P.white, -2.6, 1.64, -DEMI + 1.1, g)
    box(1.0, 0.9, 0.8, 0xe58a6e, -4.0, 1.78, -DEMI + 1.1, g)
    cyl(0.14, 0.12, 0.25, P.white, -2.8, 1.78, -DEMI + 1.2, g)
    ;[-4.2, -2.6, -1.0].forEach(x => cyl(0.38, 0.38, 0.75, 0x9fbfa0, x, 0.14, -3.6, g, { seg: 10 }))
    plante(-5.6, -1.2, g, 0.9, 1)
    vapeur(-4.0, 2.68, -DEMI + 1.1, g) // la machine à café
    vapeur(-2.8, 2.03, -DEMI + 1.2, g)
    cadre(-1.2, 2.55, -DEMI + 0.47, g, 0, AFFICHE_CAFE, 1.2, 1.0)
  }

  function decorLibre(g) { plante(-5.4, 5.4, g, 0.8, 0) }

  function decorDe(c) {
    if (memeCase(c, BUREAU)) return decorBureau
    if (memeCase(c, AGORA)) return decorAgora
    if (memeCase(c, [-1, -1])) return decorLecture
    if (memeCase(c, [1, -1])) return decorCafe
    return decorLibre
  }

  /** Met le décor des cases libres en accord avec l'emprise et les zones. */
  function majDecor(direct) {
    const voulues = new Set()
    for (let cx = EMPRISE.x0; cx <= EMPRISE.x1; cx++) for (let cz = EMPRISE.z0; cz <= EMPRISE.z1; cz++) {
      const c = [cx, cz]
      if (![...PIECES.values()].some(p => memeCase(p.case, c))) voulues.add(cle2(c))
    }
    for (const [k, grp] of bat.decor) if (!voulues.has(k)) { bat.decor.delete(k); effacer(grp) }
    for (const k of voulues) if (!bat.decor.has(k)) {
      const c = k.split(',').map(Number)
      const grp = new T.Group(); grp.position.set(c[0] * CELLULE, 0, c[1] * CELLULE); scene.add(grp)
      decorDe(c)(grp)
      bat.decor.set(k, grp)
      if (!direct) surgir(grp, 0.25)
    }
  }

  /** Fait sortir un groupe du sol (écrasé, puis il s'étire et rebondit). */
  function surgir(g, retard = 0) {
    g.scale.set(0.85, 0.01, 0.85)
    const duree = reduit ? 0.01 : 0.9
    let t0 = -retard
    ANIMS.push(dt => {
      t0 += dt
      const k = Math.max(0, Math.min(1, t0 / duree))
      const rebond = 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2)
      g.scale.set(0.85 + 0.15 * k, Math.max(0.01, k === 0 ? 0.01 : rebond), 0.85 + 0.15 * k)
      return k < 1
    })
  }

  /** Fait rentrer un groupe dans le sol, puis le libère. */
  function effacer(g) {
    let t0 = 0
    const duree = reduit ? 0.01 : 0.45
    ANIMS.push(dt => {
      t0 += dt
      const k = Math.min(1, t0 / duree)
      g.scale.set(1 - 0.15 * k, Math.max(0.01, 1 - k), 1 - 0.15 * k)
      if (k >= 1) {
        if (g.parent) g.parent.remove(g) // un collègue est rangé dans sa pièce, pas dans la scène
        g.traverse(o => {
          if (o.material) {
            if (o.material.map) o.material.map.dispose()
            if (o.material !== ARETE) o.material.dispose()
          }
        })
        return false
      }
      return true
    })
  }

  /** Le bâtiment suit ses zones : les murs glissent vers leur nouvelle place. */
  function agrandir() {
    const e = emprise([...PIECES.values()].map(p => p.case))
    const change = e.x0 !== EMPRISE.x0 || e.x1 !== EMPRISE.x1 || e.z1 !== EMPRISE.z1
    EMPRISE = e
    bordsCible = bordsDe(e)
    majDecor(false)
    if (!change) return
    majFenetres()
    const depart = { ...bords }
    let t0 = 0
    const duree = reduit ? 0.01 : 0.8
    ANIMS.push(dt => {
      t0 += dt
      const k = Math.min(1, t0 / duree), s = 1 - Math.pow(1 - k, 3)
      for (const b of ['x0', 'x1', 'z0', 'z1']) bords[b] = depart[b] + (bordsCible[b] - depart[b]) * s
      placerBords()
      return k < 1
    })
  }

  // ---------------------------------------------------------------------------
  //  Les zones des chantiers
  // ---------------------------------------------------------------------------
  const MAISON = { x: 1.2, z: 1.2 } // la place de Clawd dans l'Agora
  const PIECES = new Map() // cle -> { g, nom, case, etiquette }
  // Là où Clawd se tient dans une zone : devant, entre la caméra et le reste.
  // Rien n'est posé entre cette place et la caméra.
  const PLACE = { x: 2.6, z: 2.6 }

  const ACCESSOIRE = {
    etudes: g => { etagere(-3.9, -DEMI + 1.2, g); etagere(-DEMI + 1.2, -3.9, g, Math.PI / 2) },
    travail: g => tableauBlanc(-4.4, -DEMI + 1.4, g),
    perso: g => chevalet(-4.4, -4.4, g),
    emploi: g => panneauAnnonces(-4.4, -DEMI + 1.4, g),
    autre: g => coinDetente(-4.4, -4.4, g),
  }

  const estZone = c => [...PIECES.values()].some(p => memeCase(p.case, c))

  /** Les haies basses de la zone : seulement aux coins, le milieu reste ouvert. */
  function haiesDeZone(c, g) {
    const L = 3.0
    // nord et ouest : toujours (sauf contre le mur du bâtiment, à l'ouest)
    const cotes = [['x', -DEMI], ['z', -DEMI]]
    // sud et est : seulement si la voisine n'est pas une zone (sinon c'est elle qui la pose)
    if (!estZone([c[0], c[1] + 1])) cotes.push(['x', DEMI])
    if (!estZone([c[0] + 1, c[1]])) cotes.push(['z', DEMI])
    for (const [axe, at] of cotes) {
      const auBord = axe === 'z' ? (c[0] + (at > 0 ? 1 : -1) < EMPRISE.x0 || c[0] + (at > 0 ? 1 : -1) > EMPRISE.x1)
        : (c[1] + (at > 0 ? 1 : -1) > EMPRISE.z1)
      if (auBord) continue // il y a déjà le mur du bâtiment
      haie(axe, -DEMI + 0.25, -DEMI + 0.25 + L, at, g)
      haie(axe, DEMI - 0.25 - L, DEMI - 0.25, at, g)
    }
  }

  function construirePiece(cle, nom, [cx, cz]) {
    const g = new T.Group()
    g.position.set(cx * CELLULE, 0, cz * CELLULE)
    scene.add(g)
    sol(CELLULE - 1.2, CELLULE - 1.2, SOL[cle] || SOL.autre, 'moquette', 0, 0, g, 0.14, 0.05)
    ;(ACCESSOIRE[cle] || ACCESSOIRE.autre)(g)
    ;(DETAILS[cle] || DETAILS.autre)(g)
    // la place réservée de Clawd : un rond de la couleur de la zone
    cyl(1.1, 1.1, 0.04, ACCENT[cle] || ACCENT.autre, PLACE.x, 0.19, PLACE.z, g, { seg: 24 }).castShadow = false
    const t = plaqueNom(nom, ACCENT[cle] || ACCENT.autre, false, g)
    const haies = new T.Group(); g.add(haies)

    const etiquette = document.createElement('div')
    etiquette.className = 'etiquette-piece'
    etiquette.style.setProperty('--c', ACCENT[cle] || ACCENT.autre)
    etiquette.textContent = nom
    etiquette.addEventListener('click', () => { for (const f of ecouteursZone) f(cle) })
    calqueEtiquettes.append(etiquette)

    surgir(g, 0.3) // les murs glissent d'abord, puis la zone s'installe
    if (!reduit) setTimeout(() => poussiere(cx * CELLULE, cz * CELLULE), 300)

    return { g, nom, case: [cx, cz], totem: t, etiquette, cle, haies }
  }

  /** Les haies dépendent des voisines : on les repose toutes après un changement. */
  function majHaies() {
    for (const p of PIECES.values()) {
      while (p.haies.children.length) p.haies.remove(p.haies.children[0])
      haiesDeZone(p.case, p.haies)
    }
  }

  function detruire(piece) {
    piece.etiquette.remove()
    effacer(piece.g)
  }

  /** Pose exactement ces zones, dans cet ordre. Anime ce qui change. */
  function definirPieces(liste) {
    const voulues = new Map()
    liste.slice(0, CASES.length).forEach((p, i) => voulues.set(p.cle, { ...p, case: CASES[i] }))

    for (const [cle, piece] of PIECES) {
      const v = voulues.get(cle)
      if (!v || !memeCase(v.case, piece.case)) {
        detruire(piece)
        PIECES.delete(cle)
      }
    }
    for (const [cle, v] of voulues) {
      const existante = PIECES.get(cle)
      if (existante) {
        if (existante.nom !== v.nom) {
          existante.nom = v.nom
          existante.totem.userData.renommer(v.nom)
          existante.etiquette.textContent = v.nom
        }
      } else {
        PIECES.set(cle, construirePiece(cle, v.nom, v.case))
      }
    }
    agrandir()
    majHaies()
    recadrerSoleil()
  }

  // ---------------------------------------------------------------------------
  //  Les collègues embauchés : chacun à son bureau, dans sa zone.
  //  Les postes sont hors des allées et jamais entre la caméra et la place de
  //  Clawd : une colonne devant à gauche, une colonne au fond à droite.
  // ---------------------------------------------------------------------------
  const POSTES = [[-5.2, 2.8], [-5.2, 4.5], [-5.2, 6.1], [3.0, -2.6], [3.0, -4.3]]
  const EQUIPE = new Map() // zone|nom → { g, zone }
  const ecouteursZone = []

  // Un collègue qui fait travailler une autre IA n'a pas la couleur de Clawd :
  // on voit d'un coup d'œil qui travaille avec quoi. (Look générique, aucun logo.)
  const LOOK = {
    claude: { corps: CORPS, clair: CORPS_CLAIR, sombre: CORPS_SOMBRE, antenne: false },
    antigravity: { corps: 0x7fa6c9, clair: 0x9cbdd9, sombre: 0x5f86a9, antenne: true },
    codex: { corps: 0x8fb39a, clair: 0xaacbb4, sombre: 0x6f937a, antenne: true },
  }

  function construireCollegue(nom, accent, ia = 'claude', mission = '') {
    const L = LOOK[ia] || LOOK.claude
    const g = new T.Group()
    // le bureau, son écran, et la plaque à son nom
    box(1.7, 0.08, 0.8, P.woodLight, 0, 0.82, 0, g)
    ;[-0.78, 0.78].forEach(x => box(0.08, 0.82, 0.72, P.wood, x, 0, 0, g))
    box(0.08, 0.3, 0.08, P.inkSoft, 0, 0.9, -0.22, g, { edge: false })
    box(0.8, 0.5, 0.06, P.ink, 0, 1.1, -0.25, g)
    const ecran = box(0.7, 0.4, 0.02, 0xcfe3ef, 0, 1.15, -0.21, g, { edge: false, emissive: 0xcfe3ef, emissiveIntensity: 0.5 })
    objetBureau(objetDe(mission), g, accent)
    plaqueCanevas(1.5, 0.32, 120, (c, W, H) => {
      c.fillStyle = '#fdfbf6'; c.fillRect(0, 0, W, H)
      c.fillStyle = accent; c.fillRect(0, 0, 10, H)
      c.fillStyle = '#3f3a33'; c.font = 'bold ' + (H * 0.55 | 0) + 'px "Segoe UI", system-ui, sans-serif'
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(nom, W / 2 + 5, H / 2, W - 24)
    }, 0, 0.6, 0.41, g)
    // le petit Clawd, debout à droite de son bureau, face à nous
    const c = new T.Group(); c.position.set(1.45, 0, 0.2); c.rotation.y = Math.PI / 4; g.add(c)
    ;[-0.27, -0.09, 0.09, 0.27].forEach(x => box(0.13, 0.22, 0.16, L.sombre, x, 0, 0, c))
    box(0.8, 0.62, 0.62, L.corps, 0, 0.2, 0, c)
    box(0.81, 0.1, 0.63, L.clair, 0, 0.72, 0, c, { edge: false })
    ;[-1, 1].forEach(k => box(0.13, 0.3, 0.18, L.sombre, k * 0.47, 0.3, 0, c))
    if (L.antenne) { // la petite antenne : il parle à une autre IA
      cyl(0.03, 0.03, 0.35, P.inkSoft, 0, 0.82, 0, c, { seg: 6 })
      cyl(0.09, 0.09, 0.12, 0xf6e27a, 0, 1.15, 0, c, { seg: 10, emissive: 0x806010, emissiveIntensity: 0.4 })
    }
    box(0.18, 0.18, 0.03, accent, 0.2, 0.28, 0.32, c, { edge: false }) // son badge
    plaqueCanevas(0.76, 0.5, 128, (x, W, H) => {
      x.fillStyle = '#1f1a17'
      ;[0.32, 0.68].forEach(k => x.fillRect(W * k - 7, H * 0.3, 14, 22))
      x.fillStyle = '#fff'; [0.32, 0.68].forEach(k => x.fillRect(W * k - 1, H * 0.32, 6, 6))
      x.strokeStyle = '#1f1a17'; x.lineWidth = 5
      x.beginPath(); x.arc(W / 2, H * 0.62, 12, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke()
    }, 0, 0.52, 0.315, c)
    const ph = Math.random() * 6
    // Au travail : il se tourne vers son écran, sautille vite, l'écran clignote.
    g.userData.travaille = false
    ANIMS.push(() => {
      const t = g.userData.travaille
      c.position.y = t ? Math.abs(Math.sin(horloge * 9 + ph)) * 0.09 : (1 + Math.sin(horloge * 2 + ph)) * 0.025
      c.rotation.y += ((t ? -Math.PI / 3 : Math.PI / 4) - c.rotation.y) * 0.12
      ecran.material.emissiveIntensity = t ? 0.55 + Math.sin(horloge * 14) * 0.35 : 0.5
      return g.parent !== null
    })
    return g
  }

  // ---------------------------------------------------------------------------
  //  « L'image qui enseigne » : des signes au-dessus de ce qui cloche.
  //  💤 un collègue qui dort, un nuage pour un collègue en difficulté,
  //  un panneau « poste à pourvoir » dans une zone vide.
  // ---------------------------------------------------------------------------
  const SIGNES = new Map() // « type@clé » → sprite

  function dessinSigne(type) {
    const c = document.createElement('canvas')
    c.width = 256; c.height = 256
    const x = c.getContext('2d')
    const police = px => 'bold ' + px + 'px "Segoe UI", system-ui, sans-serif'
    if (type === 'dort') {
      x.fillStyle = '#5f7fa8'; x.strokeStyle = '#fdfbf6'; x.lineWidth = 10; x.lineJoin = 'round'
      ;[[110, 40, 215], [80, 128, 140], [56, 186, 80]].forEach(([px, gx, gy]) => {
        x.font = police(px); x.strokeText('Z', gx, gy); x.fillText('Z', gx, gy)
      })
    } else if (type === 'nuage') {
      x.fillStyle = '#9aa0a8'
      ;[[85, 110, 50], [140, 92, 62], [190, 115, 45], [130, 130, 50]].forEach(([cx, cy, r]) => { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill() })
      x.strokeStyle = '#6f9fd6'; x.lineWidth = 9; x.lineCap = 'round'
      ;[90, 135, 180].forEach(px => { x.beginPath(); x.moveTo(px, 185); x.lineTo(px - 12, 230); x.stroke() })
    } else { // pourvoir
      x.fillStyle = '#8a6a4a'; x.fillRect(120, 150, 16, 106)
      x.fillStyle = '#fdfbf6'; x.strokeStyle = '#d9825b'; x.lineWidth = 10
      x.beginPath(); x.rect(14, 40, 228, 120); x.fill(); x.stroke()
      x.fillStyle = '#3f3a33'; x.textAlign = 'center'; x.textBaseline = 'middle'
      x.font = police(40); x.fillText('Poste', 128, 78); x.fillText('à pourvoir', 128, 124)
    }
    return c
  }

  /** liste : [{ type: 'dort'|'nuage', collegue: 'zone|nom' } | { type: 'pourvoir', zone }] */
  function definirSignes(liste) {
    const voulus = new Map((liste || []).map(x => [x.type + '@' + (x.collegue || x.zone), x]))
    for (const [k, sp] of SIGNES) {
      const hote = sp.userData.hote
      if (voulus.has(k) && hote && hote.parent) continue
      if (sp.parent) sp.parent.remove(sp)
      sp.material.map.dispose(); sp.material.dispose()
      SIGNES.delete(k)
    }
    for (const [k, x] of voulus) {
      if (SIGNES.has(k)) continue
      let hote, pos, taille
      if (x.collegue) {
        const e = EQUIPE.get(x.collegue); if (!e) continue
        hote = e.g; pos = [1.45, 1.85, 0.2]; taille = 0.95
      } else {
        const p = PIECES.get(x.zone); if (!p) continue
        hote = p.g; pos = [-1.2, 1.6, -1.2]; taille = 3
      }
      const sp = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(dessinSigne(x.type)), transparent: true, depthWrite: false }))
      sp.scale.set(taille, taille, 1)
      sp.position.set(...pos)
      sp.userData.hote = hote
      hote.add(sp)
      SIGNES.set(k, sp)
      const y0 = pos[1], ph = Math.random() * 6
      ANIMS.push(() => { sp.position.y = y0 + Math.sin(horloge * 1.6 + ph) * 0.08; return sp.parent !== null })
    }
  }

  /** Pose exactement cette équipe (lue sur le disque). Le nouveau venu surgit. */
  function definirEquipe(liste, nouveau) {
    const voulus = new Map(), parZone = {}
    for (const a of liste || []) {
      const i = parZone[a.zone] = (parZone[a.zone] || 0) + 1
      if (i > POSTES.length) continue
      voulus.set(a.zone + '|' + a.nom, { a, poste: POSTES[i - 1] })
    }
    for (const [k, e] of EQUIPE) {
      const piece = PIECES.get(e.zone)
      if (!voulus.has(k) || !piece || e.g.parent !== piece.g) {
        if (e.g.parent) effacer(e.g)
        EQUIPE.delete(k)
      }
    }
    for (const [k, { a, poste }] of voulus) {
      const piece = PIECES.get(a.zone)
      if (!piece) continue
      let e = EQUIPE.get(k)
      if (!e) {
        e = { g: construireCollegue(a.nom, ACCENT[a.zone] || ACCENT.autre, a.ia, a.mission), zone: a.zone }
        piece.g.add(e.g)
        EQUIPE.set(k, e)
        if (a.nom === nouveau) {
          surgir(e.g)
          confettis(piece.g.position.x + poste[0], 2.4, piece.g.position.z + poste[1])
        }
      }
      e.g.position.set(poste[0], 0.19, poste[1])
    }
  }

  // ---------------------------------------------------------------------------
  //  Clawd
  // ---------------------------------------------------------------------------
  const clawd = {}

  function construireClawd() {
    const g = new T.Group(); scene.add(g)
    const corps = new T.Group(); g.add(corps)
    ;[-0.45, -0.15, 0.15, 0.45].forEach(x => box(0.22, 0.34, 0.26, CORPS_SOMBRE, x, 0, 0, corps))
    box(1.3, 1.0, 1.0, CORPS, 0, 0.3, 0, corps)
    box(1.32, 0.16, 1.02, CORPS_CLAIR, 0, 1.15, 0, corps, { edge: false })

    const bras = cote => {
      const p = new T.Group(); p.position.set(cote * 0.77, 1.08, 0); corps.add(p)
      box(0.22, 0.5, 0.3, CORPS_SOMBRE, 0, -0.5, 0, p)
      return p
    }
    clawd.brasG = bras(-1)
    clawd.brasD = bras(1)

    // Le visage est dessiné au canevas : c'est là que vit l'expression.
    const c = document.createElement('canvas'); c.width = 256; c.height = 200
    const tex = new T.CanvasTexture(c)
    const visage = new T.Mesh(new T.PlaneGeometry(1.24, 0.97),
      new T.MeshBasicMaterial({ map: tex, transparent: true }))
    visage.position.set(0, 0.8, 0.507)
    corps.add(visage)

    // Le carnet et le crayon, pour la prise de notes
    const carnet = new T.Group(); carnet.position.set(0.55, 0.5, 0.72); carnet.rotation.set(-0.7, -0.3, 0)
    box(0.6, 0.05, 0.46, P.white, 0, 0, 0, carnet)
    box(0.44, 0.01, 0.04, P.grey, 0, 0.05, -0.05, carnet, { edge: false })
    box(0.32, 0.01, 0.04, P.grey, -0.06, 0.05, 0.07, carnet, { edge: false })
    const crayon = new T.Group(); carnet.add(crayon)
    const mine = cyl(0.035, 0.035, 0.42, 0xe8b84b, 0, 0, 0, crayon, { seg: 6 })
    mine.rotation.z = 1.0; mine.position.set(0.1, 0.22, 0)
    corps.add(carnet)

    Object.assign(clawd, {
      g, corps, carnet, crayon, visage: { c, tex, ctx: c.getContext('2d') },
      humeur: 'neuf', fermes: false, x: MAISON.x, z: MAISON.z, cap: Math.PI / 4,
      trajet: null, etapes: [], sauts: 0, tSaut: 0, prochainClin: 3, libre: true,
    })
    g.position.set(MAISON.x, 0.19, MAISON.z)
    g.rotation.y = Math.PI / 4
    dessinerVisage()
  }

  /** Le visage, à partir des dessins 2D validés (yeux carrés, arcs, lunettes). */
  function dessinerVisage() {
    const { ctx: g, tex } = clawd.visage
    const h = clawd.humeur
    const ENCRE = '#1f1b16', TRAIT = '#8d4631'
    g.clearRect(0, 0, 256, 200)
    g.lineCap = 'round'

    const arcs = epais => {
      g.strokeStyle = ENCRE; g.lineWidth = epais
      ;[84, 172].forEach(cx => { g.beginPath(); g.arc(cx, 92, 22, Math.PI * 1.05, Math.PI * 1.95); g.stroke() })
    }
    const yeuxCarres = (y, taille) => {
      g.fillStyle = ENCRE
      if (clawd.fermes) {
        ;[84, 172].forEach(cx => g.fillRect(cx - taille / 2, y + taille / 2 - 4, taille, 8))
        return
      }
      ;[84, 172].forEach(cx => {
        g.beginPath(); g.roundRect(cx - taille / 2, y, taille, taille, 6); g.fill()
      })
      g.fillStyle = 'rgba(255,255,255,.92)'
      ;[84, 172].forEach(cx => g.fillRect(cx - taille / 2 + 6, y + 6, taille * 0.28, taille * 0.28))
    }
    const joues = () => {
      g.fillStyle = 'rgba(232,138,110,.65)'
      ;[46, 210].forEach(cx => { g.beginPath(); g.arc(cx, 122, 14, 0, Math.PI * 2); g.fill() })
    }

    if (h === 'joie') {
      arcs(14)
      joues()
      g.fillStyle = TRAIT
      g.beginPath(); g.moveTo(96, 126); g.quadraticCurveTo(128, 178, 160, 126); g.closePath(); g.fill()
      g.fillStyle = '#e8907c'
      g.beginPath(); g.moveTo(110, 148); g.quadraticCurveTo(128, 164, 146, 148); g.closePath(); g.fill()
    } else if (h === 'content') {
      arcs(11)
      g.strokeStyle = TRAIT; g.lineWidth = 9
      g.beginPath(); g.moveTo(106, 132); g.quadraticCurveTo(128, 152, 150, 132); g.stroke()
    } else if (h === 'note') {
      // regard baissé derrière les lunettes
      g.fillStyle = ENCRE
      ;[84, 172].forEach(cx => g.fillRect(cx - 16, clawd.fermes ? 102 : 92, 32, clawd.fermes ? 6 : 22))
      g.strokeStyle = ENCRE; g.lineWidth = 8; g.fillStyle = 'rgba(220,234,242,.4)'
      ;[84, 172].forEach(cx => { g.beginPath(); g.roundRect(cx - 34, 70, 68, 56, 8); g.fill(); g.stroke() })
      g.fillStyle = ENCRE; g.fillRect(118, 90, 20, 8); g.fillRect(4, 84, 46, 8); g.fillRect(206, 84, 46, 8)
      g.fillStyle = TRAIT; g.beginPath(); g.roundRect(114, 148, 28, 9, 4); g.fill()
    } else if (h === 'sourcil') {
      yeuxCarres(70, 44)
      g.fillStyle = TRAIT
      g.save(); g.translate(176, 46); g.rotate(-0.25); g.beginPath(); g.roundRect(-30, -6, 60, 12, 5); g.fill(); g.restore()
      g.beginPath(); g.roundRect(104, 150, 48, 10, 4); g.fill()
    } else {
      yeuxCarres(66, 48)
    }
    tex.needsUpdate = true
  }

  function humeur(h) {
    if (clawd.humeur === h) return
    clawd.humeur = h
    dessinerVisage()
  }

  // ---- Les trajets : on passe par les ouvertures, jamais à travers ----------
  // Chaque case communique avec ses voisines par le passage laissé au milieu
  // de la haie qui les sépare. On cherche donc un chemin de case en case
  // (parcours en largeur), et Clawd passe par le milieu de chaque frontière.

  const caseDe = (x, z) => [Math.round(x / CELLULE), Math.round(z / CELLULE)]
  const cleCase = ([cx, cz]) => cx + ',' + cz

  function casesOccupees() {
    const s = new Set()
    for (let cx = EMPRISE.x0; cx <= EMPRISE.x1; cx++) for (let cz = EMPRISE.z0; cz <= EMPRISE.z1; cz++) s.add(cx + ',' + cz)
    return s
  }
  // Les cloisons vitrées du bureau : on n'y entre que par sa porte, côté Agora.
  const passage = (a, b) => {
    const bu = cleCase(BUREAU)
    if (cleCase(a) === bu) return cleCase(b) === cleCase(AGORA)
    if (cleCase(b) === bu) return cleCase(a) === cleCase(AGORA)
    return true
  }

  function cheminDeCases(depart, arrivee) {
    const occupees = casesOccupees()
    const vus = new Map([[cleCase(depart), null]])
    const file = [depart]
    while (file.length) {
      const c = file.shift()
      if (cleCase(c) === cleCase(arrivee)) break
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const v = [c[0] + dx, c[1] + dz]
        if (occupees.has(cleCase(v)) && !vus.has(cleCase(v)) && passage(c, v)) { vus.set(cleCase(v), c); file.push(v) }
      }
    }
    if (!vus.has(cleCase(arrivee))) return [depart, arrivee]
    const chemin = []
    for (let c = arrivee; c; c = vus.get(cleCase(c))) chemin.unshift(c)
    return chemin
  }

  /** Clawd va quelque part en sautillant, par les passages. */
  function aller(x, z) {
    const cases = cheminDeCases(caseDe(clawd.x, clawd.z), caseDe(x, z))
    const points = []
    const centre = c => ({ x: c[0] * CELLULE, z: c[1] * CELLULE })
    // il rejoint d'abord le milieu de sa pièce (la croix est toujours libre)
    if (cases.length > 1) points.push(centre(cases[0]))
    for (let i = 1; i < cases.length; i++) {
      // le milieu de la frontière entre deux cases = le passage dans la haie
      points.push({
        x: (cases[i - 1][0] + cases[i][0]) / 2 * CELLULE,
        z: (cases[i - 1][1] + cases[i][1]) / 2 * CELLULE,
      })
    }
    // ... et le milieu de la pièce d'arrivée, avant d'aller à sa place
    if (cases.length > 1) points.push(centre(cases[cases.length - 1]))
    points.push({ x, z })
    clawd.etapes = points
    clawd.trajet = null
    etapeSuivante()
  }

  function etapeSuivante() {
    const p = clawd.etapes.shift()
    if (!p) return
    const dx = p.x - clawd.x, dz = p.z - clawd.z, dist = Math.hypot(dx, dz)
    if (dist < 0.05) return etapeSuivante()
    clawd.trajet = { x0: clawd.x, z0: clawd.z, x: p.x, z: p.z, t: 0, duree: reduit ? 0.01 : Math.max(0.3, dist / 10) }
    clawd.cap = Math.atan2(dx, dz)
  }

  function clawdVers(cle) {
    if (cle === 'bureau' || !PIECES.has(cle)) return aller(MAISON.x, MAISON.z)
    const [cx, cz] = PIECES.get(cle).case
    aller(cx * CELLULE + PLACE.x, cz * CELLULE + PLACE.z)
  }

  function feter(n = 2) { clawd.sauts = n; clawd.tSaut = 0 }

  function animerClawd(dt) {
    const c = clawd
    let y = 0.19
    // déplacement
    if (c.trajet) {
      const tr = c.trajet
      tr.t += dt
      const k = Math.min(1, tr.t / tr.duree)
      c.x = tr.x0 + (tr.x - tr.x0) * k
      c.z = tr.z0 + (tr.z - tr.z0) * k
      const bonds = Math.max(1, Math.round(tr.duree / 0.32))
      y += Math.abs(Math.sin(k * Math.PI * bonds)) * 0.55
      if (k >= 1) {
        c.trajet = null
        if (c.etapes.length) etapeSuivante()
        else c.cap = Math.PI / 4
      }
    }
    // orientation douce
    let d = c.cap - c.g.rotation.y
    d = Math.atan2(Math.sin(d), Math.cos(d))
    c.g.rotation.y += d * Math.min(1, dt * 8)

    // sauts de joie, avec écrasement à l'atterrissage
    let sx = 1, sy = 1
    if (c.sauts > 0 && !reduit) {
      c.tSaut += dt
      const k = c.tSaut / 0.62
      if (k >= 1) { c.sauts--; c.tSaut = 0 } else {
        y += Math.sin(Math.min(1, k / 0.75) * Math.PI) * 1.1
        if (k < 0.15) { sx = 1.12; sy = 0.86 } else if (k < 0.6) { sx = 0.93; sy = 1.1 } else if (k > 0.8) { sx = 1.1; sy = 0.9 }
      }
    } else if (!reduit) {
      y += (1 + Math.sin(horloge * 2.2)) * 0.03 // respiration : jamais sous le sol
    }
    c.g.position.set(c.x, y, c.z)
    c.corps.scale.set(sx, sy, sx)
    c.corps.rotation.z = c.humeur === 'sourcil' ? -0.06 : 0

    // bras
    const t = horloge
    if (c.humeur === 'joie') {
      c.brasG.rotation.set(0, 0, -2.5 + Math.sin(t * 9) * 0.3)
      c.brasD.rotation.set(0, 0, 2.5 - Math.sin(t * 9) * 0.3)
    } else if (c.humeur === 'note') {
      c.brasG.rotation.set(0, 0, 0)
      c.brasD.rotation.set(-0.9 + Math.sin(t * 11) * 0.08, 0, 0.35)
      c.crayon.position.set(Math.sin(t * 7) * 0.1, 0, Math.cos(t * 5) * 0.05)
    } else {
      c.brasG.rotation.set(0, 0, Math.sin(t * 1.6) * 0.06)
      c.brasD.rotation.set(0, 0, -Math.sin(t * 1.6) * 0.06)
    }
    c.carnet.visible = c.humeur === 'note'

    // clignement
    c.prochainClin -= dt
    if (!c.fermes && c.prochainClin <= 0 && c.humeur !== 'joie' && c.humeur !== 'content') {
      c.fermes = true; dessinerVisage()
      setTimeout(() => { c.fermes = false; dessinerVisage() }, 130)
      c.prochainClin = 2.5 + Math.random() * 3
    }
  }

  // ---------------------------------------------------------------------------
  //  L'œuf
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  //  L'œuf de dessin animé : lisse, crème mat, plus large en bas qu'en haut.
  //  Il est fait de DEUX morceaux qui se rejoignent sur une fissure en zigzag :
  //  le bas (la coquille qui reste) et le haut (le « chapeau » que Clawd
  //  soulève avec sa tête). Assez grand pour Clawd à sa vraie taille.
  // ---------------------------------------------------------------------------
  const OEUF = { x: -1.0, z: -1.0 }
  const O_RX = 1.15, O_RY = 1.5, O_C = 1.5 // demi-largeur, demi-hauteur, centre
  const DENTS = 10, O_COL = 60 // 60 colonnes = 3 par demi-dent : la fissure tombe pile
  const FISSURE_Y = O_C + 0.9, FISSURE_AMP = 0.28
  const CREME = 0xfbf3e4, CREME_DEDANS = 0xe8dac2, BORD = 0xf4e9d5, TRAIT = 0x8b7a62
  let oeuf = null

  /** La hauteur de la fissure en zigzag, selon l'angle autour de l'œuf. */
  function hFissure(a) {
    const t = (((a / (Math.PI * 2)) * DENTS) % 1 + 1) % 1
    return FISSURE_Y - FISSURE_AMP / 2 + (t < 0.5 ? t : 1 - t) * 2 * FISSURE_AMP
  }
  const thetaDe = y => Math.acos(Math.max(-1, Math.min(1, (O_C - y) / O_RY)))
  /** Un point de la surface : angle autour (a), angle du bas vers le haut (θ). */
  function surface(a, th, k = 1) {
    const r = O_RX * Math.sin(th) * (1 + 0.1 * Math.cos(th)) * k // plus large en bas
    const y = O_C + (-O_RY * Math.cos(th)) * k
    return new T.Vector3(r * Math.sin(a), y, r * Math.cos(a))
  }

  /** Un morceau de coquille, entre deux hauteurs qui dépendent de l'angle. */
  function morceau(yDe, yA, k, dy) {
    const L = 22, pos = [], nor = [], idx = []
    for (let i = 0; i <= O_COL; i++) {
      const a = i / O_COL * Math.PI * 2
      const t0 = thetaDe(yDe(a)), t1 = thetaDe(yA(a))
      for (let j = 0; j <= L; j++) {
        const p = surface(a, t0 + (t1 - t0) * j / L, k)
        pos.push(p.x, p.y - dy, p.z)
        const n = new T.Vector3(p.x / (O_RX * O_RX), (p.y - O_C) / (O_RY * O_RY), p.z / (O_RX * O_RX)).normalize()
        nor.push(n.x, n.y, n.z)
      }
    }
    for (let i = 0; i < O_COL; i++) for (let j = 0; j < L; j++) {
      const a = i * (L + 1) + j, b = a + L + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
    g.setIndex(idx)
    return g
  }

  /** La tranche de la coquille le long de la fissure (son épaisseur). */
  function tranche(dy) {
    const pos = [], idx = []
    for (let i = 0; i <= O_COL; i++) {
      const a = i / O_COL * Math.PI * 2, th = thetaDe(hFissure(a))
      const e = surface(a, th, 1), d = surface(a, th, 0.94)
      pos.push(e.x, e.y - dy, e.z, d.x, d.y - dy, d.z)
      if (i < O_COL) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2) }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(idx); g.computeVertexNormals()
    return g
  }

  function coquille(yDe, yA, dy, parent) {
    const ext = new T.Mesh(morceau(yDe, yA, 1, dy), new T.MeshLambertMaterial({ color: CREME }))
    ext.castShadow = true; ext.receiveShadow = true
    const int = new T.Mesh(morceau(yDe, yA, 0.94, dy), new T.MeshLambertMaterial({ color: CREME_DEDANS, side: T.BackSide }))
    const bord = new T.Mesh(tranche(dy), new T.MeshLambertMaterial({ color: BORD, side: T.DoubleSide }))
    parent.add(ext, int, bord)
  }

  /** Les taches douces, posées à plat sur la coquille. */
  const TACHES = [[0.35, 1.25, 0xf6dcc6, 0.26], [1.3, 1.75, 0xdbe9df, 0.2], [2.3, 1.5, 0xf6e8bf, 0.24],
    [-0.5, 1.9, 0xdbe9df, 0.18], [1.0, 2.15, 0xf6e8bf, 0.16], [-1.2, 1.35, 0xf6dcc6, 0.2]]
  function taches(enHaut, dy, parent) {
    for (const [a, th, c, r] of TACHES) {
      const p = surface(a, th)
      if ((p.y > hFissure(a) + 0.12) !== enHaut || Math.abs(p.y - hFissure(a)) < 0.25) continue
      const m = new T.Mesh(new T.SphereGeometry(r, 16, 8), new T.MeshLambertMaterial({ color: c }))
      m.scale.set(1, 1, 0.12)
      const n = new T.Vector3(p.x / (O_RX * O_RX), (p.y - O_C) / (O_RY * O_RY), p.z / (O_RX * O_RX)).normalize()
      m.position.copy(p).addScaledVector(n, -0.005); m.position.y -= dy
      m.lookAt(m.position.clone().add(n))
      parent.add(m)
    }
  }

  /** Casse le bas de la coquille en éclats courbes, prêts à s'envoler. */
  function eclatsDuBas(parent) {
    const haut = Math.acos(Math.max(-1, Math.min(1, (FISSURE_Y - FISSURE_AMP / 2 - O_C) / O_RY)))
    const bandes = [[haut, 1.75], [1.75, 2.4], [2.4, Math.PI]], SECTEURS = 12, eclats = []
    for (const [t0, t1] of bandes) for (let i = 0; i < SECTEURS; i++) {
      const geo = new T.SphereGeometry(1, 6, 4, i / SECTEURS * Math.PI * 2, Math.PI * 2 / SECTEURS, t0, t1 - t0)
      geo.scale(O_RX, O_RY, O_RX)
      geo.translate(0, O_C, 0)
      geo.computeBoundingBox()
      const c = new T.Vector3(); geo.boundingBox.getCenter(c)
      geo.translate(-c.x, -c.y, -c.z)
      const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color: CREME, side: T.DoubleSide }))
      m.castShadow = true
      m.position.copy(c)
      parent.add(m)
      const dir = new T.Vector3(c.x, 0, c.z).normalize()
      eclats.push({ m, v: new T.Vector3(dir.x * (2.2 + Math.random() * 1.6), 2.2 + Math.random() * 2.2, dir.z * (2.2 + Math.random() * 1.6)),
        w: new T.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 10) })
    }
    return eclats
  }

  function poserOeuf() {
    const g = new T.Group(); g.position.set(OEUF.x, 0.19, OEUF.z); scene.add(g)
    // le bas
    const bas = new T.Group(); g.add(bas)
    coquille(() => O_C - O_RY, hFissure, 0, bas)
    taches(false, 0, bas)
    // le haut : son pivot est au milieu de la fissure, pour basculer joliment
    const chapeau = new T.Group(); chapeau.position.y = FISSURE_Y; g.add(chapeau)
    coquille(hFissure, () => O_C + O_RY, FISSURE_Y, chapeau)
    taches(true, FISSURE_Y, chapeau)
    // la fissure, dessinée petit à petit (un trait sombre juste au-dessus de la surface)
    const chemin = new T.CurvePath()
    const pt = i => { const a = i / O_COL * Math.PI * 2 + Math.PI / 4; return surface(a, thetaDe(hFissure(a)), 1.012) }
    for (let i = 0; i < O_COL; i++) chemin.add(new T.LineCurve3(pt(i), pt(i + 1)))
    const tube = new T.TubeGeometry(chemin, O_COL * 2, 0.035, 5, true)
    const fissure = new T.Mesh(tube, new T.MeshBasicMaterial({ color: TRAIT }))
    tube.setDrawRange(0, 0)
    g.add(fissure)

    oeuf = { g, bas, chapeau, fissure, tube }
    clawd.g.visible = false
    clawd.libre = false
    clawd.carnet.visible = false
    clawd.x = OEUF.x; clawd.z = OEUF.z
    clawd.g.position.set(OEUF.x, 0.19 + 0.5, OEUF.z)
    clawd.g.rotation.set(0, Math.PI / 4, 0)
    clawd.corps.scale.set(1, 1, 1)
    clawd.brasG.rotation.set(0, 0, 0)
    clawd.brasD.rotation.set(0, 0, 0)
    humeur('neuf')
  }

  function confettis(x, y, z) {
    const couleurs = [0xe58a6e, 0x7fb0d8, 0x8cc59a, 0xeccb6a, 0xb9a3dc, 0xf3c1c1]
    for (let i = 0; i < 22; i++) {
      const m = new T.Mesh(boxGeo(0.14, 0.14, 0.05), new T.MeshBasicMaterial({ color: couleurs[i % 6], transparent: true }))
      m.position.set(x, y, z); scene.add(m)
      const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 3
      const vit = new T.Vector3(Math.cos(a) * v * 0.5, 5 + Math.random() * 4, Math.sin(a) * v * 0.5)
      let t = 0
      ANIMS.push(dt => {
        t += dt
        vit.y -= 12 * dt
        m.position.addScaledVector(vit, dt)
        m.rotation.x += dt * 8; m.rotation.y += dt * 6
        m.material.opacity = Math.max(0, 1 - t / 1.6)
        if (t > 1.6) { scene.remove(m); m.material.dispose(); return false }
        return true
      })
    }
  }

  function poussiere(x, z, rayon = 5) {
    for (let i = 0; i < 10; i++) {
      const m = new T.Mesh(boxGeo(0.4, 0.4, 0.4), new T.MeshBasicMaterial({ color: 0xe6dccb, transparent: true, opacity: 0.8 }))
      const a = i / 10 * Math.PI * 2
      m.position.set(x + Math.cos(a) * rayon, 0.3, z + Math.sin(a) * rayon); scene.add(m)
      let t = 0
      ANIMS.push(dt => {
        t += dt
        m.position.x += Math.cos(a) * dt * 2; m.position.z += Math.sin(a) * dt * 2; m.position.y += dt * 0.8
        m.scale.setScalar((rayon < 3 ? 0.45 : 1) * (1 + t * 1.5))
        m.material.opacity = Math.max(0, 0.8 - t / 0.8)
        if (t > 0.8) { scene.remove(m); m.material.dispose(); return false }
        return true
      })
    }
  }

  /**
   * L'éclosion, racontée comme un dessin animé :
   *   0,2 · 0,85 · 1,5 s  trois tremblements, avec des pauses
   *   2,1 s               « toc » : un éclat saute, la fissure commence devant
   *   2,4 → 2,9 s         la fissure fait le tour
   *   3,0 s               le chapeau saute et retombe de travers
   *   3,5 → 3,85 s        Clawd pousse : sa tête sort, le chapeau posé dessus
   *   3,95 → 4,75 s       il regarde à gauche, à droite, cligne des yeux
   *   4,8 → 5,2 s         il secoue la tête : le chapeau glisse et tombe
   *   5,3 → 6,0 s         il saute dehors, jusqu'à sa place
   *   6,0 s               il atterrit ; la coquille s'efface dans un petit nuage
   *   6,3 s               il fait la fête
   * Se résout quand tout est fini.
   */
  function eclore() {
    if (!oeuf) poserOeuf()
    const { g, bas, chapeau, tube } = oeuf
    const fini = () => {
      scene.remove(g)
      g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose() })
      oeuf = null
      clawd.carnet.visible = true
      clawd.corps.rotation.set(0, 0, 0)
    }
    if (reduit) {
      fini()
      Object.assign(clawd, { x: MAISON.x, z: MAISON.z, libre: true })
      clawd.g.position.set(MAISON.x, 0.19, MAISON.z)
      clawd.g.visible = true
      return Promise.resolve()
    }
    const BAS_TAPI = 0.5, BAS_SORTI = 1.75, HAUT_TETE = 1.31
    const SECOUSSES = [[0.2, 0.45, 0.05], [0.85, 0.45, 0.07], [1.5, 0.6, 0.1], [2.95, 0.25, 0.04]]
    const total = tube.index.count
    // l'éclat du « toc »
    const eclat = box(0.2, 0.08, 0.16, CREME, 0, 0, 0, g, { edge: false })
    const depart = surface(Math.PI / 4, 2.6, 1.0)
    eclat.position.copy(depart); eclat.visible = false
    const vEclat = new T.Vector3(1.4, 3.2, 1.4)
    // la chute du chapeau
    const chute = { v: new T.Vector3(), w: 0, t: 0 }
    const ease = u => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3)

    return new Promise(resoudre => {
      let t = 0, etape = 0, eclats = null, tEclats = 0
      ANIMS.push(dt => {
        t += dt
        // 1. les tremblements, pivot à la base
        let rz = 0
        for (const [d, l, amp] of SECOUSSES) if (t >= d && t < d + l) { const u = (t - d) / l; rz = Math.sin(u * Math.PI * 4) * amp * (1 - u) }
        g.rotation.z = rz; g.rotation.x = rz * 0.6

        // 2. toc ! l'éclat saute, la fissure démarre devant
        if (etape === 0 && t >= 2.1) { etape = 1; eclat.visible = true }
        if (etape >= 1 && eclat.visible) {
          vEclat.y -= 13 * dt
          eclat.position.addScaledVector(vEclat, dt)
          eclat.rotation.x += dt * 9; eclat.rotation.z += dt * 7
          if (eclat.position.y < 0.05) eclat.visible = false
        }
        if (t >= 2.1 && t < 3.0) {
          const k = t < 2.4 ? 0.06 * (t - 2.1) / 0.3 : 0.06 + 0.94 * (t - 2.4) / 0.5
          tube.setDrawRange(0, Math.floor(total * Math.min(1, k) / 6) * 6)
        }
        // 3. le chapeau saute et retombe, un peu de travers
        if (t >= 3.0 && t < 3.5) {
          const u = (t - 3.0) / 0.5
          chapeau.position.y = FISSURE_Y + Math.max(0, Math.sin(u * Math.PI)) * 0.45
          chapeau.rotation.z = -0.12 * ease(u / 0.6)
          oeuf.fissure.visible = false
        }
        // 4. la tête sort, le chapeau posé dessus
        let base = BAS_TAPI
        if (t >= 3.5) {
          if (etape === 1) { etape = 2; clawd.g.visible = true }
          base = BAS_TAPI + (BAS_SORTI - BAS_TAPI) * ease((t - 3.5) / 0.35)
        }
        if (etape === 2 || etape === 3) {
          clawd.g.position.y = 0.19 + base
          // il regarde à gauche, à droite, puis devant
          let cap = Math.PI / 4
          if (t > 3.95 && t < 4.35) cap += 0.55
          else if (t >= 4.35 && t < 4.75) cap -= 0.55
          clawd.g.rotation.y += (cap - clawd.g.rotation.y) * Math.min(1, dt * 10)
          const ferme = t > 4.55 && t < 4.67
          if (ferme !== clawd.fermes) { clawd.fermes = ferme; dessinerVisage() }
          // il secoue la tête
          clawd.corps.rotation.z = t > 4.8 && t < 5.2 ? Math.sin((t - 4.8) * 38) * 0.12 : 0
          if (etape === 2) {
            // le chapeau reste posé sur sa tête et tourne avec elle
            chapeau.position.y = Math.max(chapeau.position.y, base + HAUT_TETE + 0.2)
            if (t > 3.5) {
              chapeau.rotation.y = clawd.g.rotation.y - Math.PI / 4
              chapeau.rotation.z = -0.12 + clawd.corps.rotation.z * 1.5
            }
            if (t >= 5.0) {
              // il glisse et tombe sur le côté gauche (vu de la caméra)
              etape = 3
              chute.v.set(-1.6, 1.2, 0.6)
              chute.w = 5
            }
          }
          // élan avant le saut
          const elan = t > 5.15 && t < 5.3 ? 1 - (t - 5.15) / 0.15 * 0.2 : 1
          clawd.corps.scale.set(2 - elan, elan, 2 - elan)
        }
        // la chute du chapeau : il tombe, roule, s'efface
        if (etape >= 3 && chapeau.visible) {
          chute.t += dt
          chute.v.y -= 13 * dt
          chapeau.position.addScaledVector(chute.v, dt)
          chapeau.rotation.z += chute.w * dt
          if (chapeau.position.y < 0.5) {
            chapeau.position.y = 0.5; chute.v.multiplyScalar(0.4); chute.v.y = Math.abs(chute.v.y) * 0.3; chute.w *= 0.4
          }
          if (chute.t > 0.7) {
            const s = Math.max(0, 1 - (chute.t - 0.7) / 0.4)
            chapeau.scale.setScalar(s)
            if (s === 0) chapeau.visible = false
          }
        }
        // 5. il saute dehors, jusqu'à sa place
        if (etape === 3 && t >= 5.3) { etape = 4; humeur('joie'); bas.visible = false; eclats = eclatsDuBas(g); tEclats = 0 }
        if (etape === 4) {
          const u = Math.min(1, (t - 5.3) / 0.7)
          clawd.x = OEUF.x + (MAISON.x - OEUF.x) * u
          clawd.z = OEUF.z + (MAISON.z - OEUF.z) * u
          const depuis = 0.19 + BAS_SORTI
          clawd.g.position.set(clawd.x, depuis + (0.19 - depuis) * u + Math.sin(u * Math.PI) * 1.6, clawd.z)
          clawd.g.rotation.y = Math.PI / 4
          clawd.corps.scale.set(...(u < 0.4 ? [0.9, 1.15, 0.9] : u > 0.92 ? [1.12, 0.86, 1.12] : [1, 1, 1]))
          clawd.brasG.rotation.set(0, 0, -2.5)
          clawd.brasD.rotation.set(0, 0, 2.5)
          if (u >= 1) etape = 5
        }
        // 6. la coquille s'efface dans un petit nuage
        // 6. les éclats s'éparpillent, rebondissent une fois, puis disparaissent
        if (eclats) {
          tEclats += dt
          const fond = Math.max(0, 1 - Math.max(0, tEclats - 0.6) / 0.5)
          for (const e of eclats) {
            e.v.y -= 13 * dt
            e.m.position.addScaledVector(e.v, dt)
            if (e.m.position.y < 0.15) { e.m.position.y = 0.15; e.v.y = Math.abs(e.v.y) * 0.3; e.v.x *= 0.6; e.v.z *= 0.6; e.w.multiplyScalar(0.5) }
            e.m.rotation.x += e.w.x * dt; e.m.rotation.y += e.w.y * dt; e.m.rotation.z += e.w.z * dt
            e.m.scale.setScalar(Math.max(0.001, fond))
          }
        }
        // 7. la fête
        if (etape === 5 && t >= 6.3) {
          etape = 6
          clawd.corps.scale.set(1, 1, 1)
          clawd.carnet.visible = true
          clawd.libre = true
          feter(2)
          confettis(clawd.x, 2.4, clawd.z)
        }
        if (t >= 7.4) { fini(); resoudre(); return false }
        return true
      })
    })
  }

  // ---------------------------------------------------------------------------
  //  Caméra (reprise de la maquette) et cadrages
  // ---------------------------------------------------------------------------
  const VUE = 37, FOV = 30
  const cam = { angle: Math.PI / 4, pitch: 0.64, zoom: 5, x: 0, z: 0 }
  const camT = { ...cam }
  let cadrage = { nom: 'oeuf' }
  let decalageBas = 0.3 // part de l'écran cachée par le panneau, en bas

  function majCamera() {
    const w = hote.clientWidth || 900, h = hote.clientHeight || 600
    camera.aspect = w / h
    const D = VUE / Math.tan(FOV * Math.PI / 360) / cam.zoom
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch)
    camera.position.set(cam.x + Math.cos(cam.angle) * cp * D, sp * D, cam.z + Math.sin(cam.angle) * cp * D)
    camera.lookAt(cam.x, 0, cam.z)
    camera.updateProjectionMatrix()
  }

  function etendue() {
    const { x0, x1, z0, z1 } = EMPRISE
    return {
      cx: (x0 + x1) / 2 * CELLULE, cz: (z0 + z1) / 2 * CELLULE,
      taille: (Math.max(x1 - x0, z1 - z0) + 1) * CELLULE,
    }
  }

  function viser() {
    let x, z, zoom
    if (cadrage.nom === 'oeuf') { x = OEUF.x - Math.cos(cam.angle) * 2.2; z = OEUF.z - Math.sin(cam.angle) * 2.2; zoom = 6.4 }
    else if (cadrage.nom === 'libre' && libre) {
      camT.x = libre.x; camT.z = libre.z; camT.zoom = libre.zoom
      camT.angle = cam.angle; camT.pitch = cam.pitch
      return
    }
    else if (cadrage.nom === 'clawd') { x = clawd.x; z = clawd.z; zoom = 5.2 }
    else if (cadrage.nom === 'collegue' && EQUIPE.has(cadrage.cle)) {
      const p = EQUIPE.get(cadrage.cle).g.getWorldPosition(new T.Vector3())
      x = p.x + 0.6; z = p.z; zoom = 5.2
    }
    else if (cadrage.nom === 'piece' && PIECES.has(cadrage.cle)) {
      const [cx, cz] = PIECES.get(cadrage.cle).case
      x = cx * CELLULE; z = cz * CELLULE; zoom = 4
    } else {
      const e = etendue()
      x = e.cx; z = e.cz; zoom = Math.min(3.6, 64 / (e.taille + 8))
    }
    // On vise un peu devant le sujet : il remonte à l'écran, au-dessus du panneau.
    const k = (VUE / zoom) * decalageBas * 1.1
    camT.x = x + Math.cos(cam.angle) * k
    camT.z = z + Math.sin(cam.angle) * k
    camT.zoom = zoom
    camT.angle = ANGLE0; camT.pitch = PENTE0
  }

  function lisserCamera(dt) {
    viser()
    const f = Math.min(1, dt * 3.2)
    let bouge = false
    for (const k of ['zoom', 'x', 'z', 'angle', 'pitch']) {
      let d = camT[k] - cam[k]
      if (k === 'angle') d = Math.atan2(Math.sin(d), Math.cos(d)) // le plus court chemin
      if (Math.abs(d) > 0.0005) { cam[k] += d * f; bouge = true }
    }
    if (bouge) majCamera()
  }

  function vue(nom, cle) { cadrage = { nom, cle }; quitterLibre() }

  // ---- La caméra libre : glisser pour tourner, clic droit (ou Maj) pour
  //  déplacer, molette pour zoomer, double-clic pour revenir. L'écran suivant
  //  reprend son cadrage habituel, en douceur.
  const ANGLE0 = Math.PI / 4, PENTE0 = 0.64
  let libre = null, avantLibre = null
  const ecouteursLibre = []
  const borne = (v, a, b) => Math.min(b, Math.max(a, v))
  function passerEnLibre() {
    if (libre) return
    libre = { x: cam.x, z: cam.z, zoom: cam.zoom }
    avantLibre = cadrage
    cadrage = { nom: 'libre' }
    for (const f of ecouteursLibre) f(true)
  }
  function quitterLibre() {
    if (!libre) return
    libre = null
    for (const f of ecouteursLibre) f(false)
  }
  function recentrer() { if (libre) vue(avantLibre.nom, avantLibre.cle) }
  function brancherSouris(el) {
    let glisse = null
    el.addEventListener('contextmenu', e => e.preventDefault())
    el.addEventListener('pointerdown', e => {
      glisse = { x: e.clientX, y: e.clientY, deplacer: e.button !== 0 || e.shiftKey, bouge: false }
      try { el.setPointerCapture(e.pointerId) } catch { /* événement simulé */ }
    })
    el.addEventListener('pointermove', e => {
      if (!glisse) return
      const dx = e.clientX - glisse.x, dy = e.clientY - glisse.y
      if (!glisse.bouge && Math.hypot(dx, dy) < 3) return // un simple clic ne bouge rien
      glisse.bouge = true
      glisse.x = e.clientX; glisse.y = e.clientY
      passerEnLibre()
      if (glisse.deplacer) {
        const D = VUE / Math.tan(FOV * Math.PI / 360) / cam.zoom
        const k = 2 * D * Math.tan(FOV * Math.PI / 360) / el.clientHeight // unités par pixel
        const a = cam.angle, fx = -Math.cos(a), fz = -Math.sin(a), rx = Math.sin(a), rz = -Math.cos(a)
        const sp = Math.max(0.35, Math.sin(cam.pitch))
        const e2 = etendue()
        libre.x = borne(libre.x + (-rx * dx + fx * dy / sp) * k, e2.cx - e2.taille, e2.cx + e2.taille)
        libre.z = borne(libre.z + (-rz * dx + fz * dy / sp) * k, e2.cz - e2.taille, e2.cz + e2.taille)
        cam.x = libre.x; cam.z = libre.z
      } else {
        cam.angle += dx * 0.006
        cam.pitch = borne(cam.pitch + dy * 0.004, 0.32, 1.35)
      }
      majCamera()
    })
    const lacher = () => { glisse = null }
    el.addEventListener('pointerup', lacher)
    el.addEventListener('pointercancel', lacher)
    el.addEventListener('wheel', e => {
      e.preventDefault()
      passerEnLibre()
      libre.zoom = borne(libre.zoom * Math.exp(-e.deltaY * 0.0012), 1.1, 14)
    }, { passive: false })
    el.addEventListener('dblclick', recentrer)
  }

  // ---------------------------------------------------------------------------
  //  Lumière, rendu, boucle
  // ---------------------------------------------------------------------------
  let soleil

  function recadrerSoleil() {
    const e = etendue()
    soleil.position.set(e.cx - 28, 70, e.cz + 42)
    soleil.target.position.set(e.cx, 0, e.cz)
    soleil.target.updateMatrixWorld()
  }

  const ecouteurs = []
  const v3 = new T.Vector3()

  function versEcran(x, y, z) {
    v3.set(x, y, z).project(camera)
    return { x: (v3.x * 0.5 + 0.5) * hote.clientWidth, y: (-v3.y * 0.5 + 0.5) * hote.clientHeight }
  }

  let dernier = performance.now()
  function boucle(maintenant) {
    requestAnimationFrame(boucle)
    const dt = Math.min(0.05, (maintenant - dernier) / 1000)
    dernier = maintenant
    horloge += dt
    for (let i = ANIMS.length - 1; i >= 0; i--) if (!ANIMS[i](dt)) ANIMS.splice(i, 1)
    if (clawd.libre) animerClawd(dt)
    lisserCamera(dt)
    ambiance()

    for (const p of PIECES.values()) {
      const e = versEcran(p.g.position.x, 0.2, p.g.position.z + DEMI - 0.6)
      p.etiquette.style.left = e.x + 'px'
      p.etiquette.style.top = e.y + 'px'
    }
    const tete = versEcran(clawd.x, clawd.g.position.y + 2.0, clawd.z)
    const posOeuf = versEcran(OEUF.x, 3.0, OEUF.z)
    for (const f of ecouteurs) f({ tete: oeuf && !clawd.g.visible ? posOeuf : tete })
    renderer.render(scene, camera)
  }

  // ---------------------------------------------------------------------------
  //  Démarrage
  // ---------------------------------------------------------------------------
  function demarrer(conteneur, etiquettes) {
    hote = conteneur
    calqueEtiquettes = etiquettes
    scene = new T.Scene()
    camera = new T.PerspectiveCamera(FOV, 1, 1, 1500)

    renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setClearColor(0x000000, 0)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    hote.append(renderer.domElement)
    brancherSouris(renderer.domElement)

    ciel = new T.HemisphereLight(0xfffaf0, 0xe6dccb, 0.46)
    ambiante = new T.AmbientLight(0xffffff, 0.12)
    scene.add(ciel, ambiante)
    soleil = new T.DirectionalLight(0xfff2dc, 0.62)
    soleil.castShadow = true
    soleil.shadow.mapSize.set(2048, 2048)
    Object.assign(soleil.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 220 })
    soleil.shadow.camera.updateProjectionMatrix()
    soleil.shadow.bias = -0.0005
    soleil.shadow.normalBias = 0.03
    scene.add(soleil, soleil.target)

    construireBatiment()
    construireClawd()
    recadrerSoleil()

    const redimensionner = () => {
      renderer.setSize(hote.clientWidth || 900, hote.clientHeight || 600)
      majCamera()
    }
    new ResizeObserver(redimensionner).observe(hote)
    redimensionner()
    viser()
    Object.assign(cam, camT)
    majCamera()
    requestAnimationFrame(boucle)
  }

  window.Scene3D = Object.freeze({
    demarrer,
    poserOeuf,
    eclore,
    humeur,
    feter: () => { feter(2); confettis(clawd.x, 2.2, clawd.z) },
    vue,
    clawdVers,
    definirPieces,
    definirEquipe,
    surClicZone: f => ecouteursZone.push(f),
    /** Le collègue « zone|nom » se met au travail (true) ou s'arrête (false). */
    definirSignes,
    /** lecture seule : les signes posés (vérifications) */
    signes: () => [...SIGNES.keys()],
    collegueTravaille: (cle, oui) => { const e = EQUIPE.get(cle); if (e) e.g.userData.travaille = Boolean(oui) },
    surImage: f => ecouteurs.push(f),
    /** la caméra libre : f(true) quand on la prend en main, f(false) quand on la rend */
    surCameraLibre: f => ecouteursLibre.push(f),
    recentrer,
    /** lecture seule : ce que dessine la carte graphique (vérifications) */
    infoRendu: () => ({ ...renderer.info.render, geometries: renderer.info.memory.geometries }),
    /** vérifications : force l'heure du décor (null = l'heure du PC) */
    forcerHeure: h => { heureForcee = h === null || h === undefined ? null : Number(h) },
    /** lecture seule : l'objet posé sur le bureau d'un collègue, selon sa mission */
    objetDe,
    /** lecture seule : le canevas du visage de Clawd (le portrait de la boîte de dialogue le recopie) */
    visage: () => clawd.visage ? clawd.visage.c : null,
    reserverBas: part => { decalageBas = part },
    // lecture seule : où est Clawd (sert aux vérifications de trajet)
    position: () => ({ x: clawd.x, z: clawd.z, y: clawd.g.position.y, visible: clawd.g.visible }),
    // lecture seule : l'encombrement de chaque objet d'une pièce (vérifications)
    encombrement: cle => {
      const p = PIECES.get(cle); if (!p) return null
      p.g.updateMatrixWorld(true)
      return p.g.children.map(o => {
        const b = new T.Box3().setFromObject(o)
        return { min: [b.min.x - p.g.position.x, b.min.y, b.min.z - p.g.position.z], max: [b.max.x - p.g.position.x, b.max.y, b.max.z - p.g.position.z] }
      })
    },
  })
})()
