import React,{useEffect,useState} from 'react'
import { GitBranch, History } from 'lucide-react'
import { api,clock,Empty,Field,Heading,Panel,typeNames,useAsync } from './shared'

export function ProjectVersions({view,user,notify}){
  const [versions,setVersions]=useState([])
  const [message,setMessage]=useState('')
  const [comparison,setComparison]=useState(null)
  const [key,setKey]=useState(null)
  const edits=useAsync(), access=useAsync()
  const path='/projects/'+view.project.id
  const url=location.origin+'/git/'+view.project.id
  async function reload(){setVersions(await api(path+'/checkpoints'))}
  const lastCheckpoint=view.activity.find(item=>item.action==='gesichert')?.seq
  useEffect(()=>{edits.run(reload)},[path,lastCheckpoint])
  return <>
    <Heading title="Versionen" subtitle="Gesicherte Stände des gesamten Workspace mit Forschungsbericht, Code und Dateien."/>
    <div className="dash-grid">
      <Panel title="Projektstände" icon={History}>
        {!view.project.data.archived&&user.role!=='student'&&<form className="form" onSubmit={event=>{event.preventDefault();edits.run(async()=>{
          await api(path+'/checkpoints',{method:'POST',body:{message}})
          setMessage('')
          await reload()
          notify('Projektstand gespeichert.')
        })}}>
          <Field label="Beschreibung des Projektstands" value={message} onChange={setMessage} maxLength={160} required placeholder="z. B. Versuchsplan vor der ersten Messung"/>
          <button className="btn primary" disabled={edits.busy||!message.trim()}>Projektstand sichern</button>
        </form>}
        {versions.length===0&&<Empty>Es gibt noch keinen gesicherten Projektstand.</Empty>}
        {versions.map(version=><div className="comment" key={version.id}>
          <b>{version.message}</b><p className="muted small">{version.name||'Entferntes Konto'} · {clock(version.created)}</p>
          <button className="btn" disabled={edits.busy} onClick={()=>edits.run(async()=>{
            setComparison(comparison?.id===version.id?null:{id:version.id,items:await api(path+'/checkpoints/'+version.id)})
          })}>{comparison?.id===version.id?'Änderungen schließen':'Änderungen anzeigen'}</button>
          {comparison?.id===version.id&&<ul className="version-differences">{comparison.items.map((item,index)=><li key={index}>{item.change} · {typeNames[item.type]} · {item.title}</li>)}</ul>}
        </div>)}
        {edits.error&&<p role="alert" className="error">{edits.error}</p>}
      </Panel>
      <Panel title="Git-Lesezugriff" icon={GitBranch}>
        <div className="form">
          <p className="muted">Rufe gespeicherte Projektstände über Git ab. Code-Dateien liegen unter code/, der Forschungsbericht als Markdown im Hauptordner. Änderungen erfasst du in JuFo.</p>
          <pre className="version-data">git clone {url}</pre>
          <p className="muted small">Benutzername: <code>jufo</code>. Verwende den persönlichen Zugriffsschlüssel als Passwort.</p>
          <div className="actions">
            <button className="btn" disabled={access.busy||versions.length===0} onClick={()=>access.run(async()=>{
              setKey(await api(path+'/git-key',{method:'POST',body:{}}))
            })}>Git-Zugriffsschlüssel erstellen</button>
            <button className="btn" disabled={access.busy} onClick={()=>access.run(async()=>{
              await api(path+'/git-key',{method:'DELETE'})
              setKey(null)
              notify('Git-Zugriffsschlüssel widerrufen.')
            })}>Schlüssel widerrufen</button>
          </div>
          {key&&<>
            <Field label="Git-Zugriffsschlüssel" value={key.token} onChange={()=>{}} readOnly />
            <p className="muted small">Gültig bis {clock(key.expires)}. Kopiere ihn jetzt. Ein neuer Schlüssel ersetzt den bisherigen.</p>
          </>}
          {access.error&&<p role="alert" className="error">{access.error}</p>}
        </div>
      </Panel>
    </div>
  </>
}
