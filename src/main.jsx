import React,{lazy,Suspense,useCallback,useEffect,useState} from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import { ArrowLeft, Bell, ChevronDown, FlaskConical, LayoutGrid, Menu, PanelLeftClose, PanelLeftOpen, Settings, Sun, Moon, Eye, X, Wrench } from 'lucide-react'
import { ActivityList, api, Avatar, Brand, canLeave, Empty, Heading, IconButton, inOrder, Modal, ModuleIcon, modules, overdue, ProjectModuleContext, roleNames, Spinner, today } from './shared'
import { normalizePresentation } from '../server/presentation.mjs'
import { PresentationSettings, projectPresentation, recordModule } from './presentation'
import { LiteDatasetEditor, LiteHome, LiteMeasurements, LiteNotes, LiteTasks, liteModules } from './lite'
import { ProjectNavigation } from './project-phases'
import { Dashboard, Portfolio } from './dashboard'
import { CalendarView, Gantt, Tasks } from './planning'
import PlanningTransfer from './planning-transfer'
import { Account, Admin, Auth, Join, ProjectForm, ProjectMenu } from './settings'
import './style.css'

const SqlWorkspace=lazy(()=>import('./sql-workspace'))
const SensorDashboards=lazy(()=>import('./sensor-dashboards'))
const ProjectApps=lazy(()=>import('./project-apps'))
const Toolbox=lazy(()=>import('./toolbox'))
const SensorWorkspace=lazy(()=>import('./sensor-workspace').then(m=>({default:m.SensorWorkspace})))
const Collection=lazy(()=>import('./collections').then(m=>({default:m.Collection})))
const Research=lazy(()=>import('./research').then(m=>({default:m.Research})))
const Files=lazy(()=>import('./collections').then(m=>({default:m.Files})))
const Team=lazy(()=>import('./collections').then(m=>({default:m.Team})))
const RecordEditor=lazy(()=>import('./editor').then(m=>({default:m.RecordEditor})))
const DatasetEditor=lazy(()=>import('./measurements').then(m=>({default:m.DatasetEditor})))
const Measurements=lazy(()=>import('./measurements').then(m=>({default:m.Measurements})))
const IDE=lazy(()=>import('./ide').then(m=>({default:m.IDE})))
const ProjectVersions=lazy(()=>import('./project-versions').then(m=>({default:m.ProjectVersions})))
const emptyPortfolio={projects:[],summary:[],members:[]}
const known=new Set([...modules.map(m=>m[0]),'schueler-apps'])
function readRoute(){
  const [id,tab='overview',item='']=location.hash.slice(1).split('/')
  if(!id)return {id:null,tab:'portfolio'}
  if(id==='werkzeuge')return {id:null,tab:'werkzeuge',opened:tab}
  if(['portfolio','admin','portfolio-calendar','portfolio-tasks'].includes(id))return {id:null,tab:id}
  if(!/^[0-9a-f-]{36}$/.test(id))return {id:null,tab:'portfolio'}
  return {id,tab:known.has(tab)?tab:'overview',item:/^[0-9a-f-]{36}$/.test(item)?item:''}
}
function navigate(id,tab='overview'){location.hash=id?id+'/'+tab:tab}
function App(){
  const initialCode=new URLSearchParams(location.search).get('einladung')||''
  const [user,setUser]=useState(undefined),[bootError,setBootError]=useState('')
  const [route,setRoute]=useState(readRoute)
  const [passwordRecovery,setPasswordRecovery]=useState(false)
  const [resetToken,setResetToken]=useState('')
  const [resetDone,setResetDone]=useState(false)
  const [portfolio,setPortfolio]=useState(null),[view,setView]=useState(null),[error,setError]=useState(''),[modal,setModal]=useState(null)
  const [mobileOpen,setMobileOpen]=useState(false),[collapsed,setCollapsed]=useState(()=>localStorage.getItem('jufo-sidebar')==='mini')
  const [flash,setFlash]=useState(null),[openId,setOpenId]=useState(null)
  const [live,setLive]=useState(false)
  const [theme,setTheme]=useState(()=>localStorage.getItem('jufo-theme')==='light'?'light':'dark')
  const [previewProject,setPreviewProject]=useState(null)
  const [viewMode,setViewMode]=useState(()=>localStorage.getItem('jufo-view-mode')==='lite'?'lite':'full')
  const lite=viewMode==='lite'
  const {id:pid,tab:requestedTab}=route
  const path='/projects/'+pid
  const data=view?.project.id===pid?view:null
  const admin=user?.role==='admin',teacher=!!user&&user.role!=='student'
  const preview=!!pid&&teacher&&previewProject===pid
  const learner=user?.role==='student'||preview
  const configured=data?projectPresentation(data.project):normalizePresentation()
  const presentation=learner?configured:{...normalizePresentation(),layout:configured.layout}
  const can=module=>module==='schueler-apps'||presentation.modules.includes(module)&&(!lite||liteModules.includes(module))
  const allowedRecord=type=>type!=='sensorPreset'&&(!recordModule[type]||can(recordModule[type]))
  const tab=pid?(data&&!can(requestedTab)?'overview':requestedTab):lite&&requestedTab!=='werkzeuge'?'portfolio':requestedTab
  const close=()=>setModal(null)
  function switchMode(next){
    if(next!==viewMode&&!canLeave())return
    setViewMode(next)
    localStorage.setItem('jufo-view-mode',next)
    setMobileOpen(false)
  }
  function notify(message,negative=false){setFlash({message,negative})}
  useEffect(()=>{
    document.documentElement.dataset.theme=theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='light'?'#f7f8f4':'#121212')
    localStorage.setItem('jufo-theme',theme)
  },[theme])
  useEffect(()=>{
    if(!flash)return
    const timer=setTimeout(()=>setFlash(null),5000)
    return ()=>clearTimeout(timer)
  },[flash])
  useEffect(()=>{
    const listener=event=>{
      if(event?.oldURL&&!canLeave()){
        history.replaceState(null,'',event.oldURL)
        return
      }
      if(location.hash.startsWith('#passwort=')){
        setResetToken(location.hash.slice('#passwort='.length))
        history.replaceState(null,'',location.pathname)
      }
      setRoute(readRoute());setMobileOpen(false);setModal(null);setError('');window.scrollTo(0,0)
    }
    if(location.hash.startsWith('#passwort='))listener()
    window.addEventListener('hashchange',listener)
    return ()=>window.removeEventListener('hashchange',listener)
  },[])
  const refreshPortfolio=useCallback(async signal=>{const list=await api('/projects',{signal});if(!signal?.aborted)setPortfolio(list);return list},[])
  const refresh=useCallback(async signal=>{
    if(!pid)return
    const project=await api('/projects/'+pid,{signal})
    if(!signal?.aborted&&readRoute().id===pid)setView(project)
    return project
  },[pid])
  const onError=useCallback(e=>{if(e.name==='AbortError')return;if(e.status===401){setUser(null);setPortfolio(null);setView(null);setModal(null)}else setError(e.message)},[])
  useEffect(()=>{
    const controller=new AbortController()
    api('/config',{signal:controller.signal}).then(config=>setPasswordRecovery(config.passwordRecovery)).catch(()=>{})
    api('/me',{signal:controller.signal}).then(setUser).catch(e=>{if(e.name==='AbortError')return;if(e.status!==401)setBootError(e.message);setUser(null)})
    return ()=>controller.abort()
  },[])
  useEffect(()=>{
    if(!user)return
    const controller=new AbortController()
    refreshPortfolio(controller.signal).then(list=>{
      if(!list||controller.signal.aborted)return
      if(user.role==='admin'&&!location.hash&&!initialCode)navigate(null,'admin')
    }).catch(onError)
    if(initialCode&&!location.hash)setModal({type:'join'})
    return ()=>controller.abort()
  },[user,refreshPortfolio,onError])
  useEffect(()=>{
    if(!user||!pid)return
    const controller=new AbortController()
    refresh(controller.signal).catch(onError)
    return ()=>controller.abort()
  },[pid,user,refresh,onError])
  useEffect(()=>{
    if(!user)return
    const stream=new EventSource('/api/updates')
    const controller=new AbortController()
    stream.addEventListener('update',()=>{setLive(true);refreshPortfolio(controller.signal).catch(onError);refresh(controller.signal).catch(onError)})
    stream.onerror=()=>{setLive(false);api('/me',{signal:controller.signal}).catch(e=>{if(e.status===401)onError(e)})}
    return ()=>{stream.close();controller.abort()}
  },[user,refresh,refreshPortfolio,onError])
  useEffect(()=>{
    if(!data||!openId)return
    const target=data.records.find(r=>r.id===openId)
    setOpenId(null)
    if(target&&allowedRecord(target.type))edit(target.type,target)
  },[data,openId])
  function login(u){
    setBootError('');setError('');setResetDone(false)
    if(u.projectId){history.replaceState(null,'',location.pathname);navigate(u.projectId)}
    setUser(u)
  }
  function removed(){setPreviewProject(null);setUser(null);setView(null);setPortfolio(null);close();history.replaceState(null,'','/');setRoute(readRoute())}
  async function logout(){await api('/logout',{method:'POST',body:{}});removed()}
  const [codeFile,setCodeFile]=useState('')
  const [circuitId,setCircuitId]=useState('')
  const edit=(type,record=null,defaults={})=>{
    if(!allowedRecord(type))return
    if(type==='sensor'&&record){
      close()
      setCircuitId(record.id)
      navigate(pid,'sensor')
      return
    }
    if(type==='sensorDashboard'&&record){
      close()
      navigate(pid,'sensorDashboard/'+record.id)
      return
    }
    if(type==='code'&&record){
      close()
      setCodeFile(record.id)
      navigate(pid,'ide')
      return
    }
    setModal({type,record,defaults})
  }
  async function sync(){await Promise.all([refresh(),refreshPortfolio()])}
  async function create(type,data){
    const r=await api(path+'/records',{method:'POST',body:{type,data}})
    await sync()
    return r
  }
  async function save(type,d,record,sketch){
    if(type==='sensor'&&!record&&sketch){
      const device=await api(path+'/sensors/from-template',{method:'POST',body:{...sketch,data:d}})
      await sync()
      return device
    }
    if(!record)return create(type,d)
    await api(path+'/records/'+record.id,{method:'PUT',body:{version:record.version,data:d}})
    await sync()
  }
  async function patch(record,part){
    try{await save(record.type,{...record.data,...part},record)}
    catch(e){notify(e.message,true);if(e.status===409)await refresh().catch(onError)}
  }
  async function remove(record){await api(path+'/records/'+record.id,{method:'DELETE',body:{version:record.version}});await sync()}
  async function upload(file,folder,{source,measurement}={}){
    const body=new FormData();body.append('folder',folder);body.append('file',file)
    if(source)body.append('source','1')
    if(measurement)body.append('measurement','1')
    const r=await api(path+'/files',{method:'POST',body})
    await refresh()
    return r
  }
  async function finishProject(id){
    await refreshPortfolio()
    if(initialCode)history.replaceState(null,'',location.pathname+location.hash)
    if(id)navigate(id)
    else await refresh()
  }
  function openPortfolioItem(type,item){setOpenId(item.id);navigate(item.project_id,type==='task'?'tasks':'calendar')}
  const go=next=>{if(can(next))navigate(pid,next)}
  const reminders=can('tasks')?(data?.records||[]).filter(r=>r.type==='task'&&overdue(r)&&r.data.assignees?.includes(user?.id)):[]
  const recordById=new Map((data?.records||[]).map(record=>[record.id,record]))
  const readableEntry=record=>record.type==='comment'
    ? allowedRecord(recordById.get(record.data.target)?.type)
    : allowedRecord(record.type)
  const unread=data?.activity.filter(a=>a.seq>data.seen&&a.actor!==user?.id&&(!recordById.has(a.target)||readableEntry(recordById.get(a.target))))||[]
  const entries=data?.records.filter(r=>['message','comment'].includes(r.type)&&readableEntry(r)&&r.author!==user?.id&&r.data.body?.toLowerCase().includes('@'+user?.name.toLowerCase()))||[]
  const label=pid?(data?.project.data.shortTitle||data?.project.data.title||'Projekt'):tab==='admin'?'Administration':tab==='werkzeuge'?'Werkzeuge':'Projekte'
  const activeModule=modules.find(m=>m[0]===tab)
  const themeButton=<IconButton icon={theme==='light'?Moon:Sun} label={theme==='light'?'Dunkles Design einschalten':'Helles Design einschalten'} onClick={()=>setTheme(theme==='light'?'dark':'light')}/>
  const modeButtons=<div className="view-mode" role="group" aria-label="Ansicht">
    <button type="button" aria-pressed={lite} onClick={()=>switchMode('lite')}>Lite</button>
    <button type="button" aria-pressed={!lite} onClick={()=>switchMode('full')}>Full</button>
  </div>
  const toolbar=<header className="topbar"><div className="top-left">
    {user?<><IconButton icon={Menu} label="Navigation öffnen" className="icon-btn mobile-menu" onClick={()=>setMobileOpen(!mobileOpen)}/><IconButton icon={collapsed?PanelLeftOpen:PanelLeftClose} label={collapsed?'Navigation ausklappen':'Navigation einklappen'} className="icon-btn desktop-menu" onClick={()=>{localStorage.setItem('jufo-sidebar',collapsed?'full':'mini');setCollapsed(!collapsed)}}/>
      <div className="top-crumb"><button className="text-button" onClick={()=>navigate(null,'portfolio')}>Workspace</button><span>/</span><b>{label}</b>{pid&&activeModule&&tab!=='overview'&&<><span>/</span><b>{activeModule[1]}</b></>}</div><div className="mobile-brand"><Brand/></div></>:<Brand/>}</div>
    {user?<div className="actions top-actions">{modeButtons}{!lite&&<span className="online" title={live?'Verbindung aktiv':'Verbindung wird aufgebaut'}><span className={live?'green-dot':'idle-dot'}/>{live?'Synchronisiert':'Verbinde …'}</span>}{pid&&!lite&&<div className="notification-anchor"><IconButton icon={Bell} label="Benachrichtigungen" onClick={()=>setModal({type:'notifications'})}/>{unread.length>0&&<i/>}</div>}{themeButton}<button className="avatar-button" onClick={()=>setModal({type:'account'})} aria-label="Mein Konto"><Avatar name={user.name}/></button></div>:themeButton}
  </header>
  if(user===undefined)return <><div className="guest-top">{toolbar}</div><Spinner/></>
  if(!user||resetToken)return <><div className="guest-top">{toolbar}</div><main className="guest-main">{bootError&&<p className="error">{bootError}</p>}<Auth key={resetToken?'reset':'auth'} initialCode={initialCode} onLogin={login} passwordRecovery={passwordRecovery} resetToken={resetToken} resetDone={resetDone} closeReset={success=>{
    setResetToken('')
    if(success){removed();setResetDone(true)}
  }}/></main></>
  let content
  if(error)content=<><div className="error" role="alert">{error}</div><button className="btn" onClick={()=>navigate(null,'portfolio')}>Zur Projektübersicht</button></>
  else if(pid&&!data)content=<Spinner/>
  else if(pid){
    const displayUser=preview?{...user,role:'student'}:user
    const transfer=teacher&&!preview&&!lite?()=>setModal({type:'planning-transfer'}):undefined
    const shared={view:data,user:displayUser,edit,patch,create,upload,refresh,notify,allowedRecord,transfer,remove}
    if(tab==='schueler-apps')content=<ProjectApps key={pid} user={displayUser} fixedProject={data.project}
      importResult={can('dataset')&&!data.project.data.archived?result=>edit('dataset',null,result):undefined}
      dataSources={data.records.filter(item=>item.type==='dataset'?can('dataset'):
        item.type==='file'&&(item.data.measurement&&can('dataset')||item.data.mime==='application/vnd.sqlite3'&&can('sql')))}
      back={()=>go('overview')}/>
    else if(lite&&tab==='overview')content=<LiteHome {...shared} can={can} go={go}/>
    else if(lite&&tab==='tasks')content=<LiteTasks {...shared}/>
    else if(lite&&tab==='dataset')content=<LiteMeasurements {...shared}/>
    else if(lite&&tab==='journal')content=<LiteNotes {...shared}/>
    else if(tab==='overview')content=<Dashboard {...shared} go={go} presentation={presentation} projectMenu={teacher&&!preview?()=>setModal({type:'project-menu'}):null}/>
    else if(tab==='tasks')content=<Tasks key={pid+':'+presentation.taskView} {...shared} go={go} presentation={presentation} columnsEdit={presentation.taskDetail==='guided'||data.project.data.archived?null:()=>setModal({type:'columns'})}/>
    else if(tab==='calendar')content=<CalendarView key={pid+':'+(lite?'lite':presentation.calendarView)} lite={lite} initialView={lite?'list':presentation.calendarView} transfer={transfer} records={lite?data.records.filter(record=>record.type==='event'||record.type==='task'&&can('tasks')):data.records} edit={edit} patch={patch} create={create} readOnly={data.project.data.archived} notify={notify}/>
    else if(tab==='gantt')content=<Gantt {...shared}/>
    else if(tab==='source')content=<Research key={pid} {...shared} save={save}/>
    else if(tab==='files')content=<Files {...shared} canSql={can('sql')}/>
    else if(tab==='team')content=<Team {...shared}/>
    else if(tab==='ide')content=<IDE key={pid+':'+codeFile} {...shared} initialFile={codeFile} save={save} remove={remove}/>
    else if(tab==='versions')content=<ProjectVersions key={pid} {...shared}/>
    else if(tab==='dataset')content=<Measurements {...shared}/>
    else if(tab==='sql')content=<SqlWorkspace key={route.item} {...shared} canDataset={can('dataset')} initialId={route.item}/>
    else if(tab==='sensorDashboard')content=<SensorDashboards key={route.item} {...shared} save={save} remove={remove} canDataset={can('dataset')} initialId={route.item}/>
    else if(tab==='sensor')content=<SensorWorkspace key={pid} {...shared} save={save} remove={remove} openNotes={record=>setModal({type:'sensor',record})} selected={circuitId} onSelect={setCircuitId}/>
    else content=<Collection key={tab} type={tab} {...shared}/>
  }else if(tab==='werkzeuge')content=<Toolbox key={user.id} user={user} opened={route.opened} projects={portfolio?.projects||[]} lite={lite} onProject={navigate}/>
  else if(admin&&tab==='admin')content=<Admin user={user} notify={notify}/>
  else if(!portfolio)content=<Spinner/>
  else if(teacher&&tab==='portfolio-calendar')content=<CalendarView records={portfolio.summary} projects={portfolio.projects} edit={openPortfolioItem} readOnly/>
  else if(teacher&&tab==='portfolio-tasks'){
    const tasks=portfolio.summary.filter(r=>r.type==='task').sort(inOrder('end'))
    content=<><Heading title="Alle Aufgaben" subtitle="Aufgaben aus deinen betreuten Forschungsprojekten."/><div className="panel">{tasks.length?tasks.map(r=><div className="task-check" key={r.id}><button className="text-button task-label" onClick={()=>openPortfolioItem('task',r)}>{r.data.title}</button><span className="muted small">{portfolio.projects.find(p=>p.id===r.project_id)?.data.shortTitle||portfolio.projects.find(p=>p.id===r.project_id)?.data.title}</span><span className={overdue(r)?'late small':'muted small'}>{r.data.end||'—'}</span></div>):<Empty>Keine Aufgaben vorhanden.</Empty>}</div></>
  }else content=<Portfolio data={portfolio||emptyPortfolio} user={user} lite={lite} open={id=>navigate(id)} newProject={()=>setModal({type:'new-project'})} join={()=>setModal({type:'join'})} showTasks={()=>navigate(null,'portfolio-tasks')} showCalendar={()=>navigate(null,'portfolio-calendar')}/>
  const currentTool=pid&&data&&tab!=='overview'?{module:tab,back:()=>go('overview')}:null
  return <div data-view-mode={viewMode} data-classroom={data?configured.profile:undefined} data-tool={currentTool?.module} className={'shell '+(collapsed?'collapsed':'')+(mobileOpen?' mobile-open':'')}>
    {mobileOpen&&<button className="backdrop-button" onClick={()=>setMobileOpen(false)} aria-label="Navigation schließen"/>}
    <aside className="sidebar"><div className="side-brand"><Brand/><IconButton icon={X} label="Navigation schließen" className="icon-btn mobile-close" onClick={()=>setMobileOpen(false)}/></div>
      <nav aria-label="Workspace"><button className={'nav-item '+(!pid&&tab!=='admin'&&tab!=='werkzeuge'?'current':'')} onClick={()=>navigate(null,'portfolio')} title="Meine Projekte"><LayoutGrid size={18}/><span>Meine Projekte</span></button><button className={'nav-item '+(tab==='werkzeuge'?'current':'')} onClick={()=>navigate(null,'werkzeuge')} title="Wissenschaftliche Werkzeuge" aria-current={tab==='werkzeuge'?'page':undefined}><Wrench size={18}/><span>Werkzeuge</span></button>{admin&&!lite&&<button className={'nav-item '+(tab==='admin'?'current':'')} onClick={()=>navigate(null,'admin')} title="Administration"><Settings size={18}/><span>Administration</span></button>}</nav>
      {pid&&<><div className="side-divider"/><div className="project-switch"><button title={label} onClick={()=>navigate(null,'portfolio')}><span className="project-icon"><FlaskConical size={17}/></span><span className="project-switch-text"><b>{label}</b><small>{data?.project.data.demo?'Beispielprojekt':'Forschungsprojekt'}</small></span><ChevronDown size={14}/></button></div>
        <ProjectNavigation can={can} go={go} tab={tab}/></>}
      <div className="side-bottom"><button className="account-control" onClick={()=>setModal({type:'account'})} title="Mein Konto"><Avatar name={user.name}/><span><b>{user.name}</b><small>{roleNames[user.role]}</small></span><ChevronDown size={14}/></button></div>
    </aside>
    <div className="work-area">{toolbar}<main className="main" key={pid||'portfolio'}>{data&&teacher&&(!lite||preview)&&<div className="classroom-tools actions">
      {preview?<><span className="preview-label"><Eye size={16}/> Vorschau der Schüleransicht</span><button className="btn" onClick={()=>setPreviewProject(null)}>Vorschau verlassen</button></>:<>
        <button className="btn" onClick={()=>setModal({type:'presentation'})}><Settings size={16}/> Klassenansicht</button>
        <button className="btn" onClick={()=>setPreviewProject(pid)}><Eye size={16}/> Schüleransicht testen</button>
      </>}
    </div>}<ProjectModuleContext.Provider value={currentTool}><Suspense fallback={<Spinner/>}>{content}</Suspense></ProjectModuleContext.Provider></main></div>
    {flash&&<div className={'toast '+(flash.negative?'error':'')} role={flash.negative?'alert':'status'}>{flash.message}<IconButton icon={X} label="Hinweis schließen" onClick={()=>setFlash(null)}/></div>}
    {modal?.type==='account'&&<Account user={user} close={close} logout={logout} removed={removed}/>}
    {modal?.type==='join'&&<Join close={close} initialCode={initialCode} complete={finishProject}/>}
    {(modal?.type==='columns'||teacher&&['new-project','edit-project'].includes(modal?.type))&&<ProjectForm key={modal.type} mode={modal.type} close={close} complete={finishProject} project={modal.type==='new-project'?null:data.project}/>}
    {teacher&&modal?.type==='presentation'&&data&&<PresentationSettings key={pid} project={data.project} close={close} complete={sync}/>}
    {teacher&&modal?.type==='project-menu'&&data&&<ProjectMenu project={data.project} close={close} complete={finishProject} edit={()=>setModal({type:'edit-project'})} transfer={()=>setModal({type:'planning-transfer'})} notify={notify}/>}
    {teacher&&!preview&&modal?.type==='planning-transfer'&&data&&<PlanningTransfer key={pid} project={data.project} userId={user.id} close={close} refresh={sync} notify={notify}/>}
    {modal?.type==='notifications'&&data&&<Modal title="Benachrichtigungen" close={close}>
      {reminders.length>0&&<div className="message"><b>Deine überfälligen Aufgaben</b>{reminders.map(r=><button className="text-button late" key={r.id} onClick={()=>edit('task',r)}>{r.data.title}</button>)}</div>}
      {entries.length>0&&<div className="message"><b>Erwähnungen</b>{entries.map(r=><button key={r.id} className="text-button" onClick={()=>{const target=data.records.find(x=>x.id===r.data.target);if(target)edit(target.type,target);else {close();go('team')}}}>{r.data.body.slice(0,100)}</button>)}</div>}
      {unread.length>0&&<button className="btn" onClick={async()=>{try{await api(path+'/seen',{method:'POST',body:{seq:data.activity[0]?.seq}});await refresh()}catch(e){notify(e.message,true)}}}>Als gelesen markieren</button>}
      <ActivityList items={unread} records={data.records} edit={edit}/>
    </Modal>}
    <Suspense fallback={null}>{data&&can('dataset')&&modal?.type==='dataset'&&(lite
      ?<LiteDatasetEditor key={modal.record?.id||'new-dataset'} model={modal} view={data} save={save} close={close}/>
      :<DatasetEditor key={modal.record?.id||'new-dataset'} model={modal} view={data} save={save} remove={remove} close={close} refresh={refresh} user={preview?{...user,role:'student'}:user}/>)}
    {data&&modal&&allowedRecord(modal.type)&&!['presentation','dataset','account','join','new-project','edit-project','columns','project-menu','planning-transfer','notifications'].includes(modal.type)&&<RecordEditor key={modal.type+':' +(modal.record?.id||'new')} model={modal} view={data} user={preview?{...user,role:'student'}:user} save={save} remove={remove} create={create} upload={upload} close={close} openRecord={item=>edit(item.type,item)} allowedRecord={allowedRecord} refresh={refresh} guided={presentation.taskDetail==='guided'} lite={lite}/>}</Suspense>
  </div>
}
createRoot(document.getElementById('root')).render(<App/>)
if('serviceWorker' in navigator&&import.meta.env.PROD)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))
