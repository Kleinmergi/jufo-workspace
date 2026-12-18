export const moduleKeys = ['overview','tasks','calendar','gantt','journal','source','experiment','dataset','files','team','onenote','report','sensor','versions','ide','sql','sensorDashboard']
export const widgetLabels = {
  metrics:'Fortschritt, Aufgaben und Meilensteine',
  milestone:'Nächster Meilenstein',
  myTasks:'Meine nächsten Aufgaben',
  upcoming:'Anstehende Termine',
  team:'Team auf der Übersicht',
  overdue:'Überfällige Aufgaben',
  phases:'Projektphasen',
  activity:'Letzte Aktivitäten',
  quick:'Schnellaktionen'
}
const allWidgets=Object.keys(widgetLabels)
export const profileLabels = {
  starter:'Klasse 5–6 · Einstieg',
  research:'Klasse 7–9 · Forschen',
  advanced:'Klasse 10–13 · Vertiefen'
}
const presets = {
  starter: {
    modules:['overview','tasks','calendar','journal','experiment','files','team'],
    widgets:['myTasks','upcoming'],layout:'illustrated',taskView:'list',taskDetail:'guided',calendarView:'list'
  },
  research: {
    modules:['overview','tasks','calendar','journal','source','experiment','dataset','files','team','sensor','versions','ide','sql','sensorDashboard'],
    widgets:['myTasks','upcoming','milestone'],layout:'illustrated',taskView:'board',taskDetail:'guided',calendarView:'month'
  },
  advanced: {
    modules:moduleKeys,widgets:allWidgets,layout:'icons',taskView:'board',taskDetail:'full',calendarView:'month'
  }
}
export const isProfile=value=>Object.hasOwn(presets,value)
export function normalizePresentation(raw, fallback='advanced') {
  const profile=isProfile(raw?.profile)?raw.profile:isProfile(fallback)?fallback:'advanced'
  const base=presets[profile]
  const select=(key,allowed)=>allowed.includes(raw?.[key])?raw[key]:base[key]
  const selectItems=(key,allowed)=>Array.isArray(raw?.[key])?allowed.filter(id=>raw[key].includes(id)):Array.from(base[key])
  const modules=selectItems('modules',moduleKeys)
  return {
    profile,
    modules:modules.includes('overview')?modules:['overview',...modules],
    widgets:selectItems('widgets',allWidgets),
    layout:select('layout',['illustrated','icons','list']),
    taskView:select('taskView',['list','board']),
    taskDetail:select('taskDetail',['guided','full']),
    calendarView:select('calendarView',['list','month','week'])
  }
}
