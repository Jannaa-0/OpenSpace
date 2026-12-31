// OpenSpace 3 — le papier : les briques communes de l'interface.
// Aucun innerHTML : tout texte (y compris celui d'une IA) passe par textContent.
;(function () {
  'use strict'
  const $ = id => document.getElementById(id)

  /** La typographie française : jamais un « ? » ou un « : » tout seul en début de ligne. */
  const typo = t => t.replace(/ (?=[?!:;»])/g, '\u00a0').replace(/« /g, '«\u00a0')

  /** el('p.classe', { onclick, … }, enfants…) */
  function el(quoi, attributs, ...enfants) {
    const [balise, ...classes] = quoi.split('.')
    const e = document.createElement(balise || 'div')
    if (classes.length) e.className = classes.join(' ')
    if (attributs && (typeof attributs !== 'object' || attributs.nodeType || Array.isArray(attributs))) { enfants.unshift(attributs); attributs = null }
    for (const [k, v] of Object.entries(attributs || {})) {
      if (v === undefined || v === null || v === false) continue
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
      else if (k === 'style') Object.entries(v).forEach(([a, b]) => e.style.setProperty(a, b))
      else if (k in e && !['list', 'type', 'role', 'for'].includes(k)) e[k] = v
      else e.setAttribute(k, v === true ? '' : v)
    }
    for (const x of enfants.flat(9)) if (x !== null && x !== undefined && x !== false) e.append(typeof x === 'string' && balise !== 'pre' && balise !== 'code' ? typo(x) : x)
    return e
  }

  // Les icônes : un trait rond, toujours le même. (chemins SVG, 24 × 24)
  const ICONES = {
    bureau: 'M4 20V6.5h9V20M13 10.5h7V20M3 20h18M7 10h3M7 13.5h3M7 17h3M16 14h1.5M16 17h1.5', embaucher: 'M6 8.500h8.500v6.500H6zM8 15v3M12.500 15v3M8.800 11v1M11.800 11v1M18 6.500v5M15.500 9h5', plume: 'M5 19c1-7 5-12.500 14-14-1 7-4.500 11.500-11 12M5 19l6.500-7.500',
    lettre: 'M4.500 7h15v10.500h-15zM5 7.500l7 5.500 7-5.500', etagere: 'M4 10h16M4 19h16M6.500 10V5h3v5M12.500 10V6.500h2.500V10M9 19v-5h2.500v5M15.500 19a2 2 0 1 1 .01 0',
    clawd: 'M5.5 7.5h13v8h-13zM3.5 10.5h2M18.5 10.5h2M7.5 15.5v3M10.5 15.5v3M13.5 15.5v3M16.5 15.5v3M9.3 10.3v1.8M14.7 10.3v1.8',
    idee: 'M9 16.500c0-2-2.800-3.200-2.800-6.700a5.800 5.800 0 0 1 11.600 0c0 3.500-2.800 4.700-2.800 6.700zM9.700 19.500h4.600M12 16v-4M10.300 10.500l1.700 1.500 1.700-1.500',
    monter: 'M6 14.500 12 8.500l6 6', descendre: 'M6 9.500l6 6 6-6',
    allumer: 'M12 4v7.5M7.6 7a7 7 0 1 0 8.8 0', plus: 'M12 5.500v13M5.500 12h13',
    fermer: 'M6.500 6.500l11 11M17.500 6.500l-11 11', retour: 'M14.500 5.500 8 12l6.500 6.500', son: 'M5 10v4h3l4 3.500v-11L8 10zM15 9.500a3.500 3.500 0 0 1 0 5M17.500 7a7 7 0 0 1 0 10', muet: 'M5 10v4h3l4 3.500v-11L8 10zM15.500 10l4 4M19.500 10l-4 4',
    reglages: 'M5 8h8M17 8h2M5 16h2M11 16h8M15 5.800v4.400M9 13.800v4.400', tasse: 'M5 9h11v5.500a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.500h1.500a2.200 2.200 0 0 1 0 4.500H16M8.500 3.800v2M12.500 3.800v2',
    trombone: 'M17.500 11 11 17.500a3.500 3.500 0 0 1-5-5l7-7a2.400 2.400 0 0 1 3.500 3.500l-6.700 6.700a1.200 1.200 0 0 1-1.700-1.700L14 8', dossier: 'M4 7.500h5.500l2 2H20v8.500H4z', fichier: 'M7 4.500h7l3.500 3.500v11.500H7zM14 4.500V8h3.500',
    fiche: 'M5.500 5h13v14h-13zM8.500 9h7M8.500 12h7M8.500 15h4', arret: 'M7.500 7.500h9v9h-9z', copier: 'M9 9h9.500v10H9zM6 15V5h9', bien: 'M5.500 12.500 10 17l8.500-9.500', revoir: 'M5 12a7 7 0 1 0 2.300-5.200M5 5v3.500h3.500',
    repondre: 'M10 7 5 12l5 5M5.500 12H15a4 4 0 0 1 4 4v1.500', balance: 'M12 5v14M8 19h8M5 8l14-1M5 8l-2 5h4zM19 7l-2 5h4z', cherche: 'M10.500 16a5.500 5.500 0 1 0 0-11 5.500 5.500 0 0 0 0 11zM14.800 14.800 19 19', suite: 'M9.500 5.500 16 12l-6.500 6.500', cadenas: 'M6.500 11h11v8h-11zM9 11V8.500a3 3 0 0 1 6 0V11',
  }
  function icone(nom, taille = 22) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path')
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', taille); s.setAttribute('height', taille); s.setAttribute('aria-hidden', 'true'); s.classList.add('icone')
    p.setAttribute('d', ICONES[nom] || ''); s.append(p)
    return s
  }

  const bouton = (texte, action, { sorte = '', ic = '', ...a } = {}) => el('button.bouton' + (sorte ? '.' + sorte : ''), { type: 'button', onclick: action, ...a }, ic && icone(ic, 19), el('span', texte))
  const rond = (ic, titre, action, a = {}) => el('button.rond', { type: 'button', title: titre, 'aria-label': titre, onclick: action, ...a }, icone(ic))

  /** Un choix parmi plusieurs (ou plusieurs, avec `multiple`). */
  function choix(options, valeur, change, { multiple = false, sorte = '', nom = 'Choix' } = {}) {
    const g = el('div.choix' + (sorte ? '.' + sorte : ''), { role: multiple ? 'group' : 'radiogroup', 'aria-label': nom })
    let v = multiple ? [...(valeur || [])] : valeur
    const pris = c => multiple ? v.includes(c) : v === c
    const peindre = () => [...g.children].forEach(b => { b.setAttribute('aria-checked', String(pris(b.cle))); b.classList.toggle('pris', pris(b.cle)) })
    for (const [c, contenu, detail] of options) {
      const b = el('button', { type: 'button', role: multiple ? 'checkbox' : 'radio', onclick() {
        if (multiple) v = v.includes(c) ? v.filter(x => x !== c) : [...v, c]; else v = c
        peindre(); window.Sons.jouer('clic'); change(v)
      } }, typeof contenu === 'string' ? el('b', contenu) : contenu, detail && el('small', detail))
      b.cle = c; g.append(b)
    }
    peindre()
    return g
  }
  const champ = (titre, controle, aide) => { const c = el('label.champ', el('span.champ-titre', titre), controle, aide && el('small.aide', aide)); return c }
  function texte(valeur, change, { lignes = 0, max = 160, exemple = '', haut = 320, ...a } = {}) {
    const t = el(lignes ? 'textarea.texte' : 'input.texte', { value: valeur || '', placeholder: exemple, maxLength: max, spellcheck: true, ...a })
    if (lignes) t.rows = lignes; else t.type = 'text'
    const grandir = () => { if (lignes) { t.style.height = 'auto'; const h = t.scrollHeight + 4; t.style.height = Math.min(haut, h) + 'px'; t.style.overflowY = h > haut ? 'auto' : 'hidden' } }
    t.addEventListener('input', () => { grandir(); change(t.value) }); requestAnimationFrame(grandir)
    return t
  }

  // ---- Le texte d'un collègue : un petit markdown, sans jamais créer de HTML ----
  function enLigne(cible, t, surLien) {
    const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*)|\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>)\]]+)/g
    let i = 0, m
    while ((m = re.exec(t))) {
      if (m.index > i) cible.append(t.slice(i, m.index))
      if (m[1]) cible.append(el('code', m[1].slice(1, -1)))
      else if (m[2]) { const b = el('strong'); enLigne(b, m[2].slice(2, -2), surLien); cible.append(b) } else if (m[3]) cible.append(el('em', m[3].slice(1, -1)))
      else { const u = (m[5] || m[6]).replace(/[.,;:!?]+$/, ''); cible.append(el('button.lien', { type: 'button', title: u, onclick: () => surLien && surLien(u) }, m[4] || u.replace(/^https:\/\/(www\.)?/, '').slice(0, 60))); if (m[6]) re.lastIndex = m.index + u.length }
      i = re.lastIndex
    }
    if (i < t.length) cible.append(t.slice(i))
    return cible
  }
  function mettreEnPage(source, surLien) {
    const d = el('div.redige'), l = String(source || '').replace(/\r/g, '').split('\n')
    const cellules = s => s.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim())
    for (let i = 0; i < l.length;) {
      const s = l[i]
      if (/^\s*```/.test(s)) { const c = []; i++; while (i < l.length && !/^\s*```/.test(l[i])) c.push(l[i++]); i++; d.append(el('pre', el('code', c.join('\n')))); continue }
      const h = s.match(/^(#{1,6})\s+(.*)$/)
      if (h) { d.append(enLigne(el(h[1].length < 3 ? 'h3' : 'h4'), h[2].replace(/\*\*/g, ''), surLien)); i++; continue }
      if (/^\s*([-*_])\1{2,}\s*$/.test(s)) { d.append(el('hr')); i++; continue }
      if (s.includes('|') && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(l[i + 1] || '') && (l[i + 1] || '').includes('-')) {
        const t = el('table'), r0 = el('tr'); cellules(s).forEach(c => r0.append(enLigne(el('th'), c, surLien))); t.append(r0); i += 2
        while (i < l.length && l[i].includes('|')) { const r = el('tr'); cellules(l[i++]).forEach(c => r.append(enLigne(el('td'), c, surLien))); t.append(r) }
        d.append(el('div.tableau', t)); continue
      }
      const p = s.match(/^(\s*)([-*•]|\d+[.)])\s+(.*)$/)
      if (p) {
        const ordre = /\d/.test(p[2]), u = el(ordre ? 'ol' : 'ul'); if (ordre) u.start = parseInt(p[2], 10)
        while (i < l.length) {
          const q = l[i].match(/^(\s*)([-*•]|\d+[.)])\s+(.*)$/)
          if (q && (q[1].length > 1 || /\d/.test(q[2]) === ordre)) { const li = enLigne(el('li'), q[3].replace(/^\[ \]\s/, '☐ ').replace(/^\[x\]\s/i, '☑ '), surLien); if (q[1].length > 1) li.className = 'dedans'; u.append(li); i++ } else if (l[i].trim() && /^\s{2,}/.test(l[i]) && u.lastChild) { u.lastChild.append(' '); enLigne(u.lastChild, l[i].trim(), surLien); i++ } else break
        }
        d.append(u); continue
      }
      if (/^\s*>/.test(s)) { const c = []; while (i < l.length && /^\s*>/.test(l[i])) c.push(l[i++].replace(/^\s*>\s?/, '')); d.append(enLigne(el('blockquote'), c.join(' '), surLien)); continue }
      if (!s.trim()) { i++; continue }
      const c = [s]; i++
      while (i < l.length && l[i].trim() && !/^\s*(#{1,6}\s|```|>|[-*•]\s|\d+[.)]\s|\|)/.test(l[i])) c.push(l[i++])
      const par = el('p'); c.forEach((x, k) => { if (k) par.append(el('br')); enLigne(par, x, surLien) }); d.append(par)
    }
    return d
  }

  // ---- Les nombres, dits simplement ----
  const nombre = (n, d = 0) => (Number(n) || 0).toLocaleString('fr-FR', { maximumFractionDigits: d })
  const tasses = jetons => { const b = window.Jeu.tasses(jetons); const n = b > 0 && b < 0.1 ? 'moins de 0,1' : nombre(b, b < 10 ? 1 : 0); return `${n} tasse${b >= 2 ? 's' : ''}` }
  const dollars = c => c > 0 && c < 0.01 ? 'moins de 0,01 $' : `${(Number(c) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`
  const duree = ms => { const s = Math.round((ms || 0) / 1000); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}` }
  function quand(iso) {
    const d = new Date(iso), a = new Date(), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    if (d.toDateString() === a.toDateString()) return h
    if (d.toDateString() === new Date(a - 864e5).toDateString()) return 'hier, ' + h
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
  }

  window.Papier = { $, el, icone, bouton, rond, choix, champ, texte, mettreEnPage, nombre, tasses, dollars, duree, quand, typo }
})()
