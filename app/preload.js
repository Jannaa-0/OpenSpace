// Le seul pont entre la page et le système. La page peut DEMANDER, jamais
// choisir un chemin ni lancer une commande : tout est revalidé dans main.js.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('claude', {
  verifier: () => ipcRenderer.invoke('claude:verifier'),
  demander: question => ipcRenderer.invoke('claude:demander', question),
})

contextBridge.exposeInMainWorld('openspace', {
  etat: () => ipcRenderer.invoke('openspace:etat'),
  apercu: reponses => ipcRenderer.invoke('openspace:apercu', reponses),
  creer: reponses => ipcRenderer.invoke('openspace:creer', reponses),
  ouvrirDossier: () => ipcRenderer.invoke('openspace:ouvrirDossier'),
  apercuAgent: poste => ipcRenderer.invoke('openspace:apercuAgent', poste),
  embaucher: poste => ipcRenderer.invoke('openspace:embaucher', poste),
  ia: () => ipcRenderer.invoke('openspace:ia'),
  activerIA: (cle, oui) => ipcRenderer.invoke('openspace:activerIA', cle, oui),
  ouvrirDoc: cle => ipcRenderer.invoke('openspace:ouvrirDoc', cle),
})
