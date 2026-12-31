// OpenSpace — « l'image qui enseigne ». L'open space n'est pas une
// décoration, c'est un diagnostic : Clawd repère ce qui cloche dans
// l'équipe et le montre du doigt. Sans IA (0 token), à partir du disque
// (zones, fiches) et du carnet des tâches. Processus principal.
'use strict'

const JOUR = 24 * 60 * 60 * 1000
const SOMMEIL_JOURS = 14
const MAX_PAR_BUREAU = 5 // les postes de la scène

// Les mots qui ne disent rien d'une mission
const VIDES = new Set(('les des une pour avec dans sur par aux mes tes ses son sa ton ta mon ma qui que quoi ' +
  'est sont tout tous toute toutes plus moins faire fait bien tres chaque quand comme cette ces cela ' +
  'aider aide').split(' '))

const motsDe = texte => new Set(String(texte || '').toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .split(/[^a-z0-9]+/)
  .filter(m => m.length >= 4 && !VIDES.has(m))
  .map(m => m.replace(/(s|x)$/, ''))) // « textes » = « texte »

/** Deux missions se ressemblent-elles ? (mots en commun / mots en tout) */
function ressemblance(a, b) {
  const A = motsDe(a), B = motsDe(b)
  const communs = [...A].filter(m => B.has(m)).length
  const total = new Set([...A, ...B]).size
  return { communs, indice: total ? communs / total : 0 }
}

const RELIT = /reli|relecture|verif|vérif|corrig|contr[oô]l|critiqu|teste|test |review/i

const ref = c => ({ zone: c.zone, fichier: c.fichier, nom: c.nom })
const jours = ms => Math.floor(ms / JOUR)

/**
 * Les observations, de la plus urgente à la moins urgente.
 * pieces = etat.pieces ; equipe = agents.lireEquipe ; carnet = taches.lireCarnet ;
 * embauches = { 'zone|fichier': date de la fiche (ms) }.
 */
function observer({ pieces = [], equipe = [], carnet = { taches: [] }, embauches = {}, maintenant = Date.now() } = {}) {
  const obs = []
  const taches = (carnet.taches || []).filter(t => !t.labo)
  const sesTaches = c => taches.filter(t => t.zone === c.zone && t.fichier === c.fichier)

  // 1. en difficulté : 2 👎 sur ses 3 dernières tâches
  for (const c of equipe) {
    const d = sesTaches(c).slice(-3)
    if (d.filter(t => t.avis === 'pasbien').length >= 2) {
      obs.push({ cle: 'difficulte', zone: c.zone, collegues: [ref(c)], signe: 'nuage',
        texte: `${c.nom} a du mal en ce moment : ${d.filter(t => t.avis === 'pasbien').length} réponses à revoir sur ${d.length}. Ce n'est pas sa faute, c'est sa fiche.` })
    }
  }

  // 2. il dort : rien depuis 14 jours (depuis son embauche, ou sa dernière tâche)
  for (const c of equipe) {
    const derniere = Math.max(embauches[c.zone + '|' + c.fichier] || 0, ...sesTaches(c).map(t => new Date(t.date).getTime() || 0))
    if (derniere && maintenant - derniere > SOMMEIL_JOURS * JOUR) {
      const j = jours(maintenant - derniere)
      const quand = j >= 21 ? `${Math.floor(j / 7)} semaines` : `${j} jours`
      obs.push({ cle: 'dort', zone: c.zone, collegues: [ref(c)], signe: 'dort',
        texte: sesTaches(c).length
          ? `${c.nom} n'a rien fait depuis ${quand}. Tu le gardes ?`
          : `${c.nom} est là depuis ${quand} et n'a jamais travaillé. Tu le gardes ?` })
    }
  }

  // 3. deux collègues qui font presque le même travail
  for (let i = 0; i < equipe.length; i++) {
    for (let j = i + 1; j < equipe.length; j++) {
      const a = equipe[i], b = equipe[j]
      const r = ressemblance(a.mission, b.mission)
      if (r.communs >= 2 && r.indice >= 0.5) {
        obs.push({ cle: 'doublon', zone: a.zone, collegues: [ref(a), ref(b)],
          texte: `${a.nom} et ${b.nom} font presque le même travail : tu entretiens deux fiches pour un seul rôle. Garde le meilleur, ou donne-leur des missions différentes.` })
      }
    }
  }

  // 4. personne ne vérifie le travail des autres (à partir de 3 collègues)
  if (equipe.length >= 3 && !equipe.some(c => RELIT.test(c.mission + ' ' + c.nom))) {
    obs.push({ cle: 'relecteur', zone: equipe[0].zone, collegues: [],
      texte: `Tes ${equipe.length} collègues écrivent, mais personne ne relit. Une IA se trompe parfois avec aplomb : un relecteur attrape ces erreurs.` })
  }

  // 5. un bureau qui déborde pendant que d'autres sont vides
  const parZone = cle => equipe.filter(c => c.zone === cle).length
  const vides = pieces.filter(p => parZone(p.cle) === 0)
  if (vides.length) {
    for (const p of pieces) {
      const n = parZone(p.cle)
      if (n >= 4) {
        obs.push({ cle: 'deborde', zone: p.cle, collegues: [],
          texte: `${n} collègues au bureau « ${p.nom} »${n >= MAX_PAR_BUREAU ? ' (il est plein)' : ''}, et personne au bureau ${vides.map(v => `« ${v.nom} »`).join(', ni ')}. Tout le travail se fait d'un seul côté.` })
      }
    }
  }

  // 6. un bureau vide (seulement quand l'équipe a commencé : sinon, c'est l'accueil qui guide)
  if (equipe.length) {
    for (const p of vides) {
      obs.push({ cle: 'vide', zone: p.cle, collegues: [], signe: 'pourvoir',
        texte: `Personne ne t'aide pour ${p.nom}. C'est voulu ?` })
    }
  }
  return obs
}

module.exports = { observer, ressemblance, SOMMEIL_JOURS }
