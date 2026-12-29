// OpenSpace 3 — les sons. Tous fabriqués ici, à la volée : aucun fichier audio.
// L'air du bureau, un clavier au loin, le papier, et une musique très lente qui ne se répète jamais.
;(function () {
  'use strict'
  let ctx = null, sortie, busSons, busMusique, busFond, bruit, minuterie = null, prochain = 0
  const reglages = { sons: 0.7, musique: 0.4 }

  function reveiller() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true }
    try { ctx = new AudioContext() } catch { return false }
    sortie = ctx.createDynamicsCompressor(); sortie.connect(ctx.destination)
    const bus = v => { const g = ctx.createGain(); g.gain.value = v; g.connect(sortie); return g }
    busSons = bus(reglages.sons); busFond = bus(0); busMusique = bus(0)
    bruit = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const d = bruit.getChannelData(0); let b = 0
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = b * 2.6 + w * 0.06 }
    fond(); appliquer(2.5)
    return true
  }
  function appliquer(duree = 0.4) {
    if (!ctx) return
    const vers = (g, v) => { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(v, ctx.currentTime, duree / 3) }
    vers(busSons, reglages.sons); vers(busFond, reglages.sons * 0.38); vers(busMusique, reglages.musique * 0.55)
    if (reglages.musique > 0 && !minuterie) { prochain = ctx.currentTime + 1; minuterie = setInterval(jouerMusique, 400) }
    if (reglages.musique === 0 && minuterie) { clearInterval(minuterie); minuterie = null }
  }
  function regler(r) { Object.assign(reglages, r); appliquer() }

  function souffle({ type = 'bandpass', f = 1000, q = 1, v = 0.3, attaque = 0.005, chute = 0.2, quand = 0, vers = null, bus = busSons }) {
    const t = ctx.currentTime + quand, s = ctx.createBufferSource(), fi = ctx.createBiquadFilter(), g = ctx.createGain()
    s.buffer = bruit; fi.type = type; fi.frequency.setValueAtTime(f, t); fi.Q.value = q
    if (vers) fi.frequency.exponentialRampToValueAtTime(vers, t + attaque + chute)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + attaque); g.gain.exponentialRampToValueAtTime(0.0001, t + attaque + chute)
    s.connect(fi); fi.connect(g); g.connect(bus); s.start(t, Math.random() * 3); s.stop(t + attaque + chute + 0.05)
  }
  function note({ f, v = 0.15, attaque = 0.005, chute = 0.8, quand = 0, forme = 'sine', bus = busSons, vers = null }) {
    const t = ctx.currentTime + quand, o = ctx.createOscillator(), g = ctx.createGain()
    o.type = forme; o.frequency.setValueAtTime(f, t); if (vers) o.frequency.exponentialRampToValueAtTime(vers, t + chute)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + attaque); g.gain.exponentialRampToValueAtTime(0.0001, t + attaque + chute)
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + attaque + chute + 0.05)
  }

  /** Le bruit de fond d'un bureau calme : l'air qui circule, et quelqu'un qui tape au loin. */
  function fond() {
    const air = ctx.createBufferSource(), f1 = ctx.createBiquadFilter(), g1 = ctx.createGain()
    air.buffer = bruit; air.loop = true; f1.type = 'lowpass'; f1.frequency.value = 210; g1.gain.value = 0.36
    air.connect(f1); f1.connect(g1); g1.connect(busFond); air.start()
    const vent = ctx.createBufferSource(), f2 = ctx.createBiquadFilter(), g2 = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain()
    vent.buffer = bruit; vent.loop = true; vent.playbackRate.value = 0.7; f2.type = 'bandpass'; f2.frequency.value = 520; f2.Q.value = 1.1; g2.gain.value = 0.07
    l.frequency.value = 0.05; lg.gain.value = 120; l.connect(lg); lg.connect(f2.frequency); l.start()
    vent.connect(f2); f2.connect(g2); g2.connect(busFond); vent.start(0, 1)
    // un mot tapé au clavier, puis un silence : jamais un rythme régulier
    const taper = () => {
      if (ctx.state === 'running' && !document.hidden && reglages.sons > 0) {
        const n = 3 + Math.floor(Math.random() * 7), v = 0.05 + Math.random() * 0.07
        for (let i = 0, t = 0; i < n; i++, t += 0.09 + Math.random() * 0.13) souffle({ f: 1700 + Math.random() * 900, q: 1.8, v: v * (0.7 + Math.random() * 0.6), attaque: 0.002, chute: 0.022, quand: t, bus: busFond })
      }
      setTimeout(taper, 2600 + Math.random() * 6500)
    }
    taper()
  }

  // la musique : quatre accords doux, quelques notes de boîte à musique
  const ACCORDS = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 440]]
  const GAMME = [523.3, 587.3, 659.3, 784, 880, 1046.5]
  let mesure = 0, precedente = 2
  function jouerMusique() {
    if (!ctx || document.hidden) { if (ctx) prochain = Math.max(prochain, ctx.currentTime + 0.5); return }
    while (prochain < ctx.currentTime + 1) {
      const q = Math.max(0, prochain - ctx.currentTime), a = ACCORDS[Math.floor(mesure / 2) % 4]
      if (mesure % 2 === 0) a.forEach((f, i) => note({ f: f / 2, v: 0.055, attaque: 1.6, chute: 5.2, quand: q + i * 0.09, forme: 'triangle', bus: busMusique }))
      for (let i = 0; i < 4; i++) {
        if (Math.random() < 0.46) {
          precedente = Math.max(0, Math.min(GAMME.length - 1, precedente + Math.floor(Math.random() * 5) - 2))
          const f = GAMME[precedente], quand = q + i * 0.72 + Math.random() * 0.03
          note({ f, v: 0.085, attaque: 0.006, chute: 2.2, quand, bus: busMusique }); note({ f: f * 3, v: 0.012, attaque: 0.003, chute: 0.6, quand, bus: busMusique })
        }
      }
      prochain += 2.88; mesure++
    }
  }

  const SONS = {
    papier() { souffle({ f: 2600, q: 0.7, v: 0.26, attaque: 0.03, chute: 0.16, vers: 1500 }); souffle({ f: 3800, q: 0.9, v: 0.15, attaque: 0.02, chute: 0.1, quand: 0.09 }) },
    clic() { note({ f: 620, vers: 420, v: 0.13, chute: 0.06 }) },
    tampon() { note({ f: 170, vers: 70, v: 0.32, chute: 0.13 }); souffle({ f: 700, v: 0.14, chute: 0.05 }) },
    poste() { souffle({ f: 700, q: 1.2, v: 0.22, attaque: 0.16, chute: 0.34, vers: 3200 }); [523.3, 784].forEach((f, i) => note({ f, v: 0.06, chute: 0.7, quand: 0.34 + i * 0.1 })) },
    // le clac, les néons qui prennent, puis la machine à café qui démarre
    interrupteur() { note({ f: 1500, vers: 500, v: 0.16, attaque: 0.001, chute: 0.03 }); souffle({ f: 2600, q: 1.4, v: 0.3, attaque: 0.001, chute: 0.035 }); note({ f: 100, v: 0.1, attaque: 0.12, chute: 0.7, quand: 0.08, forme: 'triangle' }); souffle({ f: 900, q: 0.8, v: 0.2, attaque: 0.3, chute: 1.1, quand: 0.35, vers: 2400 }) },
    tasse() { note({ f: 2100, v: 0.07, attaque: 0.001, chute: 0.22 }); note({ f: 3350, v: 0.03, attaque: 0.001, chute: 0.14 }); souffle({ f: 1100, q: 0.9, v: 0.14, attaque: 0.1, chute: 0.4, quand: 0.08, vers: 2200 }) },
    carillon() { [659.3, 784, 1046.5].forEach((f, i) => { note({ f, v: 0.11, chute: 1.5, quand: i * 0.13 }); note({ f: f * 2.76, v: 0.018, chute: 0.5, quand: i * 0.13 }) }) },
    pousse() { note({ f: 150, vers: 420, v: 0.16, attaque: 0.02, chute: 0.3 }); [392, 523.3, 659.3].forEach((f, i) => note({ f, v: 0.07, chute: 0.8, quand: 0.22 + i * 0.08 })) },
    souvenir() { [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => note({ f, v: 0.085, chute: 1.9, quand: i * 0.11 })) },
    eteindre() { souffle({ type: 'lowpass', f: 1500, v: 0.4, attaque: 0.03, chute: 0.4, vers: 200 }) },
    triste() { note({ f: 392, v: 0.09, chute: 0.6 }); note({ f: 329.6, v: 0.09, chute: 0.9, quand: 0.2 }) },
  }
  function jouer(nom) { if (ctx && ctx.state === 'running' && reglages.sons > 0 && SONS[nom]) try { SONS[nom]() } catch { /* le son n'est jamais indispensable */ } }
  window.Sons = { reveiller, regler, jouer }
})()
