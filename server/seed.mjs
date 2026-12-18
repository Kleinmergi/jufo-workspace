export const phases = ['Projektidee und Forschungsfrage','Grundlagenrecherche','Hypothesen und Versuchsplanung','Testversuche','Durchführung und Datenerhebung','Auswertung und Fehlerbetrachtung','Schriftliche Forschungsarbeit','Wettbewerb und Präsentation']
export const chapters = ['Kurzfassung','Motivation und Forschungsfrage','Theoretische Grundlagen','Hypothesen','Material und Methoden','Versuchsdurchführung','Ergebnisse','Diskussion und Fehlerbetrachtung','Fazit und Ausblick','Quellenverzeichnis']
export const defaultColumns = [{id:'open',label:'Offen'},{id:'working',label:'In Arbeit'},{id:'review',label:'Zur Besprechung'},{id:'done',label:'Erledigt'}]
export function seedStructure(add, structure) {
  for (const title of phases) if (structure) add('phase', {title})
  chapters.forEach((title, position) => add('report', {title, position, blocks:[]}))
}
