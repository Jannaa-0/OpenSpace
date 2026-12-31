// OpenSpace 3 — dehors : la colline, les arbres et les buissons.
// Tout ce qui pousse est colorié point par point, puis soudé : un seul ordre à la
// carte graphique pour toute la forêt, et le vent passe dessus en même temps.
;(function () {
  'use strict'
  const T = window.THREE, O = window.Outils
  const { couleur, garder, hasard, melange, douceur, maille, matiere, boule, lueur } = O
  const TOUR = Math.PI * 2

  // ---------------------------------------------------------------------------
  //  La colline : plate sous l'immeuble, ronde tout autour
  // ---------------------------------------------------------------------------
  const RAYON = 46, BAS = -0.02
  const plat = { x0: -4, x1: 4, z0: -3.6, z1: 3.4 }
  const hors = (v, a, b) => v < a ? a - v : v > b ? v - b : 0
  /** La hauteur du sol à cet endroit. L'immeuble grandit ? Le plat grandit avec lui. */
  function solY(x, z) {
    const dx = hors(x, plat.x0, plat.x1), dz = hors(z, plat.z0, plat.z1), d2 = dx * dx + dz * dz
    // quelques bosses très douces, jamais sous l'immeuble
    const k = douceur((Math.sqrt(d2) - 0.6) / 7), u = x - (x > 0 ? plat.x1 : plat.x0)
    return BAS + Math.sqrt(Math.max(1, RAYON * RAYON - d2)) - RAYON + k * 0.17 * (Math.sin(u * 0.52 + 1.1) * Math.cos(z * 0.44 - 0.6) + Math.sin(u * 0.21 - z * 0.33 + 2))
  }
  /** Le sol : plat entre x0 et x1. Deux tons à peine différents, pour qu'il ne soit pas une plaque. */
  function terrain(x0, x1, [clair, fonce]) {
    plat.x0 = x0; plat.x1 = x1
    const l = x1 - x0 + 68, g = new T.PlaneGeometry(l, 70, Math.round(l * 1.15), 78); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, -2)
    const p = g.attributes.position, C = []
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), c = entre(clair, fonce, 0.42 + 0.3 * Math.sin(x * 0.55 + Math.sin(z * 0.7) * 1.4) * Math.cos(z * 0.62 + 0.4) + 0.2 * Math.sin(x * 0.17 + z * 0.23))
      p.setY(i, solY(x, z)); C.push(c.r, c.g, c.b)
    }
    g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(p.count * 2), 2)); g.computeVertexNormals()
    return g
  }

  // ---------------------------------------------------------------------------
  //  La pâte : on y dépose des surfaces, elle rend une seule forme coloriée
  // ---------------------------------------------------------------------------
  function pate() {
    const P = [], C = [], I = []
    return {
      /** f(angle, v) → [x, y, z], v de haut en bas ; teinte(angle, v, point) → couleur. */
      surface(nu, nv, f, teinte) {
        const base = P.length / 3
        for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { const a = i / nu * TOUR, v = j / nv, q = f(a, v), c = teinte(a, v, q); P.push(q[0], q[1], q[2]); C.push(c.r, c.g, c.b) }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * nu + i, b = base + j * nu + (i + 1) % nu; I.push(a, b, a + nu, b, b + nu, a + nu) }
      },
      /** vent : de combien le sommet se déplace. Le pied, lui, ne bouge pas. */
      finir(vent = 0) {
        const g = new T.BufferGeometry(), n = P.length / 3, U = new Float32Array(n * 2); let haut = 0.01
        for (let i = 0; i < n; i++) haut = Math.max(haut, P[i * 3 + 1])
        for (let i = 0; i < n; i++) U[i * 2] = vent * Math.pow(Math.max(0, P[i * 3 + 1]) / haut, 1.7)
        g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals()
        return g
      },
    }
  }
  const teintes = new Map()
  const lire = hex => { if (!teintes.has(hex)) teintes.set(hex, couleur(hex)); return teintes.get(hex) }
  const entre = (a, b, k) => lire(a).clone().lerp(lire(b), Math.max(0, Math.min(1, k)))
  const NEIGE = '#f7f9ff', OMBRE_NEIGE = '#d6dff4'
  /** L'épaisseur de la neige : pleine au milieu, ronde au bord, et le bord rentre dessous. */
  const epais = (e, v) => v > 0.99 ? -0.014 : e * Math.pow(1 - Math.pow(v, 5), 0.6)

  /** Une branche : un tube qui s'affine, de a vers b. La neige se pose dessus. */
  function branche(p, a, b, r0, r1, hex, neige = 0, pans = 7) {
    const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A).normalize()
    const u = new T.Vector3(0, 0, 1).cross(d); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize(); const w = d.clone().cross(u)
    const tube = (dy, k) => (an, v) => { const t = 1 - v, r = melange(r0, r1, t) * k, q = A.clone().lerp(B, t).addScaledVector(u, Math.cos(an) * r).addScaledVector(w, -Math.sin(an) * r); return [q.x, q.y + dy, q.z] }
    p.surface(pans, 2, tube(0, 1), (an, v) => entre(hex, '#4a3230', v * 0.2))
    if (neige) p.surface(6, 2, tube(r0 * 0.5, 0.84), () => lire(NEIGE))
  }
  /** Un tronc : d'une seule pièce, plus large au pied, un peu de travers. */
  function tronc(p, r, h, hex, penche = 0.06) {
    p.surface(11, 8, (a, v) => {
      const y = h * (1 - v), t = 1 - v, e = r * (melange(1, 0.5, t) + 0.55 * Math.exp(-y * 7) * (1 + 0.3 * Math.sin(a * 4 + 1)))
      return [Math.cos(a) * e + penche * Math.sin(t * 2.6), y, Math.sin(a) * e]
    }, (a, v) => entre(hex, '#4a3230', v * v * 0.45 + 0.08 * Math.sin(a * 5 + v * 9)))
  }

  // ---- Le sapin : des jupes de branches qui retombent, la neige posée dessus ----
  const courbe = new T.SplineCurve([[0, 1], [0.13, 0.9], [0.36, 0.62], [0.66, 0.31], [0.9, 0.09], [1, -0.02], [0.96, -0.1], [0.78, -0.06], [0.42, 0.06], [0, 0.1]].map(([x, y]) => new T.Vector2(x, y)))
  const BORD = 5 / 9 // là où la jupe finit et où le dessous commence
  const PROFIL = Array.from({ length: 361 }, (_, i) => { const q = courbe.getPoint(i / 360), d = courbe.getTangent(i / 360); return [q.x, q.y, -d.y, d.x] })
  const profil = t => { const i = Math.min(359, Math.max(0, t * 360)), n = Math.floor(i), k = i - n; return PROFIL[n].map((v, j) => melange(v, PROFIL[n + 1][j], k)) }
  function jupe(p, { y, h, r, n, phase, ampleur, penche, vert, creux, neige }) {
    const lobe = a => 0.5 + 0.5 * Math.cos(a * n + phase)
    const forme = (a, t, e) => {
      const [k, m, nx, ny] = profil(t), b = lobe(a), autre = Math.sin(a * 2 + phase * 3)
      const rr = (k * r + nx * e) * (1 + ampleur * k * k * (b * 2 - 1) + 0.045 * k * autre)
      return [Math.cos(a) * rr, y + m * h + ny * e - r * k * k * k * (0.17 * b + 0.05 * autre) + Math.cos(a + phase) * penche * k * r, Math.sin(a) * rr]
    }
    p.surface(n * 5, 11, (a, v) => forme(a, v, 0), (a, v) => { const k = profil(v)[0]; return v > BORD ? entre(creux, vert, (1 - v) * 0.7) : entre(creux, vert, 0.22 + k * 0.6 + lobe(a) * k * 0.3) })
    // la neige descend plus ou moins bas : jamais deux langues pareilles
    if (neige) p.surface(n * 5, 7, (a, v) => forme(a, v * BORD * (0.6 + 0.25 * lobe(a) + 0.09 * Math.sin(a * 3 + phase * 2) + 0.05 * Math.sin(a * 5 - phase)), epais(neige, v)), (a, v) => entre(OMBRE_NEIGE, NEIGE, v * 1.7 + 0.15))
    // le bout des branches, pour y accrocher la guirlande
    return Array.from({ length: n }, (_, i) => forme((TOUR * i - phase) / n, BORD, 0.035))
  }
  const modeles = new Map()
  const modele = (cle, faire) => { if (!modeles.has(cle)) { const m = faire(); m.g.userData = { partage: true }; modeles.set(cle, m) } return modeles.get(cle) }

  /** Un sapin. `elan` : mince (moins de 1) ou large (plus de 1). */
  const sapin = ({ graine = 'a', etages = 4, elan = 1, vert = '#5f9079', creux = '#264c45', neige = 0, vent = 0.035 }) => modele(['sapin', graine, etages, elan, vert, neige, vent].join(), () => {
    const p = pate(), r = hasard('sapin' + graine), bouts = []
    tronc(p, 0.13, 0.8, '#8d6552', 0)
    let y = 0.42, haut = 0
    for (let i = 0; i < etages; i++) {
      const k = i / Math.max(1, etages - 1), h = melange(0.94, 0.9, k) * (0.94 + r() * 0.12)
      bouts.push(jupe(p, { y, h, r: melange(1, 0.42, k) * elan * (0.93 + r() * 0.14), n: 9 - Math.round(k * 3), phase: r() * 6, ampleur: melange(0.1, 0.13, k), penche: (r() - 0.5) * 0.09, vert, creux, neige: neige * melange(1, 0.75, k) }))
      haut = y + h; y += h * 0.55
    }
    return { g: p.finir(vent), bouts, haut }
  })

  // ---- Le feuillage : plusieurs boules fondues en une seule masse, sans arête entre elles ----
  /** boules = [[x, y, z, rayon]…] autour du centre c. teinte(hauteur de 0 à 1, creux de 0 à 1) → couleur. */
  function masse(p, c, base, boules, teinte, { nu = 34, nv = 20, aplati = 1, neige = 0 } = {}) {
    const loin = (x, y, z) => { // jusqu'où va la masse dans cette direction ; le creux entre deux boules reste doux
      let somme = Math.pow(base, 10), max = base
      for (const [bx, by, bz, r] of boules) {
        const m = bx * x + by * y + bz * z, d = m * m - (bx * bx + by * by + bz * bz - r * r)
        if (d > 0) { const q = m + Math.sqrt(d); if (q > 0) { somme += Math.pow(q, 10); max = Math.max(max, q) } }
      }
      return Math.pow(somme, 0.1)
    }
    const point = (a, t, e = 0) => { const x = Math.sin(t) * Math.cos(a), y = Math.cos(t), z = Math.sin(t) * Math.sin(a), q = loin(x, y, z) + e; return [c[0] + x * q, c[1] + y * q * aplati, c[2] + z * q] }
    let bas = 1e9, haut = -1e9, court = 1e9, long = 0
    for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { const q = point(i / nu * TOUR, j / nv * Math.PI), l = Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]); bas = Math.min(bas, q[1]); haut = Math.max(haut, q[1]); court = Math.min(court, l); long = Math.max(long, l) }
    p.surface(nu, nv, (a, v) => point(a, v * Math.PI), (a, v, q) => teinte((q[1] - bas) / (haut - bas), (Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) - court) / (long - court)))
    if (neige) p.surface(nu, 7, (a, v) => point(a, v * (1.0 + 0.16 * Math.sin(a * 5 + c[0]) + 0.1 * Math.sin(a * 3 + 2)), epais(neige, v)), (a, v) => entre(NEIGE, OMBRE_NEIGE, v * 0.7))
  }
  const buisson = ({ graine = 'a', clair, fonce, neige = 0, fleur = '' }) => modele(['buisson', graine, clair, neige, fleur].join(), () => {
    const p = pate(), r = hasard('buisson' + graine), boules = []
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + r(), d = 0.2 + r() * 0.24; boules.push([Math.cos(a) * d * 1.5, 0.02 + r() * 0.17, Math.sin(a) * d * 0.85, 0.2 + r() * 0.09]) }
    masse(p, [0, 0.2, 0], 0.3, boules, (h, k) => entre(fonce, clair, h * 0.7 + k * 0.42), { nu: 28, nv: 14, neige })
    if (fleur) fleurs(p, r, 9, () => { const a = r() * TOUR, d = Math.sqrt(r()) * 0.42; return [Math.cos(a) * d * 1.2, 0.5 - d * d * 0.75, Math.sin(a) * d * 0.9 + 0.05] }, fleur)
    return { g: p.finir(0.006) }
  })
  function fleurs(p, r, n, ou, hex) {
    for (let i = 0; i < n; i++) { const [x, y, z] = ou(i), t = 0.034 + r() * 0.018; p.surface(5, 3, (a, v) => [x + Math.cos(a) * Math.sin(v * Math.PI) * t, y + Math.cos(v * Math.PI) * t * 0.8, z + Math.sin(a) * Math.sin(v * Math.PI) * t], (a, v) => entre(hex, '#ffffff', 0.35 - v * 0.35)) }
  }
  /** Un arbre rond. Sans `clair`, il a perdu ses feuilles : il reste ses branches. */
  const rond = ({ graine = 'a', clair = '', fonce = '', bois = '#8d6a58', neige = 0 }) => modele(['rond', graine, clair, bois, neige].join(), () => {
    const p = pate(), r = hasard('rond' + graine), depart = r() * 6
    tronc(p, 0.14, 1.35, bois, (r() - 0.5) * 0.16)
    // les branches se divisent deux fois
    const pousser = (de, angle, monte, l, e, reste) => {
      const vers = [de[0] + Math.cos(angle) * l * Math.cos(monte), de[1] + Math.sin(monte) * l, de[2] + Math.sin(angle) * l * Math.cos(monte)]
      branche(p, de, vers, e, e * 0.55, bois, clair ? 0 : neige)
      if (reste) for (const s of [-1, 1]) pousser(vers, angle + s * (0.45 + r() * 0.4), monte + (r() - 0.3) * 0.45, l * (0.6 + r() * 0.16), e * 0.58, reste - 1)
    }
    for (let i = 0; i < 5; i++) pousser([0, 0.92 + (i % 3) * 0.14, 0], depart + i * TOUR / 5 + r() * 0.3, 0.6 + r() * 0.35, 0.62 + r() * 0.14, 0.058, clair ? 0 : 2)
    pousser([0, 1.24, 0], depart, 1.3, 0.55, 0.06, clair ? 0 : 2)
    if (clair) {
      const boules = []
      for (let i = 0; i < 26; i++) { // réparties tout autour, chacune sa taille
        const h = 0.92 - i / 25 * 1.6, q = Math.sqrt(Math.max(0, 1 - h * h)), a = depart + i * 2.4, d = 0.56 + r() * 0.2
        boules.push([Math.cos(a) * q * d * 1.22, h * d * 1.06, Math.sin(a) * q * d * 1.22, 0.24 + r() * 0.17])
      }
      // un seul dégradé pour tout le feuillage : clair vers le ciel, foncé dessous et dans les creux
      masse(p, [0.02, 2.0, 0], 0.66, boules, (h, k) => entre(fonce, clair, h * 0.78 + k * 0.34 - 0.06), { nu: 46, nv: 28 })
    }
    return { g: p.finir(clair ? 0.045 : 0.018) }
  })
  /** Le pied de l'immeuble : de la neige accumulée l'hiver, une bordure plantée le reste de l'année. */
  function bordure(x0, x1, z, passage, { clair, fonce, neige, fleur }) {
    const p = pate(), r = hasard('bordure')
    let x = x0 + 0.1
    while (x < x1) {
      const t = neige ? 0.24 + r() * 0.2 : 0.13 + r() * r() * 0.24, y = neige ? -0.02 : t * 0.45, zz = z + (r() - 0.5) * 0.12, ph = r() * 9, ap = neige ? 0.52 : 0.9; x += t * 0.62
      if (Math.abs(x - passage) > 0.95 && x < x1 + 0.05) {
        const cx = x
        p.surface(12, 7, (a, v) => { const s = v * Math.PI, q = t * (1 + 0.09 * Math.sin(a * 3 + ph) * Math.sin(s * 3 + ph)); return [cx + Math.sin(s) * Math.cos(a) * q, y + Math.cos(s) * q * ap, zz + Math.sin(s) * Math.sin(a) * q] }, neige ? (a, v) => entre(NEIGE, OMBRE_NEIGE, v * 1.3 - 0.1) : (a, v) => entre(clair, fonce, v * 1.35 - 0.12))
        if (!neige && fleur && r() < 0.62) fleurs(p, r, 2 + Math.floor(r() * 3), () => { const a = r() * TOUR, d = r() * t * 0.75; return [cx + Math.cos(a) * d, y + Math.sqrt(t * t - d * d) * ap + 0.015, zz + Math.sin(a) * d] }, fleur)
      }
      x += t * (neige ? 0.62 : 0.78)
    }
    return p.finir(0)
  }

  const vent = { value: 0 }
  const matiereArbre = () => garder('matiereArbre', () => {
    const m = O.eclairer(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })), lampe = m.onBeforeCompile
    m.onBeforeCompile = s => { lampe(s); s.uniforms.uVent = vent; s.vertexShader = 'uniform float uVent;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed.x += sin( uVent + position.x * 0.4 + position.z * 0.5 ) * uv.x;') }
    return m
  })

  // ---------------------------------------------------------------------------
  //  La forêt : ce qui pousse de chaque côté, selon la saison
  // ---------------------------------------------------------------------------
  const TERRES = { hiver: ['#eef2fa', '#dfe6f4'], printemps: ['#b3cf98', '#9cc084'], ete: ['#9dc081', '#86ae6e'], automne: ['#cdb273', '#b89a5c'] }
  const SAPINS = { hiver: ['#5f9480', '#73a184', '#508878'], printemps: ['#6ba57c', '#86b57e', '#589579'], ete: ['#5f9b74', '#78aa70', '#4e8b72'], automne: ['#6b9472', '#87996a', '#568370'] }
  const CREUX = { hiver: '#2a524b', printemps: '#2f5f4c', ete: '#28574a', automne: '#374f42' }
  const FEUILLES = { hiver: [['', ''], ['', '']], printemps: [['#fbdcd9', '#d8929f'], ['#d3e3a2', '#7da65f']], ete: [['#a8ce84', '#4d8759'], ['#93c07b', '#3f7857']], automne: [['#f6bf62', '#c4683f'], ['#eb9a5e', '#a94b3d']] }
  const BUISSONS = { hiver: ['#7fa98c', '#416e5c', ''], printemps: ['#a9cd8a', '#558d62', '#f4b8c4'], ete: ['#8fbc7a', '#3f7a58', '#f2e2a4'], automne: ['#a9ab68', '#646f48', '#d98a5a'] }
  // [sorte, distance au mur, profondeur, taille, graine, étages, élan, teinte]
  const GAUCHE = [
    ['sapin', 1.95, -1.9, 1.24, 'g1', 5, 0.8, 0], ['sapin', 3.5, -0.5, 0.92, 'g2', 4, 1, 1], ['rond', 5.3, -2.7, 1.5, 'g3', 0, 0, 0],
    ['sapin', 4.9, 1.5, 0.62, 'g4', 3, 1.05, 2], ['sapin', 7.5, -0.9, 1.22, 'g5', 4, 0.95, 2], ['sapin', 9.6, -4.6, 1.75, 'g6', 5, 0.86, 0], ['rond', 10.4, -0.6, 1.2, 'g7', 0, 0, 1],
    ['buisson', 0.95, 0.75, 0.85, 'a'], ['buisson', 2.3, 0.9, 0.62, 'b'], ['buisson', 6.3, 1.2, 0.9, 'c'],
  ]
  const DROITE = [
    ['rond', 2.35, -2.0, 1.45, 'd1', 0, 0, 1], ['fete', 2.0, 0.75, 0.86, 'd2', 4, 0.92, 0], ['sapin', 4.3, -1.0, 1.12, 'd3', 4, 0.98, 2],
    ['sapin', 5.8, -3.4, 1.55, 'd4', 5, 0.82, 1], ['sapin', 6.1, 1.3, 0.66, 'd5', 3, 1.05, 0], ['rond', 7.9, -1.4, 1.25, 'd6', 0, 0, 0], ['sapin', 10.2, -3.8, 1.7, 'd7', 5, 0.9, 2],
    ['buisson', 0.85, 0.1, 0.8, 'b'], ['buisson', 3.7, 0.95, 0.72, 'a'], ['buisson', 8.2, 1.1, 0.95, 'c'],
  ]
  function planter(parent, { x0, x1, saison, fete }) {
    const hiver = saison === 'hiver', neige = hiver ? 0.055 : 0, m = matiereArbre(), ombres = [], tombees = []
    const sol = maille(terrain(x0 - 1.1, x1 + 1.1, TERRES[saison]), m, 0, 0, 0, parent, false); sol.receiveShadow = true
    for (const [cote, liste] of [[-1, GAUCHE], [1, DROITE]]) for (const [sorte, d, z, t, graine, etages, elan, ton] of liste) {
      const x = cote < 0 ? x0 - d : x1 + d, y = solY(x, z) - 0.04, arbre = sorte === 'fete' || sorte === 'sapin'
      const f = arbre ? sapin({ graine, etages, elan, vert: SAPINS[saison][ton], creux: CREUX[saison], neige, vent: sorte === 'fete' ? 0 : 0.035 })
        : sorte === 'rond' ? rond({ graine, clair: FEUILLES[saison][ton][0], fonce: FEUILLES[saison][ton][1], neige })
        : buisson({ graine, clair: BUISSONS[saison][0], fonce: BUISSONS[saison][1], fleur: BUISSONS[saison][2], neige })
      const g = new T.Group(); g.position.set(x, y, z); g.scale.setScalar(t); parent.add(g)
      const q = maille(f.g, m, 0, 0, 0, g); q.rotation.y = hasard(graine + cote)() * TOUR
      if (sorte === 'rond' && !hiver) q.receiveShadow = false // ses creux sont déjà peints
      ombres.push([x, z, (arbre ? 2.7 * elan : sorte === 'rond' ? 1.9 : 1.9) * t])
      if (sorte === 'fete' && fete) guirlande(g.children[0], f)
      if (sorte === 'rond' && (saison === 'automne' || (saison === 'printemps' && ton === 0))) tombees.push([x, z, t, FEUILLES[saison][ton][0]])
    }
    maille(bordure(x0, x1, 2.3, -0.4, { clair: BUISSONS[saison][0], fonce: BUISSONS[saison][1], fleur: BUISSONS[saison][2], neige }), m, 0, BAS, 0, parent)
    if (tombees.length) maille(tapis(tombees), m, 0, 0, 0, parent, false)
    parent.add(auSol(ombres))
  }
  /** Les ombres au pied des arbres, toutes d'un coup : c'est elles qui les posent par terre. */
  function auSol(liste) {
    const P = [], U = [], I = []
    liste.forEach(([x, z, r], i) => { for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const a = x + (u - 0.5) * r * 1.15, b = z + (0.5 - v) * r; P.push(a, solY(a, b) + 0.03, b); U.push(u, v) } I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3) })
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I)
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: O.halo(), color: 0x1a1020, transparent: true, opacity: 0.4, depthWrite: false })); m.renderOrder = 1
    return m
  }
  /** Des feuilles ou des pétales tombés au pied des arbres. */
  function tapis(arbres) {
    const P = [], C = [], I = [], r = hasard('tapis')
    for (const [x, z, t, hex] of arbres) for (let i = 0; i < 70; i++) {
      const a = r() * TOUR, d = Math.sqrt(r()) * 1.75 * t, cx = x + Math.cos(a) * d * 1.2, cz = z + Math.sin(a) * d, o = r() * TOUR, e = 0.045 + r() * 0.04, c = entre(hex, '#a85a45', r() * 0.35), base = P.length / 3
      for (let k = 0; k < 4; k++) { const b = o + k * Math.PI / 2, q = k % 2 ? e * 0.6 : e, px = cx + Math.cos(b) * q, pz = cz - Math.sin(b) * q; P.push(px, solY(px, pz) + 0.022, pz); C.push(c.r, c.g, c.b) }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals()
    return g
  }
  /** La guirlande : elle passe d'un bout de branche à l'autre, et s'allume. */
  function guirlande(arbre, f) {
    const g = new T.Group(); arbre.add(g); arbre.userData.garni = true
    f.bouts.forEach((tour, e) => tour.forEach((a, i) => {
      boule(0.05, ['#ffd27a', '#ff9d7a', '#ffe9b8'][(i + e) % 3], a[0], a[1] + 0.01, a[2], g, { lueur: 1.7 }).castShadow = false
    }))
    const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.075 : 0.17; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) }
    const etoile = maille(garder('etoileSapin', () => new T.ExtrudeGeometry(s, { depth: 0.05, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 })), matiere('#ffd27a', { lueur: 1.7 }), 0, f.haut + 0.08, 0, g, false); etoile.rotation.y = -arbre.rotation.y + 0.25
    lueur('#ffd58a', 1.5, 0.45, g, 0, f.haut + 0.1, 0)
  }

  /** La ville, tout au loin : des immeubles dont les fenêtres s'allument le soir. */
  function ville(parent, matiereLoin) {
    const r = hasard('ville'), P = [], I = []
    for (let i = 0; i < 26; i++) {
      const x = -26 + i * 2.15 + r() * 0.9, h = (2.6 + r() * 4.6) * (1 - Math.abs(i - 13) / 30), l = 1.0 + r() * 0.9, z = -44 - r() * 2
      const etages = r() < 0.45 ? [[l, h], [l * 0.62, h * 1.24]] : [[l, h]]
      for (const [ll, hh] of etages) { const b = new T.Mesh(O.geoBoite(1, 1, 1, 0.02), matiereLoin); b.scale.set(ll, hh + 6, 0.6); b.position.set(x, hh / 2 - 3.6, z); parent.add(b) }
      const cime = etages[etages.length - 1][1] - 0.6
      if (r() < 0.35) { const a = new T.Mesh(O.geoBoite(1, 1, 1, 0.02), matiereLoin); a.scale.set(0.07, 1.1, 0.07); a.position.set(x + l * 0.12, cime + 0.4, z); parent.add(a) }
      for (let y = cime - 0.45; y > -1.5; y -= 0.46) for (let u = -l / 2 + 0.24; u < l / 2 - 0.12; u += 0.3) {
        if (r() < 0.55 || (y > etages[0][1] - 0.9 && Math.abs(u) > l * 0.24)) continue
        const n = P.length / 3, a = x + u, zz = z + 0.33; P.push(a, y, zz, a + 0.13, y, zz, a + 0.13, y + 0.2, zz, a, y + 0.2, zz); I.push(n, n + 1, n + 2, n, n + 2, n + 3)
      }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I)
    const f = new T.Mesh(g, new T.MeshBasicMaterial({ color: couleur('#ffd694'), transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); parent.add(f)
    return f.material
  }

  /** Une lisière sur les collines du fond : la même silhouette que la colline, en dentelle. */
  function lisiere(parent, matieresLoin, collines) {
    const r = hasard('lisiere')
    for (const [i, x, y, z, rayon, a] of collines) {
      if (i < 1) continue
      for (let u = -0.86; u < 0.86; u += (0.034 + r() * 0.03) * (18 / rayon)) {
        if (Math.sin(u * 7 + x) < -0.25) continue // des trous : ce n'est pas une haie
        const h = (0.75 + r() * 0.8) * (i > 1 ? 1 : 0.85), m = new T.Mesh(garder('loin' + Math.round(h * 5), () => new T.ConeGeometry(0.3, 1, 6)), matieresLoin[i])
        m.scale.set(h * 0.95, h, h * 0.95); m.position.set(x + u * rayon * 1.25, y + rayon * a * Math.sqrt(1 - u * u) + h * 0.42, z); parent.add(m)
      }
    }
  }

  window.Foret = { solY, planter, lisiere, ville, souffler: t => { vent.value = t } }
})()
