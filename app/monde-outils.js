// OpenSpace 3 — la boîte à outils du décor : formes rondes, matières douces,
// murs dessinés. Tout est calculé : aucune image à télécharger.
;(function () {
  'use strict'
  const T = window.THREE
  const couleur = hex => new T.Color(hex).convertSRGBToLinear()

  // ---- une lampe par pièce, au prix d'une seule ----
  // Chaque point du décor n'est éclairé que par la lampe de SA zone : la carte
  // graphique calcule une lampe, que l'open space ait deux zones ou douze. Et la
  // lumière ne traverse pas les planchers. (La lampe est la première PointLight.)
  const pieces = { value: [new T.Vector4(), new T.Vector4()] } // étages par colonne, de -3 à 4
  const calage = { value: new T.Vector4(5.56, 3.28, 0.34, 2.25) } // pas x, pas y, hauteur du sol, bord devant
  const place = { value: new T.Vector3(0, 2.2, 1.75) }
  function eclairer(m) {
    m.onBeforeCompile = s => {
      s.uniforms.uEtages = pieces; s.uniforms.uCalage = calage; s.uniforms.uPlace = place
      s.fragmentShader = 'uniform vec4 uEtages[2]; uniform vec4 uCalage; uniform vec3 uPlace;\n' + s.fragmentShader.replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('pointLight = pointLights[ i ];', `pointLight = pointLights[ i ];
        #if UNROLLED_LOOP_INDEX == 0
          mat3 versVue = mat3( viewMatrix );
          vec3 ici = ( - vViewPosition - viewMatrix[ 3 ].xyz ) * versVue;
          float colonne = floor( ici.x / uCalage.x + 0.5 );
          float etage = max( 0.0, floor( ( ici.y - uCalage.z + 0.1 ) / uCalage.y ) );
          float k = colonne + 3.0; vec4 e = k < 3.5 ? uEtages[ 0 ] : uEtages[ 1 ]; k = k < 3.5 ? k : k - 4.0;
          float haut = k < -0.5 ? 0.0 : k < 0.5 ? e.x : k < 1.5 ? e.y : k < 2.5 ? e.z : k < 3.5 ? e.w : 0.0;
          pointLight.color *= step( etage + 0.5, haut ) * step( ici.z, uCalage.w ) * step( uCalage.z - 0.3, ici.y );
          pointLight.position = ( viewMatrix * vec4( colonne * uCalage.x + uPlace.x, uCalage.z + etage * uCalage.y + uPlace.y, uPlace.z, 1.0 ) ).xyz;
        #endif`))
    }
    return m
  }
  /** etages : { colonne: nombre d'étages } */
  function allumerPieces(etages) { for (let c = -3; c <= 4; c++) pieces.value[c < 1 ? 0 : 1].setComponent((c + 3) % 4, etages[c] || 0) }

  // ---- matières : mates, comme de la pâte à modeler ----
  const matieres = new Map()
  function matiere(hex, { lueur = 0, rugueux = 0.92, opacite = 1, double = false } = {}) {
    const cle = [hex, lueur, rugueux, opacite, double].join()
    if (!matieres.has(cle)) {
      const m = eclairer(new T.MeshStandardMaterial({ color: couleur(hex), roughness: rugueux, metalness: 0 }))
      if (lueur) { m.emissive = couleur(hex); m.emissiveIntensity = lueur }
      if (opacite < 1) { m.transparent = true; m.opacity = opacite; m.depthWrite = false }
      if (double) m.side = T.DoubleSide
      m.userData.partage = true
      matieres.set(cle, m)
    }
    return matieres.get(cle)
  }

  // ---- formes ----
  const formes = new Map()
  const garder = (cle, faire) => {
    if (!formes.has(cle)) { const g = faire(); g.userData = { partage: true }; formes.set(cle, g) }
    return formes.get(cle)
  }

  /** Une boîte aux arêtes arrondies (rayon r). */
  function geoBoite(l, h, p, r = 0.06) {
    r = Math.min(r, l / 2, h / 2, p / 2)
    return garder(['b', l, h, p, r].map(x => typeof x === 'number' ? x.toFixed(3) : x).join(), () => {
      const seg = 5
      const g = new T.BoxGeometry(1, 1, 1, seg, seg, seg).toNonIndexed()
      const P = g.attributes.position, N = g.attributes.normal
      const demi = 0.5 / seg, coin = new T.Vector3(l / 2 - r, h / 2 - r, p / 2 - r)
      const v = new T.Vector3(), n = new T.Vector3()
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i); n.copy(v)
        n.x -= Math.sign(n.x) * demi; n.y -= Math.sign(n.y) * demi; n.z -= Math.sign(n.z) * demi
        n.normalize()
        P.setXYZ(i, coin.x * Math.sign(v.x) + n.x * r, coin.y * Math.sign(v.y) + n.y * r, coin.z * Math.sign(v.z) + n.z * r)
        N.setXYZ(i, n.x, n.y, n.z)
      }
      return g
    })
  }
  /** Une forme tournée, à partir de quelques points [rayon, hauteur]. */
  function geoTour(points, lisse = 24, pans = 28) {
    return garder('t' + JSON.stringify(points) + lisse + pans, () => {
      const c = new T.SplineCurve(points.map(([x, y]) => new T.Vector2(x, y)))
      const pts = c.getPoints(lisse).map(p => new T.Vector2(Math.max(0, p.x), p.y))
      return new T.LatheGeometry(pts, pans)
    })
  }
  const geoBoule = (r = 1, n = 24) => garder('s' + r + n, () => new T.SphereGeometry(r, n, Math.round(n * 0.7)))
  const geoCyl = (a, b, h, n = 24) => garder('c' + [a, b, h, n], () => new T.CylinderGeometry(a, b, h, n))
  const geoTore = (r, t, arc = Math.PI * 2) => garder('o' + [r, t, arc], () => new T.TorusGeometry(r, t, 12, 36, arc))

  function maille(geo, mat, x = 0, y = 0, z = 0, parent = null, ombre = true) {
    const m = new T.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = ombre; m.receiveShadow = true
    if (parent) parent.add(m)
    return m
  }
  // y = le BAS de l'objet : plus simple pour poser des choses par terre
  const boite = (l, h, p, hex, x, y, z, parent, r = 0.06, o) => maille(geoBoite(l, h, p, r), typeof hex === 'string' ? matiere(hex, o) : hex, x, y + h / 2, z, parent)
  const cyl = (a, b, h, hex, x, y, z, parent, o) => maille(geoCyl(a, b, h), matiere(hex, o), x, y + h / 2, z, parent)
  const boule = (r, hex, x, y, z, parent, o) => maille(geoBoule(r), matiere(hex, o), x, y, z, parent)
  const groupe = (x = 0, y = 0, z = 0, parent = null) => { const g = new T.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g }

  // ---- dessins sur toile ----
  function toile(l, h, dessiner) {
    const c = document.createElement('canvas'); c.width = l; c.height = h
    dessiner(c.getContext('2d'), l, h)
    const t = new T.CanvasTexture(c)
    t.encoding = T.sRGBEncoding; t.anisotropy = 4
    return t
  }
  const textures = new Map()
  const garderTexture = (cle, faire) => { if (!textures.has(cle)) textures.set(cle, faire()); return textures.get(cle) }

  /** Un halo doux (lumière ou ombre de contact). */
  const halo = () => garderTexture('halo', () => toile(128, 128, (x, l) => {
    const g = x.createRadialGradient(l / 2, l / 2, 0, l / 2, l / 2, l / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)')
    g.addColorStop(0.6, 'rgba(255,255,255,.13)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g; x.fillRect(0, 0, l, l)
  }))
  function lueur(hex, taille, opacite, parent, x = 0, y = 0, z = 0) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: halo(), color: couleur(hex), transparent: true, opacity: opacite, blending: T.AdditiveBlending, depthWrite: false }))
    s.scale.set(taille, taille, 1); s.position.set(x, y, z)
    if (parent) parent.add(s)
    return s
  }
  /** L'ombre au pied d'un objet : c'est elle qui « pose » les choses. */
  function ombrePied(l, p, x, z, parent, opacite = 0.3, y = 0.012) {
    const m = new T.Mesh(garder('plan1', () => new T.PlaneGeometry(1, 1)),
      new T.MeshBasicMaterial({ map: halo(), color: 0x1a1020, transparent: true, opacity: opacite, depthWrite: false }))
    m.rotation.x = -Math.PI / 2; m.scale.set(l, p, 1); m.position.set(x, y, z); m.renderOrder = 1
    if (parent) parent.add(m)
    return m
  }

  /** Le mur du fond d'une zone : une peinture unie, et une finition discrète. */
  const mural = (a, l, h) => garderTexture('mur' + a.mur + a.dessin + l, () => toile(Math.round(l * 170), Math.round(h * 170), (x, L, H) => {
    x.fillStyle = a.mur; x.fillRect(0, 0, L, H)
    x.fillStyle = x.strokeStyle = a.motif
    if (a.dessin === 'bicolore') { x.fillRect(0, H * 0.66, L, H * 0.34); x.fillStyle = 'rgba(255,248,232,.5)'; x.fillRect(0, H * 0.66 - 3, L, 5) }
    else if (a.dessin === 'tasseaux') for (let i = 0; i < L; i += 26) { x.fillRect(i, 0, 9, H); x.fillStyle = 'rgba(20,16,40,.16)'; x.fillRect(i + 9, 0, 3, H); x.fillStyle = a.motif }
    else if (a.dessin === 'panneaux') { x.lineWidth = 3; const n = 6; for (let i = 0; i <= n; i++) { x.globalAlpha = 0.75; x.beginPath(); x.moveTo(i * L / n, 0); x.lineTo(i * L / n, H); x.stroke() } x.beginPath(); x.moveTo(0, H * 0.5); x.lineTo(L, H * 0.5); x.stroke(); x.globalAlpha = 1 }
    else if (a.dessin === 'briques') { x.lineWidth = 3; const p = 27; for (let j = 0, r = 0; j < H; j += p, r++) { x.beginPath(); x.moveTo(0, j); x.lineTo(L, j); x.stroke(); for (let i = (r % 2) * 34; i < L; i += 68) { x.beginPath(); x.moveTo(i, j); x.lineTo(i, j + p); x.stroke() } } }
    const g = x.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, 'rgba(50,30,45,.2)'); g.addColorStop(0.3, 'rgba(50,30,45,0)'); g.addColorStop(1, 'rgba(50,30,45,.1)')
    x.fillStyle = g; x.fillRect(0, 0, L, H)
  }))
  const parquet = hex => garderTexture('sol' + hex, () => toile(512, 384, (x, L, H) => {
    x.fillStyle = hex; x.fillRect(0, 0, L, H)
    const n = 7
    for (let j = 0; j < n; j++) {
      x.fillStyle = `rgba(${j % 2 ? '255,225,190' : '50,20,20'},${j % 3 ? 0.05 : 0.09})`; x.fillRect(0, j * H / n, L, H / n)
      x.fillStyle = 'rgba(50,20,20,.22)'; x.fillRect(0, j * H / n, L, 2)
      for (let k = 0; k < 3; k++) x.fillRect(((k * 190 + j * 77) % L), j * H / n, 2, H / n)
    }
  }))

  /** Libère ce qui n'est pas partagé entre plusieurs objets. */
  function jeter(objet) {
    objet.traverse(o => {
      if (o.geometry && !(o.geometry.userData && o.geometry.userData.partage)) o.geometry.dispose()
      if (o.material && !o.material.userData.partage) o.material.dispose()
    })
    if (objet.parent) objet.parent.remove(objet)
  }

  /** Un hasard qui donne toujours la même chose : la maison ne change pas à chaque ouverture. */
  function hasard(graine) {
    let s = 0
    for (const c of String(graine)) s = (s * 31 + c.charCodeAt(0)) >>> 0
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  }
  const melange = (a, b, k) => a + (b - a) * k
  const douceur = k => k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k)
  const rebond = k => k <= 0 ? 0 : k >= 1 ? 1 : 1 + Math.pow(2, -9 * k) * Math.sin((k * 8 - 0.75) * 2.0944)

  /**
   * Soude les meubles immobiles d'un groupe : tout ce qui a la même matière ne
   * fait plus qu'une forme, donc un seul ordre à la carte graphique. Ce qui bouge
   * (userData.balance ou userData.vivant), brille ou se touche reste à part.
   */
  function souder(racine) {
    racine.updateMatrixWorld(true)
    const versLocal = new T.Matrix4().copy(racine.matrixWorld).invert(), lots = new Map()
    const trier = x => {
      if (x !== racine && (x.userData.balance || x.userData.vivant)) return
      if (x.isMesh && !x.children.length && x.material.visible && !x.material.transparent && x.geometry.index !== undefined) {
        const cle = [x.material.uuid, x.castShadow, x.receiveShadow].join()
        if (!lots.has(cle)) lots.set(cle, []); lots.get(cle).push(x)
      }
      x.children.forEach(trier)
    }
    trier(racine)
    for (const l of lots.values()) {
      if (l.length < 2) continue
      let n = 0, ni = 0
      for (const x of l) { const c = x.geometry.attributes.position.count; n += c; ni += x.geometry.index ? x.geometry.index.count : c }
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint32Array(ni)
      const C = l[0].material.vertexColors ? new Float32Array(n * 3).fill(1) : null // ce qui est colorié le reste
      const m = new T.Matrix4(), mn = new T.Matrix3(), v = new T.Vector3()
      let k = 0, j = 0
      for (const x of l) {
        const g = x.geometry, a = g.attributes, c = a.position.count
        m.multiplyMatrices(versLocal, x.matrixWorld); mn.getNormalMatrix(m)
        for (let i = 0; i < c; i++) {
          v.fromBufferAttribute(a.position, i).applyMatrix4(m).toArray(P, (k + i) * 3)
          v.fromBufferAttribute(a.normal, i).applyMatrix3(mn).normalize().toArray(N, (k + i) * 3)
          if (a.uv) { U[(k + i) * 2] = a.uv.getX(i); U[(k + i) * 2 + 1] = a.uv.getY(i) }
          if (C && a.color) { C[(k + i) * 3] = a.color.getX(i); C[(k + i) * 3 + 1] = a.color.getY(i); C[(k + i) * 3 + 2] = a.color.getZ(i) }
        }
        if (g.index) for (let i = 0; i < g.index.count; i++) I[j++] = g.index.getX(i) + k
        else for (let i = 0; i < c; i++) I[j++] = i + k
        k += c; x.parent.remove(x)
        if (!(g.userData && g.userData.partage)) g.dispose()
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); if (C) g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setIndex(new T.BufferAttribute(I, 1))
      const s = new T.Mesh(g, l[0].material); s.castShadow = l[0].castShadow; s.receiveShadow = l[0].receiveShadow
      racine.add(s)
    }
  }

  window.Outils = { souder, eclairer, allumerPieces, couleur, matiere, garder, geoBoite, geoTour, geoBoule, geoCyl, geoTore, maille, boite, cyl, boule, groupe, toile, garderTexture, halo, lueur, ombrePied, mural, parquet, jeter, hasard, melange, douceur, rebond }
})()
