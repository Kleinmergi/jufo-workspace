import React from 'react'
import { CodeXml, ArrowRight, ChartNoAxesCombined, FlaskConical, ListChecks } from 'lucide-react'
import { ModuleIcon, modules } from './shared'

const phases=[
  {label:'Projektplanung',icon:ListChecks,description:'Fragestellung klären, recherchieren und Aufgaben planen.',modules:['tasks','calendar','gantt','source']},
  {label:'Durchführung',icon:FlaskConical,description:'Versuche durchführen, Sensoren nutzen und Beobachtungen festhalten.',modules:['experiment','journal','sensor','sensorDashboard','ide']},
  {label:'Auswertung',icon:ChartNoAxesCombined,description:'Messwerte auswerten, Ergebnisse aufbereiten und den Forschungsbericht schreiben.',modules:['dataset','sql','report']}
]
const shared=['files','team','onenote','versions']
const labels=new Map(modules.map(([key,label])=>[key,label]))

function ModuleLink({id,go,tab}){
  return <button type="button" className={'nav-item '+(id===tab?'current':'')} title={labels.get(id)} aria-current={id===tab?'page':undefined} onClick={()=>go(id)}>
    <ModuleIcon module={id} size={17}/><span>{labels.get(id)}</span>
  </button>
}

export function ProjectNavigation({can,go,tab}){
  return <nav className="module-nav project-phase-nav" aria-label="Projektmodule">
    <ModuleLink id="overview" go={go} tab={tab}/>
    <button type="button" className={'nav-item '+(tab==='schueler-apps'?'current':'')} title="Schüler-Apps" aria-current={tab==='schueler-apps'?'page':undefined} onClick={()=>go('schueler-apps')}><CodeXml size={18}/><span>Schüler-Apps</span></button>
    {[...phases,{label:'Projektorganisation',modules:shared}].map(phase=>{
      const visible=phase.modules.filter(can)
      return visible.length>0&&<div className="project-phase-nav-group" key={phase.label} role="group" aria-label={phase.label}>
        <strong className="project-phase-nav-title">{phase.label}</strong>
        {visible.map(id=><ModuleLink key={id} id={id} go={go} tab={tab}/>)}
      </div>
    })}
  </nav>
}

export function ProjectPhaseCards({can,go}){
  return <section className="project-phase-cards" aria-label="Projektphasen">
    {phases.map(({label,description,icon:Icon,modules:ids})=>{
      const visible=ids.filter(can)
      return visible.length>0&&<article className="panel project-phase-card" key={label}>
        <h2><Icon size={20}/> {label}</h2><p>{description}</p>
        <div className="actions">
          {visible.map(id=><button type="button" className="btn" key={id} aria-label={labels.get(id)+' öffnen'} onClick={()=>go(id)}>{labels.get(id)} <ArrowRight size={13}/></button>)}
          {label==='Durchführung'&&<a className="btn" href="#werkzeuge/simulation">Simulationslabor <ArrowRight size={13}/></a>}
          {label==='Auswertung'&&<a className="btn" href="#werkzeuge">Werkzeugkatalog <ArrowRight size={13}/></a>}
        </div>
      </article>
    })}
  </section>
}
