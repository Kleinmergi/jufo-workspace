import './toolbox.css'
import { Archive, ArrowUpRight, Download, Wrench } from 'lucide-react'
import React,{useEffect,useState} from 'react'
import { api, Empty, Field, fileSize, Heading, Modal, Spinner } from './shared'

export default function ProjectApps({projects,user,fixedProject,back}){
  const [selected,setSelected]=useState(''), [view,setView]=useState('apps')
  const teacher=!fixedProject&&user.role!=='student'
  const project=fixedProject||projects.find(item=>item.id===selected)||projects[0]
  return <>
    <Heading title="Tools" icon={Wrench} subtitle={fixedProject?.data.title||'Entwickelte Apps aus deinen Jugend-forscht-Projekten.'}
      actions={back&&<button type="button" className="btn" onClick={back}>Zur Projektübersicht</button>}/>
    {project?<div className="form">
      {teacher&&<div className="actions" role="group" aria-label="Ansicht">
        <button type="button" className="btn" aria-pressed={view==='apps'} onClick={()=>setView('apps')}>Nach App</button>
        <button type="button" className="btn" aria-pressed={view==='projects'} onClick={()=>setView('projects')}>Projektverwaltung</button>
      </div>}
      {!fixedProject&&<Field label={teacher&&view==='apps'?'Projekt für neue Uploads':'Projekt'} options={projects.map(item=>[item.id,item.data.title])} value={project.id} onChange={setSelected}/>}
      <AppList key={project.id} project={project} projects={projects} teacher={teacher} view={view}/>
    </div>:<Empty>Du bist noch keinem Projekt zugeordnet.</Empty>}
  </>
}

function ToolTile({item,url,open}){
  const [imageFailed,setImageFailed]=useState(false)
  const Icon=item.kind==='zip'?Archive:Wrench
  const hue=Array.from(item.title).reduce((value,letter)=>(value*31+letter.codePointAt(0))%360,0)
  const visual=<span className="project-tool-thumbnail" style={{'--tool-hue':hue}}>
    {item.has_thumbnail&&!imageFailed?<img src={url+'/thumbnail'} alt="" loading="lazy" onError={()=>setImageFailed(true)}/>:<Icon size={44} aria-hidden="true"/>}
    <span className="project-tool-format">{item.kind.toUpperCase()}</span>
  </span>
  const label=<>{visual}<span className="project-tool-caption"><strong>{item.title}</strong>{item.browser?<ArrowUpRight size={17}/>:<Download size={17}/>}</span></>
  return <article className="panel project-tool-tile">
    {item.browser?<button type="button" className="project-tool-open" onClick={open} aria-label={item.title+' im Browser öffnen'}>{label}</button>:
      <a className="project-tool-open" href={url+'/download'} aria-label={item.title+' herunterladen'}>{label}</a>}
    {!!item.browser&&<a className="project-tool-download text-button" href={url+'/download'} aria-label={item.title+' herunterladen'}><Download size={15}/> Herunterladen</a>}
  </article>
}

function AppList({project,projects,teacher,view}){
  const path='/projects/'+project.id+'/apps'
  const [apps,setApps]=useState(null), [preview,setPreview]=useState(null)
  const [busy,setBusy]=useState(false), [error,setError]=useState('')
  async function load(signal){
    const sources=teacher?projects:[project]
    const lists=await Promise.all(sources.map(async source=>
      (await api('/projects/'+source.id+'/apps',{signal})).map(item=>({...item,source}))))
    const catalog=new Map()
    for(const item of lists.flat()){
      if(!teacher&&item.managed&&!item.visible)continue
      if(!teacher){catalog.set(item.id,{...item,managed:false});continue}
      if(item.managed||item.source.id===project.id&&!catalog.has(item.id))catalog.set(item.id,item)
    }
    return [...catalog.values()].sort((a,b)=>a.title.localeCompare(b.title,'de'))
  }
  useEffect(()=>{
    const controller=new AbortController()
    load(controller.signal).then(setApps).catch(cause=>{
      if(!controller.signal.aborted){setApps([]);setError(cause.message)}
    })
    return ()=>controller.abort()
  },[path,projects,teacher])
  async function mutate(action){
    setBusy(true);setError('')
    try{await action();setApps(await load());return true}
    catch(cause){setError(cause.message);return false}
    finally{setBusy(false)}
  }
  async function upload(event){
    event.preventDefault()
    const form=event.currentTarget
    const saved=await mutate(()=>api(path,{method:'POST',body:new FormData(form)}))
    if(saved)form.reset()
  }
  return <div className="form">
    {teacher&&view==='apps'&&!project.data.archived&&<form className="panel form" onSubmit={upload}>
      <label className="field"><span>Titel (optional)</span><input name="title" maxLength={160} disabled={busy}/></label>
      <label className="field"><span>HTML- oder ZIP-Datei</span><input name="file" type="file" accept=".html,.htm,.zip" required disabled={busy}/></label>
      <div className="actions"><button className="btn primary" disabled={busy}>Als Entwurf hochladen</button></div>
    </form>}
    {error&&<p className="error" role="alert">{error}</p>}
    {apps===null?<Spinner/>:apps.length===0?<Empty>Für dieses Projekt sind hier noch keine Apps verfügbar.</Empty>:
      <div className={teacher?'toolbox-grid':'project-tool-grid'}>{apps.map(item=>{
        const itemPath='/projects/'+item.source.id+'/apps/'+item.id
        const url='/api'+itemPath
        if(!teacher)return <ToolTile key={item.id} item={item} url={url} open={()=>setPreview({title:item.title,url:url+'/preview'})}/>
        const update=(visible,browser,share)=>mutate(()=>api(itemPath,{method:'PATCH',body:{visible,browser,share}}))
        function projectToggle(target){
          const home=target.id===item.source.id
          const enabled=home?!!item.visible:item.shares.includes(target.id)
          return <Field key={target.id} label={view==='projects'?'Für dieses Projekt freigeben':target.data.title} type="checkbox"
            value={enabled} disabled={busy||item.source.data.archived||target.data.archived&&!enabled}
            onChange={value=>home?update(value,!!item.browser):update(!!item.visible,!!item.browser,{projectId:target.id,enabled:value})}/>
        }
        return <article className="panel toolbox-card" key={item.id}>
          <h3>{item.title}</h3>
          <p>{item.kind.toUpperCase()} · {fileSize(item.size)}{teacher&&!item.managed?' · Für dieses Projekt freigegeben':''}</p>
          <div className="actions">
            {item.browser===1&&<button className="btn primary" onClick={()=>setPreview({title:item.title,url:url+'/preview'})}>Im Browser öffnen</button>}
            <a className="btn" href={url+'/download'}>Herunterladen</a>
          </div>
          {teacher&&item.managed&&(view==='projects'?projectToggle(project):<>
            {item.kind==='html'&&<Field label="Im Browser ausführbar" type="checkbox" value={item.browser} disabled={busy||item.source.data.archived} onChange={value=>update(!!item.visible,value)}/>}
            <fieldset>
              <legend>Freigabe für Projekte</legend>
              {projects.map(projectToggle)}
            </fieldset>
          </>)}
        </article>
      })}</div>}
    {preview&&<Modal title={preview.title} wide close={()=>setPreview(null)}>
      <iframe className="project-app-preview" title={preview.title} src={preview.url} sandbox="allow-scripts" referrerPolicy="no-referrer"/>
    </Modal>}
  </div>
}
