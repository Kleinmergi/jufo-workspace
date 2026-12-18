import React,{createContext,useContext,useEffect,useRef,useState} from 'react'
import { Activity, ArrowLeft, ArrowUpRight, BookOpen, CalendarDays, ChartNoAxesCombined, Check, ChevronRight, ClipboardList, FlaskConical, FolderOpen, GanttChartSquare, LayoutGrid, Link2, ListTodo, NotebookPen, Search, Users, X, Plus, Inbox, LoaderCircle, Cpu, GitBranch, CodeXml, Database, Workflow, Wrench } from 'lucide-react'

export const modules = [
  ['overview','Übersicht',LayoutGrid],['tasks','Aufgaben',ListTodo],['calendar','Kalender',CalendarDays],['gantt','Zeitplan',GanttChartSquare],
  ['journal','Forschungstagebuch',BookOpen],['source','Recherche',Search],['experiment','Experimente',FlaskConical],['dataset','Messdaten',ChartNoAxesCombined],
  ['files','Dateien',FolderOpen],['team','Team',Users],['onenote','OneNote',NotebookPen],['report','Forschungsbericht',ClipboardList],['sensor','Sensorlabor',Cpu],['versions','Versionen',GitBranch],['ide','Code-IDE',CodeXml],['sql','SQL-Datenbanken',Database],['sensorDashboard','Sensor-Dashboards',Workflow]
]
export const moduleArtwork = {
  tasks:'aufgaben',calendar:'kalender',gantt:'kalender',journal:'tagebuch',source:'teleskop',
  experiment:'labor',dataset:'labor',files:'dateien',team:'dateien',sensor:'labor',onenote:'tagebuch',report:'tagebuch',sql:'dateien',sensorDashboard:'labor'
}
export const ProjectModuleContext=createContext(null)

export function ModuleIcon({module,size=22}){
  const Icon=module==='schueler-apps'?Wrench:modules.find(([id])=>id===module)?.[2]
  return Icon?<span className="module-icon" data-module={module} aria-hidden="true"><Icon size={size}/></span>:null
}
export const typeNames={task:'Aufgabe',phase:'Phase',milestone:'Meilenstein',event:'Termin',journal:'Tagebucheintrag',source:'Quelle',experiment:'Experiment',dataset:'Messreihe',sensor:'Schaltung',sensorPreset:'Sensorvorlage',sensorDashboard:'Sensor-Dashboard',code:'Code-Datei',project:'Projekt',folder:'Ordner',file:'Datei',onenote:'OneNote-Link',report:'Kapitel',message:'Nachricht',comment:'Kommentar'}
export const roleNames={admin:'Administration',teacher:'Lehrkraft',student:'Schülerkonto'}
export async function api(path,options={}){
  const {method='GET',body,signal}=options
  const multipart=body instanceof FormData
  const response=await fetch('/api'+path,{method,signal,headers:{'X-JuFo-Request':'1',...(!multipart&&body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined||multipart?body:JSON.stringify(body)})
  const data=await response.json().catch(()=>({}))
  if(!response.ok) throw Object.assign(new Error(data.error||'Die Verbindung zum Workspace ist fehlgeschlagen.'),{status:response.status})
  return data
}
export const today=()=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
export const iso=date=>date.toISOString().slice(0,10)
export const parsed=date=>new Date(date+'T12:00:00Z')
export const addDays=(date,days)=>{const d=parsed(date);d.setUTCDate(d.getUTCDate()+days);return iso(d)}
export const diff=(date,start)=>Math.round((parsed(date)-parsed(start))/86400000)
export const pretty=(date,format={day:'numeric',month:'short'})=>date?new Intl.DateTimeFormat('de-DE',{...format,timeZone:'UTC'}).format(parsed(date.slice(0,10))):'Ohne Datum'
export const clock=date=>new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(date))
export const number=new Intl.NumberFormat('de-DE',{maximumFractionDigits:4})
export const fileSize=bytes=>bytes<1024?number.format(bytes)+' B':bytes<1048576?number.format(bytes/1024)+' KB':number.format(bytes/1048576)+' MB'
export const initials=name=>(name||'?').trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()
export const isDone=r=>r.data.status==='done'
export const overdue=r=>r.type==='task'&&!isDone(r)&&r.data.end&&r.data.end<today()
export const inOrder=by=>(a,b)=>(a.data[by]||'9999').localeCompare(b.data[by]||'9999')
export function stats(records){
  const tasks=records.filter(r=>r.type==='task'), milestones=records.filter(r=>r.type==='milestone').sort(inOrder('date'))
  const open=tasks.filter(r=>!isDone(r))
  return {tasks,open,late:open.filter(overdue),milestones,achieved:milestones.filter(m=>m.data.done).length,next:milestones.find(m=>!m.data.done),progress:tasks.length?Math.round((tasks.length-open.length)*100/tasks.length):0}
}
export function download(name,value,type='text/plain;charset=utf-8'){
  const url=URL.createObjectURL(new Blob([value],{type}))
  const a=document.createElement('a')
  a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export const safeUrl=value=>{try{const u=new URL(value);return ['https:','http:','onenote:'].includes(u.protocol)?value:''}catch{return ''}}
export function IconButton({icon:Icon,label,...props}){return <button type="button" className="icon-btn" aria-label={label} title={label} {...props}><Icon size={18}/></button>}
export function Brand(){return <div className="brand"><span className="brand-icon"><FlaskConical size={21}/></span><span>JuFo <b>Workspace</b></span></div>}
export function Empty({children,icon:Icon=Inbox}){return <div className="empty"><Icon size={24}/><p>{children}</p></div>}
export function Spinner(){return <div className="empty" role="status"><LoaderCircle className="spin" size={24}/><p>Wird geladen …</p></div>}
export function Progress({value}){return <progress max="100" value={value} aria-label="Fortschritt"/>}
export function Avatar({name}){return <span className="avatar" title={name} aria-label={name}>{initials(name)}</span>}
export function Modal({title,close,children,wide=false,module}){
  const ref=useRef(), titleId=React.useId()
  useEffect(()=>{const dialog=ref.current;dialog.showModal();return ()=>dialog.close()},[])
  return <dialog className={wide?'dialog wide':'dialog'} aria-labelledby={titleId} ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current){const b=ref.current.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()}}}><div className="dialog-heading"><div className="dialog-title">{module&&<ModuleIcon module={module} size={19}/>}<h2 id={titleId}>{title}</h2></div><IconButton icon={X} label="Schließen" onClick={close}/></div>{children}</dialog>
}
export function Field({label,type='text',value,onChange,options,...props}){
  const id=React.useId()
  return <label className={type==='checkbox'?'field check-field':'field'} htmlFor={id}><span>{label}</span>{options?<select id={id} value={value??''} onChange={e=>onChange(e.target.value)} {...props}>{options.map(item=>{const [k,v]=Array.isArray(item)?item:[item,item];return <option key={k} value={k}>{v}</option>})}</select>:type==='textarea'?<textarea id={id} value={value??''} onChange={e=>onChange(e.target.value)} {...props}/>:type==='checkbox'?<input id={id} type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked)} {...props}/>:<input id={id} type={type} value={value??''} onChange={e=>onChange(e.target.value)} {...props}/>}</label>
}
export function Heading({title,subtitle,actions,icon:Icon}){
  const project=useContext(ProjectModuleContext)
  const artwork=project&&moduleArtwork[project.module]
  return <div className={project?'page-heading module-heading':'page-heading'} data-module={project?.module}>
    <div className="page-heading-copy">
      {project&&<button type="button" className="module-back text-button" onClick={project.back}><ArrowLeft size={15}/> Zur Übersicht</button>}
      <div className="module-title-row">
        {project?<ModuleIcon module={project.module}/>:Icon&&<Icon size={24} aria-hidden="true"/>}
        <div><h1>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div>
      </div>
    </div>
    {artwork&&<img className="module-art" src={'/kacheln/'+artwork+'.webp'} alt="" aria-hidden="true"/>}
    {actions&&<div className="actions">{actions}</div>}
  </div>
}
export function Panel({title,icon:Icon,action,children,extra=''}){return <section className={'panel '+extra}><header className="panel-head"><h2>{Icon&&<Icon size={17}/>} {title}</h2>{action}</header>{children}</section>}
export function TaskCheck({item,patch,edit,archived}){
  const done=isDone(item)
  return <div className="task-check"><button type="button" className={'box-check '+(done?'checked':'')} aria-label={done?'Wieder öffnen':'Als erledigt markieren'} aria-pressed={done} disabled={archived} onClick={()=>patch(item,{status:done?'open':'done',progress:done?0:100})}>{done&&<Check size={13}/>}</button><button className={'text-button task-label '+(done?'done':'')} onClick={()=>edit('task',item)}>{item.data.title}</button>{item.data.end&&<span className={overdue(item)?'late small':'muted small'}>{pretty(item.data.end)}</span>}</div>
}
export function NewButton({children,onClick,disabled}){return <button type="button" className="btn primary" onClick={onClick} disabled={disabled}><Plus size={17}/>{children}</button>}
export function TextLink({children,onClick}){return <button className="text-button subtler" onClick={onClick}>{children}<ChevronRight size={15}/></button>}
export function ActivityList({items,edit,records}){
  if(!items.length)return <Empty icon={Activity}>Noch keine Aktivität.</Empty>
  return <ul className="activity">{items.map(a=>{
    const item=records?.find(r=>r.id===a.target)
    return <li key={a.seq}><span className="activity-dot"/><div><b>{a.name||'Entferntes Konto'}</b> <span className="muted">{a.action}</span><div>{item?<button className="text-button" onClick={()=>edit(item.type,item)}>{a.title} <ArrowUpRight size={12}/></button>:a.title}</div><time>{clock(a.created)}</time></div></li>
  })}</ul>
}
const navigationAttempt='jufo:navigation-attempt'
export const canLeave=()=>window.dispatchEvent(new Event(navigationAttempt,{cancelable:true}))
export function useUnsavedChanges(dirty,message){
  useEffect(()=>{
    if(!dirty)return
    const warn=event=>{event.preventDefault();event.returnValue=''}
    const confirm=event=>{if(!window.confirm(message))event.preventDefault()}
    window.addEventListener('beforeunload',warn)
    window.addEventListener(navigationAttempt,confirm)
    return ()=>{
      window.removeEventListener('beforeunload',warn)
      window.removeEventListener(navigationAttempt,confirm)
    }
  },[dirty,message])
}
export function useAsync(){
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  const run=async(fn)=>{setError('');setBusy(true);try{return await fn()}catch(e){setError(e.message)}finally{setBusy(false)}}
  return {error,busy,run,setError}
}
