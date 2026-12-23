import { PushSettings } from './push-settings'
import React,{useEffect,useState} from 'react'
import { Archive, Copy, Download, Plus, Save, Trash2 } from 'lucide-react'
import { SensorCatalog } from './sensor-catalog'
import { normalizePresentation, profileLabels } from '../server/presentation.mjs'
import { api, Empty, Field, fileSize, Heading, IconButton, Modal, NewButton, Panel, roleNames, Spinner, useAsync } from './shared'

const authTitles = {login:'Anmelden', register:'Mit Einladung registrieren', request:'Passwort vergessen', confirm:'Neues Passwort setzen'}
const authButtons = {login:'Anmelden', register:'Konto erstellen', request:'Link anfordern', confirm:'Passwort speichern'}

export function Auth({onLogin,initialCode,passwordRecovery,resetToken,resetDone,closeReset}){
  const [mode,setMode]=useState(resetToken?'confirm':initialCode?'register':'login')
  const [d,set]=useState({code:initialCode,username:'',name:'',password:'',confirmation:'',email:''})
  const [requested,setRequested]=useState(false)
  const action=useAsync()
  const input=(key,label,type='text',props={})=><Field label={label} value={d[key]} type={type} onChange={v=>set({...d,[key]:v})} disabled={action.busy} required {...props}/>
  function changeMode(next){
    action.setError('')
    setRequested(false)
    set(current=>({...current,password:'',confirmation:''}))
    setMode(next)
  }
  async function submit(){
    if(mode==='request'){
      await api('/password-reset/request',{method:'POST',body:{email:d.email}})
      setRequested(true)
    }else if(mode==='confirm'){
      if(d.password!==d.confirmation)throw new Error('Die beiden Passwörter stimmen nicht überein.')
      await api('/password-reset/confirm',{method:'POST',body:{token:resetToken,password:d.password}})
      closeReset(true)
    }else{
      onLogin(await api('/'+mode,{method:'POST',body:d}))
    }
  }
  return <div className="auth-card"><div className="auth-caption"><div className="eyebrow"><span className="green-dot"/> Jugend forscht</div><h1>Dein Projekt.<br/>Euer Workspace.</h1><p>Organisiert eure Forschung gemeinsam – von der ersten Idee bis zur Präsentation.</p></div><div className="auth-form"><h2>{authTitles[mode]}</h2>
    {mode==='login'&&resetDone&&<p role="status">Dein Passwort wurde geändert. Melde dich mit dem neuen Passwort an.</p>}
    {requested?<p role="status">Wenn die Adresse zur Administration gehört, erhältst du einen Link per E-Mail. Der Link ist 30 Minuten gültig.</p>:<form className="form" onSubmit={e=>{e.preventDefault();action.run(submit)}}>
      {mode==='register'&&<>{input('code','Einladungscode')}{input('name','Anzeigename','text',{autoComplete:'nickname'})}</>}
      {['login','register'].includes(mode)&&input('username','Benutzername','text',{autoComplete:'username',autoCapitalize:'none',spellCheck:false})}
      {mode==='request'?input('email','Wiederherstellungs-E-Mail','email',{autoComplete:'email'}):input('password',mode==='confirm'?'Neues Passwort':'Passwort','password',{autoComplete:mode==='login'?'current-password':'new-password',minLength:mode==='login'?undefined:12})}
      {mode==='confirm'&&input('confirmation','Neues Passwort wiederholen','password',{autoComplete:'new-password',minLength:12})}
      {mode==='request'&&<p className="muted small">Die E-Mail-Wiederherstellung gilt für das Administrationskonto. Bei anderen Konten hilft die Administration.</p>}
      {action.error&&<div className="error" role="alert">{action.error}</div>}
      <button className="btn primary" disabled={action.busy}>{action.busy?'Bitte warten …':authButtons[mode]}</button>
    </form>}
    {mode==='login'&&passwordRecovery&&<button className="text-button auth-switch" disabled={action.busy} onClick={()=>changeMode('request')}>Passwort vergessen?</button>}
    <button className="text-button auth-switch" disabled={action.busy} onClick={()=>mode==='confirm'?closeReset(false):changeMode(mode==='login'?'register':'login')}>{mode==='login'?'Ich habe einen Einladungscode':mode==='register'?'Ich habe bereits ein Konto':'Zur Anmeldung'}</button>
  </div></div>
}
export function ProjectForm({project,close,complete,mode}){
  const [d,set]=useState(project?{...project.data,version:project.version}:{title:'',shortTitle:'',year:new Date().getFullYear()+1,field:'',grade:'',goal:'',structure:true,template:'',presentation:normalizePresentation()})
  const [templates,setTemplates]=useState([])
  const action=useAsync()
  useEffect(()=>{if(!project)api('/templates').then(setTemplates).catch(e=>action.setError(e.message))},[project])
  const change=(key,v)=>set(old=>({...old,[key]:v}))
  const field=(k,l,type='text',props={})=><Field label={l} value={d[k]} onChange={v=>change(k,v)} type={type} disabled={action.busy} {...props}/>
  return <Modal title={mode==='columns'?'Kanban-Spalten bearbeiten':project?'Projekt bearbeiten':'Projekt erstellen'} close={close}>
    <form className="form" onSubmit={e=>{e.preventDefault();action.run(async()=>{const result=await api('/projects'+(project?'/'+project.id:'')+(mode==='columns'?'/columns':''),{method:project?'PUT':'POST',body:mode==='columns'?{columns:d.columns,version:d.version}:d});await complete(result.id);close()})}}>
      {mode==='columns'?<>
        {d.columns.map((column,i)=><div className="row" key={column.id}><Field label={'Spalte '+(i+1)} value={column.label} required onChange={v=>change('columns',d.columns.map(c=>c.id===column.id?{...c,label:v}:c))}/>{!['open','done'].includes(column.id)&&<IconButton icon={Trash2} label="Spalte löschen" onClick={()=>change('columns',d.columns.filter(c=>c.id!==column.id))}/>}</div>)}
        <button type="button" className="btn" onClick={()=>change('columns',[...d.columns,{id:crypto.randomUUID(),label:'Neue Spalte'}])}><Plus size={16}/> Spalte hinzufügen</button>
      </>:<>
        {field('title','Projekttitel','text',{required:true,maxLength:300})}{field('shortTitle','Kurztitel')}
        <div className="form-grid">{field('field','Fachgebiet')}{field('year','Projektjahr','number',{required:true,min:2000,max:2200})}{field('grade','Jahrgangsstufe')}</div>
        {field('goal','Forschungsziel','textarea',{rows:4})}
        {!project&&<><Field label="Klassenstufen-Vorlage" value={d.presentation?.profile||'advanced'} options={Object.entries(profileLabels)} onChange={profile=>change('presentation',normalizePresentation({profile}))} disabled={action.busy}/>{field('template','Projektvorlage','text',{options:[['','Eigene Projektstruktur'],...templates.map(t=>[t.id,t.name])]})}{!d.template&&field('structure','Jugend-forscht-Projektphasen übernehmen','checkbox')}</>}
      </>}
      {action.error&&<p className="error" role="alert">{action.error}</p>}
      <div className="form-footer"><button className="btn primary" disabled={action.busy}><Save size={16}/> Speichern</button></div>
    </form>
  </Modal>
}
export function ProjectMenu({project,close,complete,edit,notify,transfer}){
  const [name,setName]=useState(''),[tab,setTab]=useState(''),[structureOnly,setStructureOnly]=useState(false)
  const a=useAsync(), path='/projects/'+project.id
  function mutate(fn){a.run(async()=>{const result=await fn();await complete(result?.id);close()})}
  return <Modal title="Projektaktionen" close={close}><div className="form">
    <button className="btn" onClick={edit}>Projektangaben bearbeiten</button>
    <button className="btn" onClick={()=>setTab(tab==='copy'?'':'copy')}><Copy size={16}/> Projekt duplizieren</button>
    <button className="btn" onClick={()=>setTab(tab==='template'?'':'template')}><Save size={16}/> Als Vorlage speichern</button>
    {tab&&<form className="form" onSubmit={e=>{e.preventDefault();mutate(async()=>{const result=await api(path+'/'+tab,{method:'POST',body:tab==='copy'?{title:name,structureOnly}:{name}});if(tab==='template')notify('Vorlage gespeichert.');return result})}}><Field label={tab==='copy'?'Titel für die Kopie':'Name der Vorlage'} value={name} onChange={setName} required/>{tab==='copy'&&<Field label="Nur Planungsstruktur übernehmen" type="checkbox" value={structureOnly} onChange={setStructureOnly}/>}<button className="btn primary" disabled={a.busy}>Speichern</button></form>}
    <button className="btn" onClick={()=>{if(project.data.archived||window.confirm('Projekt archivieren und für Bearbeitung sperren?'))mutate(()=>api(path,{method:'PUT',body:{...project.data,version:project.version,archived:!project.data.archived}}))}}><Archive size={16}/>{project.data.archived?'Archivierung aufheben':'Projekt archivieren'}</button>
    {transfer&&<button className="btn" onClick={transfer}>Planung importieren und exportieren</button>}
    <a className="btn" href={'/api'+path+'/export'}><Download size={16}/> Projektdaten als ZIP exportieren</a>
    {a.error&&<p className="error" role="alert">{a.error}</p>}
  </div></Modal>
}
export function Join({close,initialCode,complete}){
  const [code,setCode]=useState(initialCode||'')
  const a=useAsync()
  return <Modal title="Projekt beitreten" close={close}><form className="form" onSubmit={e=>{e.preventDefault();a.run(async()=>{const r=await api('/join',{method:'POST',body:{code}});await complete(r.id);close()})}}><Field label="Einladungscode" required value={code} onChange={setCode}/>{a.error&&<p className="error">{a.error}</p>}<button className="btn primary" disabled={a.busy}>Beitreten</button></form></Modal>
}
export function Account({user,close,logout,removed}){
  const [d,set]=useState({current:'',password:''}),[mode,setMode]=useState('')
  const a=useAsync()
  return <Modal title="Mein Konto" close={close}><div className="form"><p>{user.name} · {roleNames[user.role]}</p><PushSettings/><button className="btn" onClick={()=>setMode('password')}>Passwort ändern</button><a href="/api/me/export" className="btn"><Download size={16}/> Meine Daten exportieren</a>{user.role!=='admin'&&<button className="btn danger" onClick={()=>setMode('delete')}>Konto löschen</button>}
    {mode&&<form className="form" onSubmit={e=>{e.preventDefault();a.run(async()=>{if(mode==='delete'){await api('/me',{method:'DELETE',body:{password:d.current}});removed()}else{await api('/me/password',{method:'PUT',body:d});close()}})}}><Field label="Aktuelles Passwort" type="password" value={d.current} onChange={v=>set({...d,current:v})} required/>{mode==='password'&&<Field label="Neues Passwort" type="password" minLength={12} value={d.password} onChange={v=>set({...d,password:v})} required/>}<button className={'btn '+(mode==='delete'?'danger':'primary')} disabled={a.busy}>{mode==='delete'?'Konto dauerhaft löschen':'Passwort speichern'}</button></form>}
    {a.error&&<p className="error" role="alert">{a.error}</p>}
    <button className="btn" onClick={()=>a.run(logout)}>Abmelden</button></div>
  </Modal>
}
export function Admin({user,notify}){
  const [d,set]=useState(),[edit,setEdit]=useState(null),[limit,setLimit]=useState(20),[catalog,setCatalog]=useState(false)
  const a=useAsync()
  async function load(){const r=await api('/admin');set(r);setLimit(r.uploadMB)}
  useEffect(()=>{a.run(load)},[])
  const mutate=fn=>a.run(async()=>{await fn();await load()})
  return <><Heading title="Administration" subtitle="Konten, Systemeinstellungen und Sicherungen." actions={<><button className="btn" onClick={()=>setCatalog(true)}>Sensorbibliothek</button><NewButton onClick={()=>setEdit({username:'',name:'',role:'teacher',enabled:true,password:''})}>Konto</NewButton></>}/>
  {catalog&&<SensorCatalog close={()=>setCatalog(false)}/>}
  {a.error&&<p className="error">{a.error}</p>}
  {d?<div className="dash-grid"><Panel title="Benutzerkonten">{d.users.map(u=><div className="team-member" key={u.id}><div><b>{u.name}</b><small>{u.username} · {roleNames[u.role]} · {u.enabled?'aktiv':'gesperrt'}</small></div><button className="btn" onClick={()=>setEdit({...u,enabled:!!u.enabled,password:''})}>Bearbeiten</button></div>)}</Panel>
  <div className="stack"><Panel title="Systemstatus"><p>{fileSize(d.bytes)} Datenbankgröße · {d.uptime} s Laufzeit</p><form className="form" onSubmit={e=>{e.preventDefault();mutate(()=>api('/admin/settings',{method:'PUT',body:{uploadMB:limit}}))}}><Field label="Uploadlimit pro Datei (MB)" type="number" min={1} max={80} value={limit} onChange={setLimit}/><button className="btn" disabled={a.busy}>Übernehmen</button></form></Panel>
  <Panel title="Sicherungen" action={<button className="btn" disabled={a.busy} onClick={()=>mutate(async()=>{await api('/admin/backup',{method:'POST',body:{}});notify('Sicherung erstellt.')})}>Jetzt erstellen</button>}>{d.backups.length?d.backups.map(name=><a className="backup-link" key={name} href={'/api/admin/backup/'+encodeURIComponent(name)}><Download size={15}/>{name}</a>):<Empty>Keine Sicherungen vorhanden.</Empty>}</Panel></div></div>:!a.error&&<Spinner/>}
  {edit&&<Modal title={edit.id?'Konto bearbeiten':'Konto freischalten'} close={()=>setEdit(null)}><form className="form" onSubmit={e=>{e.preventDefault();mutate(async()=>{await api('/admin/users'+(edit.id?'/'+edit.id:''),{method:edit.id?'PUT':'POST',body:edit});setEdit(null)})}}>
    {!edit.id&&<><Field label="Benutzername" value={edit.username} onChange={v=>setEdit({...edit,username:v})} required/><Field label="Anzeigename" value={edit.name} onChange={v=>setEdit({...edit,name:v})} required/></>}
    <Field label="Rolle" value={edit.role} onChange={v=>setEdit({...edit,role:v})} options={Object.entries(roleNames)} disabled={edit.id===user.id}/>
    <Field label={edit.id?'Neues Passwort (optional)':'Startpasswort'} type="password" minLength={12} value={edit.password} onChange={v=>setEdit({...edit,password:v})} required={!edit.id}/>
    {edit.id&&<Field label="Konto aktiv" type="checkbox" value={edit.enabled} onChange={v=>setEdit({...edit,enabled:v})} disabled={edit.id===user.id}/>}
    {a.error&&<p className="error">{a.error}</p>}
    <div className="form-footer">{edit.id&&edit.id!==user.id&&<button type="button" className="btn danger" onClick={()=>{if(window.confirm(edit.name+' endgültig löschen?'))mutate(async()=>{await api('/admin/users/'+edit.id,{method:'DELETE'});setEdit(null)})}}>Löschen</button>}<button className="btn primary" disabled={a.busy}>Speichern</button></div>
  </form></Modal>}
  </>
}
