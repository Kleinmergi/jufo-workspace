import React,{lazy,Suspense,useState} from 'react'
import { ArrowLeft, ArrowUpRight, Atom, CodeXml, FlaskConical, Image, Search, Star, Wrench } from 'lucide-react'
import { Empty, Field, Heading, IconButton, Modal, ModuleIcon, Spinner } from './shared'
import { projectPresentation } from './presentation'
import { liteModules } from './lite'
import { categories, modes, nativeTools, startingPoints, tools } from './tool-catalog'
import './toolbox.css'

const ProjectApps=lazy(()=>import('./project-apps'))
const SceneLab=lazy(()=>import('./scene-lab'))
const SimulationStudio=lazy(()=>import('./simulation-studio'))
const ParticleLab=lazy(()=>import('./particle-lab'))
const ImageLab=lazy(()=>import('./image-lab'))
const toolViews={partikel:ParticleLab,bildanalyse:ImageLab,simulation:SceneLab,'simulation-code':SimulationStudio}
const modeActions={web:'Öffnen',app:'App / Download',code:'Dokumentation'}
const normalize=value=>value.toLowerCase().replace(/ß/g,'ss').normalize('NFD').replace(/\p{Diacritic}/gu,'')
const orderedTools=[...tools].sort((a,b)=>(a.mode==='native'?-1:0)-(b.mode==='native'?-1:0)||a.name.localeCompare(b.name,'de'))
const modeOptions=Object.entries(modes)

function readFavorites(key){
  try{
    const values=JSON.parse(localStorage.getItem(key))
    return new Set(Array.isArray(values)?values:[])
  }catch{return new Set()}
}

function ToolCard({tool,favorite,toggle,chooseProject}){
  const Icon=tool.id==='partikel'?Atom:tool.id==='bildanalyse'?Image:['simulation','simulation-code'].includes(tool.id)?FlaskConical:null
  return <article className={'panel toolbox-card'+(tool.mode==='native'?' toolbox-native':'')}>
    <div className="toolbox-card-top">
      <span className="toolbox-mode">{modes[tool.mode]}</span>
      <IconButton className="icon-btn toolbox-star" icon={Star} aria-pressed={favorite} label={tool.name+' merken'} onClick={()=>toggle(tool.id)}/>
    </div>
    <h3>{Icon?<Icon size={20}/>:tool.module&&<ModuleIcon module={tool.module} size={16}/>} {tool.name}</h3>
    <p>{tool.description}</p>
    <div className="actions toolbox-links">
      {tool.module?<button type="button" className="btn" onClick={()=>chooseProject(tool)}>Projekt auswählen</button>:Icon?<a className="btn primary" href={'#werkzeuge/'+tool.id}>Starten</a>:<a className="btn" aria-label={tool.name+' · '+modeActions[tool.mode]} href={tool.url} target="_blank" rel="noopener noreferrer">{modeActions[tool.mode]} <ArrowUpRight size={14}/></a>}
      {tool.repository&&<a className="text-button small" aria-label={tool.name+' · Quellcode'} href={tool.repository} target="_blank" rel="noopener noreferrer"><CodeXml size={15}/> Quellcode</a>}
    </div>
  </article>
}

export default function Toolbox({user,opened,projects,lite,onProject}){
  const storageKey='jufo-toolbox-favorites:'+user.id
  const [favorites,setFavorites]=useState(()=>readFavorites(storageKey))
  const [category,setCategory]=useState(''), [mode,setMode]=useState('')
  const [query,setQuery]=useState(''), [onlyFavorites,setOnlyFavorites]=useState(false)
  const [projectTool,setProjectTool]=useState(null), [projectId,setProjectId]=useState('')
  const requiresFull=projectTool&&lite&&!liteModules.includes(projectTool.module)
  const available=projectTool?projects.filter(project=>user.role!=='student'||projectPresentation(project).modules.includes(projectTool.module)):[]
  function chooseProject(tool){
    setProjectTool(tool)
    setProjectId('')
  }
  const openTool=nativeTools.find(tool=>tool.id===opened)
  const Lab=openTool&&toolViews[openTool.id]

  function toggle(id){
    const next=new Set(favorites)
    if(next.has(id))next.delete(id)
    else next.add(id)
    setFavorites(next)
    try{localStorage.setItem(storageKey,JSON.stringify([...next]))}catch{/* The active page still keeps favorites. */}
  }
  function applyStartingPoint(point){
    setQuery(point.query||'')
    setCategory(point.category||'')
    setMode('')
    setOnlyFavorites(false)
  }

  if(opened==='schueler-apps')return <div className="toolbox">
    <a className="text-button toolbox-back" href="#werkzeuge"><ArrowLeft size={17}/> Werkzeugkatalog</a>
    <Suspense fallback={<Spinner/>}><ProjectApps user={user} projects={projects}/></Suspense>
  </div>

  if(Lab)return <div className="toolbox">
    <a className="text-button toolbox-back" href="#werkzeuge"><ArrowLeft size={17}/> Werkzeugkatalog</a>
    <Suspense fallback={<Spinner/>}><Lab userId={user.id} projects={projects}/></Suspense>
  </div>

  const words=normalize(query).trim().split(/\s+/).filter(Boolean)
  const visible=orderedTools.filter(tool=>{
    if(category&&category!==tool.category || mode&&mode!==tool.mode || onlyFavorites&&!favorites.has(tool.id))return false
    const haystack=normalize([tool.name,tool.description,tool.keywords,categories[tool.category],modes[tool.mode]].join(' '))
    return words.every(word=>haystack.includes(word))
  })

  return <div className="toolbox">
    <Heading title="Wissenschaftliche Werkzeuge" subtitle={tools.length+' Werkzeuge zum Messen, Auswerten und Simulieren.'} icon={Wrench} actions={<><a className="btn" href="#werkzeuge/schueler-apps"><CodeXml size={17}/> Schüler-Apps</a><a className="btn primary" href="#werkzeuge/simulation"><FlaskConical size={17}/> Simulationslabor</a></>}/>
    <div className="panel toolbox-filter">
      <label className="toolbox-search">
        <Search size={20} aria-hidden="true"/>
        <input type="search" aria-label="Werkzeuge suchen" placeholder="Suche nach Aufgabe oder Tool …" value={query} onChange={event=>setQuery(event.target.value)}/>
      </label>
      <div className="toolbox-filters">
        <label><span>Fachbereich</span><select value={category} onChange={event=>setCategory(event.target.value)}>
          <option value="">Alle Fachbereiche</option>
          {Object.entries(categories).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select></label>
        <label><span>Zugang</span><select value={mode} onChange={event=>setMode(event.target.value)}>
          <option value="">Alle Zugänge</option>
          {modeOptions.map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select></label>
        <button type="button" className="btn toolbox-favorites" aria-pressed={onlyFavorites} onClick={()=>setOnlyFavorites(!onlyFavorites)}><Star size={16}/> Gemerkt ({favorites.size})</button>
      </div>
      <div className="actions" aria-label="Häufige Aufgaben">
        {startingPoints.map(point=><button type="button" className="btn toolbox-chip" key={point.label} onClick={()=>applyStartingPoint(point)}>{point.label}</button>)}
      </div>
    </div>
    <div className="toolbox-results">
      <p className="muted small" role="status">{visible.length} {visible.length===1?'Werkzeug':'Werkzeuge'}</p>
      {(category||mode||query||onlyFavorites)&&<button type="button" className="text-button small" onClick={()=>applyStartingPoint({})}>Filter zurücksetzen</button>}
    </div>
    {visible.length?Object.entries(categories).map(([id,label])=>{
      const group=visible.filter(tool=>tool.category===id)
      return group.length>0&&<section className="toolbox-category" key={id} aria-labelledby={'toolbox-'+id}>
        <h2 id={'toolbox-'+id}>{label}</h2>
        <div className="toolbox-grid">{group.map(tool=><ToolCard key={tool.id} tool={tool} favorite={favorites.has(tool.id)} toggle={toggle} chooseProject={chooseProject}/>)}</div>
      </section>
    }):<Empty>{onlyFavorites&&!favorites.size?'Tippe auf einen Stern, um ein Werkzeug zu merken.':'Zu diesen Filtern gibt es keine Treffer.'}</Empty>}
    {projectTool&&<Modal title={projectTool.name} close={()=>setProjectTool(null)}>
      {requiresFull?<p className="muted">Dieses Projektwerkzeug ist in der Full-Ansicht verfügbar.</p>:available.length?
        <form className="form" onSubmit={event=>{event.preventDefault();if(projectId)onProject(projectId,projectTool.module)}}>
          <Field label="Forschungsprojekt" value={projectId} options={ [['','Projekt wählen …'],...available.map(project=>[project.id,project.data.shortTitle||project.data.title])] } onChange={setProjectId} required/>
          <div className="form-footer"><button className="btn primary" disabled={!projectId}>Im Projekt öffnen</button></div>
        </form>:<p className="muted">Das Werkzeug ist in deinen aktuellen Projekten nicht eingeblendet.</p>}
    </Modal>}
  </div>
}
