import { skyColumns } from './measurement-fields'
import React,{useState} from 'react'
import { BookOpen, ChevronRight, ClipboardList, Download, ExternalLink, File, FlaskConical, Folder, Link2, MessageSquare, NotebookPen, Upload, Users } from 'lucide-react'
import { api, Avatar, Empty, Field, Heading, Modal, NewButton, Panel, clock, download, fileSize, inOrder, pretty, roleNames, safeUrl, typeNames, useAsync } from './shared'
import { asMarkdown, Blocks, fileUrl } from './editor'
import { exportReport } from './report-export'


const collections={
  journal:['Forschungstagebuch','Chronologische Notizen aus der Projektarbeit.',BookOpen],
  experiment:['Experimente','Versuche planen, durchführen und auswerten.',FlaskConical],
  onenote:['OneNote','Verknüpfte Notizbücher, Abschnitte und Seiten.',NotebookPen],
  report:['Forschungsbericht','Gliederung und Entwürfe für eure schriftliche Arbeit.',ClipboardList]
}
export const citation=({data:d})=>[d.author,d.published?.slice(0,4),d.title,d.url,d.accessed?'Abruf: '+pretty(d.accessed,{day:'numeric',month:'long',year:'numeric'}):''].filter(Boolean).join('. ')
export function Collection({type,view,edit,allowedRecord=()=>true}){
  const [search,setSearch]=useState(''),[exportError,setExportError]=useState('')
  const [title,subtitle,Icon]=collections[type]
  const {records,members,project}=view
  const archived=project.data.archived
  const rows=records.filter(r=>r.type===type).sort(type==='journal'?(a,b)=>((b.data.date||b.created)+(b.data.time||'')).localeCompare((a.data.date||a.created)+(a.data.time||'')):type==='report'?(a,b)=>a.data.position-b.data.position:inOrder('title'))
  const visible=rows.filter(r=>JSON.stringify(r.data).toLowerCase().includes(search.toLowerCase()))
  const sources=records.filter(r=>r.type==='source').sort(inOrder('title'))
  function exportText(){
    const text=['# '+(type==='report'?project.data.title:'Forschungstagebuch'),...rows.map(r=>'## '+r.data.title+'\n\n'+(r.type==='journal'?[r.data.date,r.data.time,members.find(m=>m.id===r.author)?.name].filter(Boolean).join(' · ')+'\n\n':'')+asMarkdown(r.data)+(r.data.links?.length?'\n\nVerknüpfte Inhalte: '+r.data.links.map(id=>records.find(x=>x.id===id)?.data.title).filter(Boolean).join(', '):'')),...(type==='report'&&sources.length?['## Quellenverzeichnis (Projektquellen)',...sources.map(r=>'- '+citation(r))]:[])]
    download(title+'.md',text.join('\n\n'))
  }
  function saveReport(format){
    setExportError('')
    const lines=[{tag:'h1',text:project.data.title},...rows.flatMap(record=>[
      {tag:'h2',text:record.data.title},
      ...(record.data.blocks||[]).flatMap(block=>[
        ...(block.type&&block.type!=='Text'?[{tag:'h3',text:block.type}]:[]),
        ...(block.text?[{tag:'p',text:block.text}]:[]),
        ...(block.file?[{tag:'p',text:'Anhang: '+(records.find(item=>item.id===block.file)?.data.title||'Datei')}]:[])
      ])
    ])]
    if(sources.length)lines.push({tag:'h2',text:'Quellenverzeichnis'},...sources.map(source=>({tag:'p',text:citation(source)})))
    try{exportReport(format,project.data.title,lines)}catch(error){setExportError(error.message)}
  }
  return <><Heading title={title} subtitle={subtitle} actions={<>{type==='journal'?<a className="btn" href={'/api/projects/'+project.id+'/journal-export'}><Download size={16}/> Export</a>:type==='report'&&<details><summary>Bericht exportieren</summary><div className="actions">
      <button className="btn" type="button" onClick={()=>saveReport('docx')}>Word</button>
      <button className="btn" type="button" onClick={()=>saveReport('pdf')}>PDF drucken</button>
      <button className="btn" type="button" onClick={()=>saveReport('html')}>HTML</button>
      <button className="btn" type="button" onClick={exportText}>Markdown</button>
    </div></details>}<NewButton disabled={archived} onClick={()=>edit(type)}>{typeNames[type]}</NewButton></>}/>
    {exportError&&<p className="error" role="alert">{exportError}</p>}
    {type==='onenote'&&<p className="message"><Link2 size={17}/> Füge einen Freigabelink aus OneNote ein. Die Berechtigungen zum Öffnen werden in Microsoft 365 verwaltet.</p>}
    {type==='report'&&!archived&&allowedRecord('task')&&<button className="btn section-action" onClick={()=>edit('task',null,{title:'Präsentation für den Wettbewerb vorbereiten',checklist:[{text:'Ergebnisse für die Präsentation auswählen',done:false},{text:'Folien oder Poster vorbereiten',done:false},{text:'Probevortrag halten',done:false}]})}>Wettbewerbscheckliste anlegen</button>}
    <div className="toolbar"><Field label={title+' durchsuchen'} type="search" value={search} onChange={setSearch} placeholder="Suchen …"/></div>
    {visible.length?<div className={type==='journal'||type==='report'?'stack':'collection-grid'}>{visible.map(r=>{
      const d=r.data,href=safeUrl(d.url)
      const linked=records.filter(x=>allowedRecord(x.type)&&(d.links?.includes(x.id)||x.data.links?.includes(r.id)))
      return <Panel key={r.id} title={d.title} icon={Icon} action={<button className="btn" onClick={()=>edit(type,r)}>{archived?'Ansehen':'Bearbeiten'}</button>}>
        {type==='journal'&&<div className="muted small">{pretty(d.date||r.created,{day:'numeric',month:'long',year:'numeric'})}{d.time?' · '+d.time+' Uhr':''} · {members.find(m=>m.id===r.author)?.name||'Entferntes Konto'}</div>}
        {['journal','report'].includes(type)&&<Blocks blocks={d.blocks} pid={project.id} records={records}/>}
        {type==='experiment'&&<><p>{d.question||d.hypothesis||'Forschungsfrage ergänzen'}</p>{d.series&&<p className="muted small">{d.series.split('\n').filter(Boolean).length} Versuchsreihen</p>}{!archived&&<button className="btn" onClick={()=>edit('experiment',null,{...d,title:d.title+' (Kopie)'})}>Als Vorlage duplizieren</button>}</>}
        {type==='experiment'&&!archived&&allowedRecord('dataset')&&<div className="actions link-row">
          <button className="btn" onClick={()=>edit('dataset',null,{title:('Messreihe · '+d.title).slice(0,240),links:[r.id],mode:'Messaufbau'})}>Messung vorbereiten</button>
          <button className="btn" onClick={()=>edit('dataset',null,{title:('Himmelshelligkeit · '+d.title).slice(0,240),links:[r.id],columns:skyColumns,rows:[],mode:'Messaufbau'})}>Vorlage Himmelshelligkeit</button>
        </div>}
        {type==='onenote'&&<><div className="badge">{d.kind}</div>{d.description&&<p>{d.description}</p>}</>}
        {href&&<div className="actions link-row"><a className="btn" href={href} target="_blank" rel="noreferrer">Öffnen <ExternalLink size={14}/></a></div>}
        {linked.length>0&&<div className="actions link-row">{linked.map(item=><button className="badge" key={item.id} onClick={()=>edit(item.type,item)}>{typeNames[item.type]} · {item.data.title}</button>)}</div>}
      </Panel>
    })}</div>:<Empty icon={Icon}>{search?'Keine Einträge zur Suche gefunden.':'Hier erscheinen die Einträge eures Projekts.'}</Empty>}
  </>
}
export function Files({view,edit,upload,notify,canSql}){
  const [folder,setFolder]=useState(''),[search,setSearch]=useState(''),[filter,setFilter]=useState('Alle'),[preview,setPreview]=useState(null),[sending,setSending]=useState(false)
  const {project,records,uploadMB}=view
  const archived=project.data.archived
  const dir=records.find(r=>r.type==='folder'&&r.id===folder)
  const breadcrumbs=[]
  for(let parent=dir;parent&&!breadcrumbs.some(r=>r.id===parent.id);parent=records.find(r=>r.id===parent.data.folder))breadcrumbs.unshift(parent)
  const rows=records.filter(r=>['file','folder'].includes(r.type)&&(search||r.data.folder===(dir?.id||'')||!dir&&!r.data.folder)&&r.data.title.toLowerCase().includes(search.toLowerCase())&&(filter==='Alle'||filter==='Ordner'&&r.type==='folder'||filter==='Bilder'&&r.data.mime?.startsWith('image/')||filter==='Dateien'&&r.type==='file')).sort((a,b)=>(a.type==='folder'?0:1)-(b.type==='folder'?0:1)||a.data.title.localeCompare(b.data.title))
  async function handleUpload(files){setSending(true);try{for(const file of files)await upload(file,dir?.id||'');notify('Dateien gespeichert.')}catch(e){notify(e.message,true)}finally{setSending(false)}}
  return <><Heading title="Dateien" subtitle={'Projektdateien und Rohdaten · Uploadlimit '+uploadMB+' MB pro Datei'} actions={<><button className="btn" disabled={archived} onClick={()=>edit('folder',null,{folder:dir?.id||''})}><Folder size={16}/> Ordner</button><label className={'btn primary upload-label '+(archived?'disabled':'')}><Upload size={16}/>{sending?'Lädt hoch …':'Hochladen'}<input type="file" multiple disabled={archived||sending} onChange={e=>{if(e.target.files.length)handleUpload(Array.from(e.target.files));e.target.value=''}}/></label></>}/>
    <div className="toolbar"><div className="actions breadcrumbs"><button className="text-button" onClick={()=>setFolder('')}>Projektdateien</button>{breadcrumbs.map(r=><React.Fragment key={r.id}><ChevronRight size={15}/><button className="text-button" onClick={()=>setFolder(r.id)}>{r.data.title}</button></React.Fragment>)}</div><div className="actions"><Field label="Dateisuche" type="search" placeholder="Dateien suchen …" value={search} onChange={setSearch}/><Field label="Dateityp" value={filter} onChange={setFilter} options={['Alle','Ordner','Bilder','Dateien']}/></div></div>
    <div className="panel">{rows.length?rows.map(r=><div className="file-row" key={r.id}>{r.type==='folder'?<Folder size={21}/>:<File size={21}/>}<div><button className="text-button" onClick={()=>r.type==='folder'?(setFolder(r.id),setSearch('')):setPreview(r)}>{r.data.title}</button><small className="muted">{r.type==='folder'?'Ordner':fileSize(r.data.size)}</small></div><div className="actions">{canSql&&r.type==='file'&&r.data.mime==='application/vnd.sqlite3'&&<a className="btn" href={'#'+project.id+'/sql/'+r.id}>In SQL öffnen</a>}{r.type==='file'&&<a className="btn" aria-label={r.data.title+' herunterladen'} href={fileUrl(project.id,r.id)}><Download size={16}/></a>}{!archived&&<button className="btn" onClick={()=>edit(r.type,r)}>Verwalten</button>}</div></div>):<Empty>Keine passenden Dateien oder Ordner vorhanden.</Empty>}</div>
    {preview&&<Modal module="files" title={preview.data.title} close={()=>setPreview(null)} wide>{preview.data.mime?.startsWith('image/')?<img className="block-image" src={fileUrl(project.id,preview.id,true)} alt={preview.data.title}/>:preview.data.mime==='application/pdf'?<a className="btn" href={fileUrl(project.id,preview.id,true)} target="_blank" rel="noreferrer">PDF im Browser ansehen <ExternalLink size={15}/></a>:<p className="muted">Diese Datei kannst du herunterladen und lokal öffnen.</p>}<a className="btn primary" href={fileUrl(project.id,preview.id)}><Download size={16}/> Herunterladen</a></Modal>}
  </>
}
export function Team({view,user,edit,refresh,create,notify}){
  const [invite,setInvite]=useState(null),[role,setRole]=useState('student'),[text,setText]=useState('')
  const {project,members,records}=view
  const busy=useAsync()
  const allowed=user.role!=='student'&&!project.data.archived
  const path='/projects/'+project.id
  const messages=records.filter(r=>r.type==='message').toReversed()
  return <><Heading title="Team" subtitle="Mitglieder, Einladungen und Projektnachrichten."/>
    <div className="dash-grid"><Panel title="Projektmitglieder" icon={Users}>
      {members.map(m=><div className="team-member" key={m.id}><Avatar name={m.name}/><div><b>{m.name}</b><small>{roleNames[m.role]}</small></div>{allowed&&m.id!==user.id&&<button className="btn danger" onClick={()=>{if(window.confirm(m.name+' aus dem Projekt entfernen?'))busy.run(async()=>{await api(path+'/members/'+m.id,{method:'DELETE'});await refresh()})}}>Entfernen</button>}</div>)}
      {allowed&&<div className="form invite"><Field label="Einladung für" value={role} onChange={setRole} options={[[ 'student','Schülerinnen und Schüler'],['teacher','Betreuende Lehrkraft']]}/><button className="btn primary" disabled={busy.busy} onClick={()=>busy.run(async()=>setInvite(await api(path+'/invites',{method:'POST',body:{role}})))}>Einladung erstellen</button>
        {invite&&<><Field label="Einladungscode" value={invite.code} readOnly onChange={()=>{}}/><Field label="Einladungslink" value={location.origin+'/?einladung='+invite.code} readOnly onChange={()=>{}}/><div className="actions"><button className="btn" onClick={()=>busy.run(async()=>{await navigator.clipboard.writeText(location.origin+'/?einladung='+invite.code);notify('Einladungslink kopiert.')})}>Link kopieren</button><small className="muted">Gültig bis {clock(invite.expires)}</small></div></>}
        <button className="btn danger" onClick={()=>{if(window.confirm('Alle aktuellen Einladungscodes widerrufen?'))busy.run(async()=>{await api(path+'/invites',{method:'DELETE',body:{}});setInvite(null);notify('Einladungen widerrufen.')})}}>Einladungen widerrufen</button>
      </div>}{busy.error&&<p className="error" role="alert">{busy.error}</p>}
    </Panel><Panel title="Projektnachrichten" icon={MessageSquare}>
      {!project.data.archived&&<form className="form" onSubmit={e=>{e.preventDefault();busy.run(async()=>{await create('message',{title:text.slice(0,80),body:text});setText('')})}}><Field label="Nachricht" type="textarea" value={text} onChange={setText} placeholder="Nachricht schreiben · @Name für eine Erwähnung" required/><button className="btn" disabled={busy.busy}>Senden</button></form>}
      {messages.length?messages.map(r=><div className="comment" key={r.id}><div className="row spread"><b>{members.find(m=>m.id===r.author)?.name||'Entferntes Konto'}</b><small className="muted">{clock(r.created)}</small></div><p>{r.data.body}</p>{(r.author===user.id||user.role!=='student')&&<button className="text-button small" onClick={()=>edit('message',r)}>Bearbeiten</button>}</div>):<Empty>Es gibt noch keine Nachrichten.</Empty>}
    </Panel></div>
  </>
}
