import React,{useState} from 'react'
import { History } from 'lucide-react'
import { api,clock,useAsync } from './shared'

export function RecordHistory({project,record,onRestore}){
  const [versions,setVersions]=useState(null)
  const [inspect,setInspect]=useState(null)
  const [more,setMore]=useState(false)
  const action=useAsync()
  const path='/projects/'+project.id+'/records/'+record.id
  async function load(before){
    const batch=await api(path+'/versions'+(before?'?before='+before:''))
    setVersions(previous=>[...(before?previous:[]),...batch.slice(0,50)])
    setMore(batch.length>50)
  }
  return <section className="editor-section form">
    <button type="button" className="btn" disabled={action.busy} onClick={()=>action.run(async()=>{
      setInspect(null)
      if(versions)setVersions(null)
      else await load()
    })}><History size={16}/> Versionsverlauf</button>
    {versions?.length===0&&<p className="muted">Noch keine ältere Version vorhanden.</p>}
    {versions?.map(version=><div className="comment" key={version.version}>
      <button className="text-button" type="button" disabled={action.busy} onClick={()=>action.run(async()=>setInspect(inspect?.version===version.version?null:{version:version.version,data:await api(path+'/versions/'+version.version)}))}>Version {version.version} · {version.name||'Entferntes Konto'} · {clock(version.updated)}</button>
      {inspect?.version===version.version&&<>
        <pre className="version-data">{JSON.stringify(inspect.data,null,2)}</pre>
        {onRestore&&!project.data.archived&&<button type="button" className="btn" disabled={action.busy} onClick={()=>{
          if(!window.confirm('Diese Version als neuen Bearbeitungsstand übernehmen?'))return
          action.run(async()=>{
            await api(path+'/restore',{method:'POST',body:{version:record.version,revision:version.version}})
            await onRestore()
          })
        }}>Version wiederherstellen</button>}
      </>}
    </div>)}
    {versions&&more&&<button type="button" className="btn" disabled={action.busy} onClick={()=>action.run(()=>load(versions.at(-1).version))}>Ältere Versionen laden</button>}
    {action.error&&<p role="alert" className="error">{action.error}</p>}
  </section>
}
