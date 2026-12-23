import React,{useState} from 'react'
import { ArrowRight, Save } from 'lucide-react'
import { normalizePresentation,profileLabels,widgetLabels } from '../server/presentation.mjs'
import { api, Field, Modal, ModuleIcon, moduleArtwork, modules, useAsync } from './shared'

export const projectPresentation=project=>normalizePresentation(project.data.presentation,project.data.demo?'research':'advanced')
export const recordModule={
  task:'tasks',event:'calendar',phase:'gantt',milestone:'gantt',journal:'journal',source:'source',
  experiment:'experiment',dataset:'dataset',sensor:'sensor',sensorDashboard:'sensorDashboard',code:'ide',file:'files',folder:'files',message:'team',onenote:'onenote',report:'report'
}
const summaries={
  tasks:'Seht, was als Nächstes zu tun ist.',calendar:'Behaltet eure Termine im Blick.',gantt:'Plant eure nächsten Schritte.',
  journal:'Haltet fest, was ihr beobachtet.',source:'Sammelt, was ihr herausfindet.',experiment:'Plant und dokumentiert Versuche.',
  dataset:'Tragt Messwerte ein und wertet sie aus.',files:'Sammelt Bilder und Dokumente.',team:'Findet eure Gruppe und Nachrichten.',
  onenote:'Öffnet euer gemeinsames Notizbuch.',report:'Schreibt euren Forschungsbericht.', sql:'Verwaltet Daten in Tabellen und fragt sie mit SQL ab.', sensorDashboard:'Verbindet Datenquellen, Verarbeitung und Anzeigen.'
}
export function ModuleTiles({visible,layout,go}){
  const selected=modules.filter(([id])=>visible.includes(id)&&(layout!=='illustrated'||id!=='overview'))
  if(layout==='list')return <div className="panel module-link-list" aria-label="Projektmodule">{selected.map(([id,label])=>
    <button type="button" key={id} className="module-link" onClick={()=>go(id)}><ModuleIcon module={id} size={18}/><span>{label}</span><ArrowRight size={17}/></button>
  )}</div>
  if(layout==='illustrated'&&selected.length)return <section className="illustrated-section" aria-label="Projektmodule">
    <h2>Was möchtet ihr tun?</h2>
    <div className="illustrated-grid">{selected.map(([id,label])=>
      <button type="button" key={id} className="illustrated-tile" aria-label={label} onClick={()=>go(id)}>
        <img src={'/kacheln/'+moduleArtwork[id]+'.webp'} alt="" loading="lazy"/>
        <span className="illustrated-caption"><span className="illustrated-title"><ModuleIcon module={id} size={16}/><b>{id==='journal'?'Tagebuch':label}</b></span>
          <span className="illustrated-description">{summaries[id]}</span></span>
        <ArrowRight size={17} className="illustrated-arrow"/>
      </button>
    )}</div>
  </section>
  return <div className="dashboard-tiles" aria-label="Projektmodule">{selected.map(([id,label])=>
    <button type="button" key={id} className={id==='overview'?'tile active':'tile'} onClick={()=>go(id)}><ModuleIcon module={id} size={22}/><span>{label}</span></button>
  )}</div>
}
export function PresentationSettings({project,close,complete}){
  const [settings,setSettings]=useState(()=>projectPresentation(project))
  const action=useAsync()
  const change=(key,value)=>setSettings(old=>({...old,[key]:value}))
  const toggle=(key,id,on)=>change(key,on?[...settings[key],id]:settings[key].filter(value=>value!==id))
  const inputs=(id,label)=><label key={id} className="presentation-check"><input type="checkbox" checked={settings.modules.includes(id)} disabled={id==='overview'||action.busy} onChange={e=>toggle('modules',id,e.target.checked)}/>{label}</label>
  return <Modal title="Klassenansicht einstellen" close={close} wide>
    <form className="form" onSubmit={e=>{e.preventDefault();action.run(async()=>{
      await api('/projects/'+project.id+'/presentation',{method:'PUT',body:{version:project.version,presentation:settings}})
      await complete()
      close()
    })}}>
      <p className="muted">Wähle eine Vorlage und passe sie für diese Lerngruppe an. Ausgeblendete Bereiche kannst du jederzeit wieder anzeigen.</p>
      <div className="form-grid presentation-form">
        <Field label="Klassenstufen-Vorlage" value={settings.profile} options={Object.entries(profileLabels)} disabled={action.busy} onChange={profile=>setSettings(normalizePresentation({profile}))}/>
        <Field label="Navigation auf der Übersicht" value={settings.layout} options={ [['illustrated','Bebilderte Kacheln'],['icons','Kompakte Icon-Kacheln'],['list','Liste']] } disabled={action.busy} onChange={value=>change('layout',value)}/>
        <Field label="Aufgaben zuerst anzeigen als" value={settings.taskView} options={ [['list','Checkliste'],['board','Kanban-Board']] } disabled={action.busy} onChange={value=>change('taskView',value)}/>
        <Field label="Aufgabenformular" value={settings.taskDetail} options={ [['guided','Einfach · Details aufklappbar'],['full','Ausführlich']] } disabled={action.busy} onChange={value=>change('taskDetail',value)}/>
        <Field label="Kalender zuerst anzeigen als" value={settings.calendarView} options={ [['list','Terminliste'],['week','Woche'],['month','Monat']] } disabled={action.busy} onChange={value=>change('calendarView',value)}/>
      </div>
      <fieldset className="presentation-options"><legend>Bereiche für Schülerinnen und Schüler</legend><div>{modules.map(([id,label])=>inputs(id,label))}</div></fieldset>
      <fieldset className="presentation-options"><legend>Zusätzliche Elemente auf der Übersicht</legend><div>{Object.entries(widgetLabels).map(([id,label])=>
        <label key={id} className="presentation-check"><input type="checkbox" checked={settings.widgets.includes(id)} disabled={action.busy} onChange={e=>toggle('widgets',id,e.target.checked)}/>{label}</label>
      )}</div></fieldset>
      {action.error&&<p className="error" role="alert">{action.error}</p>}
      <div className="form-footer"><button className="btn primary" disabled={action.busy}><Save size={16}/> Speichern</button></div>
    </form>
  </Modal>
}
