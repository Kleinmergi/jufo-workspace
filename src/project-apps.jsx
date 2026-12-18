import React,{useEffect,useState} from 'react'
import { api, Empty, Field, fileSize, Heading, Modal, Spinner } from './shared'

export default function ProjectApps({projects,user}){
  const [selected,setSelected]=useState('')
  const project=projects.find(item=>item.id===selected)||projects[0]
  return <>
    <Heading title="Schüler-Apps" subtitle="Entwickelte Apps aus deinen Jugend-forscht-Projekten."/>
    {project?<div className="form">
      <Field label="Projekt" options={projects.map(item=>[item.id,item.data.title])} value={project.id} onChange={setSelected}/>
      <AppList key={project.id} project={project} projects={projects} manage={user.role!=='student'&&!project.data.archived}/>
    </div>:<Empty>Du bist noch keinem Projekt zugeordnet.</Empty>}
  </>
}

function AppList({project,projects,manage}){
  const path='/projects/'+project.id+'/apps'
  const [apps,setApps]=useState(null), [preview,setPreview]=useState(null)
  const [busy,setBusy]=useState(false), [error,setError]=useState('')
  useEffect(()=>{
    const controller=new AbortController()
    api(path,{signal:controller.signal}).then(setApps).catch(cause=>{
      if(!controller.signal.aborted){setApps([]);setError(cause.message)}
    })
    return ()=>controller.abort()
  },[path])
  async function mutate(action){
    setBusy(true);setError('')
    try{await action();setApps(await api(path));return true}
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
    {manage&&<form className="panel form" onSubmit={upload}>
      <label className="field"><span>Titel (optional)</span><input name="title" maxLength={160} disabled={busy}/></label>
      <label className="field"><span>HTML- oder ZIP-Datei</span><input name="file" type="file" accept=".html,.htm,.zip" required disabled={busy}/></label>
      <div className="actions"><button className="btn primary" disabled={busy}>Als Entwurf hochladen</button></div>
    </form>}
    {error&&<p className="error" role="alert">{error}</p>}
    {apps===null?<Spinner/>:apps.length===0?<Empty>Für dieses Projekt sind hier noch keine Apps verfügbar.</Empty>:
      <div className="toolbox-grid">{apps.map(item=>{
        const url='/api'+path+'/'+item.id
        const update=(visible,browser,share)=>mutate(()=>api(path+'/'+item.id,{method:'PATCH',body:{visible,browser,share}}))
        return <article className="panel toolbox-card" key={item.id}>
          <h3>{item.title}</h3>
          <p>{item.kind.toUpperCase()} · {fileSize(item.size)}{manage?(item.managed?(item.visible?' · In diesem Projekt freigegeben':' · In diesem Projekt ausgeblendet'):' · Aus anderem Projekt freigegeben'):''}</p>
          <div className="actions">
            {item.browser===1&&<button className="btn primary" onClick={()=>setPreview({title:item.title,url:url+'/preview'})}>Im Browser öffnen</button>}
            <a className="btn" href={url+'/download'}>Herunterladen</a>
          </div>
          {manage&&item.managed&&<>
            <Field label="Für Schüler dieses Projekts freigeben" type="checkbox" value={item.visible} disabled={busy} onChange={value=>update(value,!!item.browser)}/>
            {item.kind==='html'&&<Field label="Im Browser ausführbar" type="checkbox" value={item.browser} disabled={busy} onChange={value=>update(!!item.visible,value)}/>}
            {projects.some(target=>target.id!==project.id)&&<details>
              <summary>Weitere Projekte auswählen</summary>
              {projects.filter(target=>target.id!==project.id).map(target=><Field key={target.id} label={target.data.title} type="checkbox"
                value={item.shares.includes(target.id)} disabled={busy||target.data.archived&&!item.shares.includes(target.id)}
                onChange={enabled=>update(!!item.visible,!!item.browser,{projectId:target.id,enabled})}/>)}
            </details>}
          </>}
        </article>
      })}</div>}
    {preview&&<Modal title={preview.title} wide close={()=>setPreview(null)}>
      <iframe className="project-app-preview" title={preview.title} src={preview.url} sandbox="allow-scripts" referrerPolicy="no-referrer"/>
    </Modal>}
  </div>
}
