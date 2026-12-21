import './toolbox.css'
import { measurementColumns } from './measurement-import.mjs'
import { captureToolThumbnail, prepareToolThumbnail } from './tool-thumbnail'
import { Archive, ArrowUpRight, Download, Link, Maximize, Minimize, Wrench, X } from 'lucide-react'
import React,{useEffect,useRef,useState} from 'react'
import { api, Empty, Field, fileSize, Heading, IconButton, Spinner } from './shared'

export default function ProjectApps({projects,user,fixedProject,back,dataSources=[],importResult}){
  const [selected,setSelected]=useState(''), [view,setView]=useState('apps')
  const teacher=!fixedProject&&user.role!=='student'
  const project=fixedProject||projects.find(item=>item.id===selected)||projects[0]
  return <>
    <Heading title="Tools" icon={Wrench} subtitle={fixedProject?.data.title||'Entwickelte Apps aus deinen Jugend-forscht-Projekten.'}
      actions={back&&<button type="button" className="btn" onClick={back}>Zur Projektübersicht</button>}/>
    <details className="panel">
      <summary>Eigene HTML-Tools bauen</summary>
      <ol>
        <li>Vorlage herunterladen und im Browser mit den Beispieldaten ausprobieren.</li>
        <li>Die HTML-Datei im Texteditor öffnen und die Funktion <code>showData</code> anpassen.</li>
        <li>{teacher?'Lade das fertige HTML hier hoch und gib es für das Projekt frei.':'Gib das fertige HTML deiner Projektleitung zum Hochladen und Freigeben.'}</li>
        <li>Über <code>jufo:export</code> kann das Tool Ergebnisse zur Prüfung als neue Messreihe zurückgeben.</li>
        <li>Das freigegebene Tool im Projektfenster öffnen und unter <strong>Projektdaten übergeben</strong> eine Quelle aus diesem Projekt auswählen.</li>
      </ol>
      <p>Messreihen kommen als Spalten und Zeilen an. CSV, FITS und SQLite kommen als Originalbytes an. Die Vorlage zeigt Textdateien als Vorschau. Für FITS und SQLite kannst du einen passenden Dateiimport ergänzen.</p>
      <details>
        <summary>Auftrag für einen Code-Assistenten</summary>
        <Field label="Kopiervorlage" type="textarea" rows={8} readOnly value={`Erstelle ein eigenständiges HTML-Tool für JuFo Workspace mit CSS und JavaScript in einer Datei. Fachliche Aufgabe: [hier eintragen].
Empfange im eingebetteten Projektfenster Daten über window.addEventListener('jufo:data', ({detail}) => { … }).
Bei detail.kind === 'dataset' erhältst du title, columns (Objekte mit name und optional unit) und rows (Zellwerte). Bei 'file' oder 'sqlite' erhältst du title und bytes als ArrayBuffer.
Für tabellarische Ergebnisse sende window.dispatchEvent(new CustomEvent('jufo:export', { detail: {title, columns, rows} })). columns ist hier eine Liste von Namen als Text, etwa "Zeit [s]". rows ist eine Liste gleich langer Zeilen mit Zahlen, Text, Wahrheitswerten oder null.
Baue eine anschauliche Offline-Demo ein. Nutze keine externen Skripte und sende keine Projektdaten ins Netz. Zeige Fehler verständlich an und lass den Nutzer Ergebnisse vor der Übernahme prüfen.`}/>
      </details>
      <div className="actions">
        <a className="btn primary" href="/jufo-tool-vorlage.html" download>HTML-Vorlage herunterladen</a>
        <a className="btn" href="/jufo-tool-vorlage.html" target="_blank" rel="noopener noreferrer">Beispiel öffnen</a>
      </div>
    </details>
    {project?<div className="form">
      {teacher&&<div className="actions" role="group" aria-label="Ansicht">
        <button type="button" className="btn" aria-pressed={view==='apps'} onClick={()=>setView('apps')}>Nach App</button>
        <button type="button" className="btn" aria-pressed={view==='projects'} onClick={()=>setView('projects')}>Projektverwaltung</button>
      </div>}
      {!fixedProject&&<Field label={teacher&&view==='apps'?'Projekt für neue Uploads':'Projekt'} options={projects.map(item=>[item.id,item.data.title])} value={project.id} onChange={setSelected}/>}
      <AppList key={project.id} project={project} projects={projects} teacher={teacher} view={view} dataSources={dataSources} importResult={importResult}/>
    </div>:<Empty>Du bist noch keinem Projekt zugeordnet.</Empty>}
  </>
}

function ToolTile({item,url,open}){
  const [imageFailed,setImageFailed]=useState(false)
  const Icon=item.kind==='zip'?Archive:item.web_url?Link:Wrench
  const hue=Array.from(item.title).reduce((value,letter)=>(value*31+letter.codePointAt(0))%360,0)
  const visual=<span className="project-tool-thumbnail" style={{'--tool-hue':hue}}>
    {item.has_thumbnail&&!imageFailed?<img src={url+'/thumbnail'} alt="" loading="lazy" onError={()=>setImageFailed(true)}/>:<Icon size={44} aria-hidden="true"/>}
    <span className="project-tool-format">{item.kind.toUpperCase()}</span>
  </span>
  const label=<>{visual}<span className="project-tool-caption"><strong>{item.title}</strong>{(item.browser||item.web_url)?<ArrowUpRight size={17}/>:<Download size={17}/>}</span></>
  return <article className="panel project-tool-tile">
    {item.web_url?<a className="project-tool-open" href={item.web_url} target="_blank" rel="noopener noreferrer" aria-label={item.title+' in neuem Tab öffnen'}>{label}</a>:item.browser?<button type="button" className="project-tool-open" onClick={()=>open('floating')} aria-label={item.title+' im Browser öffnen'}>{label}</button>:
      <a className="project-tool-open" href={url+'/download'} aria-label={item.title+' herunterladen'}>{label}</a>}
    {!!item.browser&&<div className="project-tool-actions actions">
      <OpenOptions url={url+'/preview'} open={open}/>
      <a className="text-button" href={url+'/download'} aria-label={item.title+' herunterladen'}><Download size={15}/> Herunterladen</a>
    </div>}
  </article>
}

function OpenOptions({url,open}){
  return <details className="project-tool-options">
    <summary>Öffnen als</summary>
    <div className="actions">
      <button type="button" className="btn" onClick={()=>open('floating')}>Fenster</button>
      <button type="button" className="btn" onClick={()=>open('main')}>Arbeitsbereich</button>
      <a className="btn" target="_blank" rel="noopener noreferrer" href={url}>Neuer Tab <ArrowUpRight size={14}/></a>
    </div>
  </details>
}

function resultDraft(value){
  if(typeof value?.title!=='string'||!value.title.trim()||value.title.length>240||
    !Array.isArray(value.columns)||!value.columns.length||value.columns.length>48||
    value.columns.some(column=>typeof column!=='string'||!column.trim()||column.length>100)||
    !Array.isArray(value.rows)||value.rows.length>5000||
    value.rows.some(row=>!Array.isArray(row)||row.length!==value.columns.length))
    throw new Error('Das Tool muss einen Titel, Spaltennamen und gleich lange Datenzeilen liefern.')
  const rows=value.rows.map(row=>row.map(cell=>{
    if(cell==null)return ''
    if(!['string','number','boolean'].includes(typeof cell)||typeof cell==='number'&&!Number.isFinite(cell)||String(cell).length>180)
      throw new Error('Das Ergebnis enthält einen ungültigen Zellwert.')
    return String(cell)
  }))
  return {title:value.title.trim(),columns:measurementColumns(value.columns,rows),rows}
}

function ToolWindow({tool,focus,changeMode,close,hidden,dataSources,project,importResult}){
  const element=useRef(),drag=useRef(null)
  const [offset,setOffset]=useState(null)
  const main=tool.mode==='main'
  const frame=useRef(),port=useRef()
  const [nonce]=useState(()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join(''))
  const [sourceId,setSourceId]=useState(''),[connected,setConnected]=useState(false)
  const [sending,setSending]=useState(false),[message,setMessage]=useState('')
  const [result,setResult]=useState(null),[resultError,setResultError]=useState('')
  useEffect(()=>{
    function connect(event){
      if(event.origin!=='null'||event.source!==frame.current?.contentWindow||
        event.data?.type!=='jufo:data-ready'||event.data.nonce!==nonce||port.current||!event.ports[0])return
      port.current=event.ports[0]
      port.current.onmessage=({data})=>{
        if(data?.type!=='jufo:result')return
        setResult(null);setResultError('')
        try{setResult(resultDraft(data.result))}catch(error){setResultError(error.message)}
      }
      setConnected(true)
    }
    window.addEventListener('message',connect)
    return ()=>{window.removeEventListener('message',connect);port.current?.close();port.current=null}
  },[nonce])
  async function send(){
    const source=dataSources.find(item=>item.id===sourceId)
    if(!source||!port.current)return
    setSending(true);setMessage('')
    try{
      const payload={id:source.id,title:source.data.title}
      if(source.type==='dataset'){
        port.current.postMessage({...payload,kind:'dataset',columns:source.data.columns,rows:source.data.rows})
      }else{
        const response=await fetch('/api/projects/'+project.id+'/files/'+source.id)
        if(!response.ok)throw new Error('Die Datei konnte nicht geladen werden.')
        const bytes=await response.arrayBuffer()
        const kind=source.data.mime==='application/vnd.sqlite3'?'sqlite':'file'
        port.current?.postMessage({...payload,kind,bytes},[bytes])
      }
      setMessage(source.data.title+' wurde übergeben.')
    }catch(cause){setMessage(cause.message)}
    finally{setSending(false)}
  }
  function startDrag(event){
    if(main||event.button!==0||event.target.closest('button,a'))return
    const box=element.current.getBoundingClientRect()
    drag.current={id:event.pointerId,x:event.clientX-box.left,y:event.clientY-box.top}
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function moveDrag(event){
    if(drag.current?.id!==event.pointerId)return
    const box=element.current.getBoundingClientRect()
    setOffset({
      left:Math.max(0,Math.min(window.innerWidth-box.width,event.clientX-drag.current.x)),
      top:Math.max(0,Math.min(window.innerHeight-box.height,event.clientY-drag.current.y))
    })
  }
  return <section ref={element} aria-label={tool.title} hidden={hidden}
    className={'project-tool-window '+(main?'project-tool-window-main':'project-tool-window-floating')}
    style={main?undefined:{'--tool-offset':tool.offset+'px',...offset,zIndex:tool.front?8:7}} onPointerDown={focus}>
    <div className="project-tool-window-bar" onPointerDown={startDrag} onPointerMove={moveDrag} onLostPointerCapture={()=>{drag.current=null}}>
      <strong>{tool.title}</strong>
      <div className="actions">
        <IconButton icon={main?Minimize:Maximize} label={main?'Als Fenster anzeigen':'Im Arbeitsbereich maximieren'}
          onClick={()=>changeMode(main?'floating':'main')}/>
        <a className="icon-btn" href={tool.url} target="_blank" rel="noopener noreferrer" aria-label="In neuem Tab öffnen" title="In neuem Tab öffnen"><ArrowUpRight size={18}/></a>
        <IconButton icon={X} label="Tool schließen" onClick={close}/>
      </div>
    </div>
    {!!dataSources.length&&<details className="project-tool-data">
      <summary>Projektdaten übergeben</summary>
      <Field label="Datenquelle" value={sourceId} onChange={setSourceId} options={ [['','Auswählen'],...dataSources.map(item=>[
        item.id,(item.type==='dataset'?'Messreihe':item.data.mime==='application/vnd.sqlite3'?'SQLite':'Rohdatei')+' · '+item.data.title
      ])] }/>
      <button type="button" className="btn" disabled={!connected||!sourceId||sending} onClick={send}>An dieses Tool senden</button>
      {message&&<span role="status"> {message}</span>}
    </details>}
    {importResult&&(result||resultError)&&<div className="project-tool-data actions" aria-live="polite">
      {resultError&&<span>{resultError}</span>}
      {result&&<><span>{result.title} · {result.rows.length} Zeilen</span>
      <button type="button" className="btn" onClick={()=>importResult(result)}>Als Messreihe prüfen</button></>}
    </div>}
    <iframe ref={frame} title={tool.title} src={tool.url+'?data='+nonce} sandbox="allow-scripts" referrerPolicy="no-referrer"/>
  </section>
}

function AppList({project,projects,teacher,view,dataSources,importResult}){
  const path='/projects/'+project.id+'/apps'
  const [apps,setApps]=useState(null), [windows,setWindows]=useState([])
  const [uploadKind,setUploadKind]=useState('file')
  const [busy,setBusy]=useState(false), [error,setError]=useState(''), [notice,setNotice]=useState('')
  const mainTool=windows.find(tool=>tool.mode==='main')
  function openTool(item,url,mode){
    setWindows(current=>{
      const existing=current.find(tool=>tool.id===item.id)
      const next={id:item.id,title:item.title,url,mode,offset:existing?.offset??(current.length%5)*24,front:true}
      return current.map(tool=>tool.id===item.id?next:{
        ...tool,front:false,mode:mode==='main'&&tool.mode==='main'?'floating':tool.mode
      }).concat(existing?[]:[next])
    })
  }
  function focusTool(id){
    setWindows(current=>current.find(tool=>tool.id===id)?.front?current:
      current.map(tool=>({...tool,front:tool.id===id})))
  }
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
  async function saveThumbnail(itemPath){
    const thumbnail=await captureToolThumbnail('/api'+itemPath+'/preview')
    if(!thumbnail){setNotice('Diese App konnte nicht als Bild gerendert werden. Das vorhandene Titelbild bleibt sichtbar.');return}
    await api(itemPath+'/thumbnail',{method:'PUT',body:{thumbnail}})
  }
  async function toolForm(form){
    const body=new FormData(form)
    const own=body.get('ownThumbnail')
    body.delete('ownThumbnail')
    if(own?.size)body.set('thumbnail',await prepareToolThumbnail(own))
    if(body.has('file')&&!body.get('file').size)body.delete('file')
    return body
  }
  async function replace(event,itemPath){
    event.preventDefault()
    const form=event.currentTarget
    setNotice('')
    const saved=await mutate(async()=>{
      await api(itemPath,{method:'PUT',body:await toolForm(form)})
      setNotice('Tool aktualisiert.')
    })
    if(saved){
      for(const field of form.querySelectorAll('input[type="file"]'))field.value=''
      const details=form.closest('details')
      if(details)details.open=false
    }
  }
  async function upload(event){
    event.preventDefault()
    const form=event.currentTarget
    setNotice('')
    const saved=await mutate(async()=>{
      const body=await toolForm(form)
      const own=body.has('thumbnail')
      const {id}=await api(path,{method:'POST',body})
      if(!own&&/\.html?$/i.test(body.get('file')?.name||'')){
        try{await saveThumbnail(path+'/'+id)}catch{setNotice('Die App wurde hochgeladen. Ihr Vorschaubild konnte nicht gespeichert werden.')}
      }
    })
    if(saved)form.reset()
  }
  return <div className="form">
    <div className="form project-tool-list" hidden={!!mainTool}>
    {teacher&&<div className="actions"><a className="btn" href={'/api'+path+'/export'}><Download size={16}/> Eigene Tools dieses Projekts als ZIP</a></div>}
    {teacher&&view==='apps'&&!project.data.archived&&<form className="panel form" onSubmit={upload}>
      <label className="field"><span>Titel (optional)</span><input name="title" maxLength={160} disabled={busy}/></label>
      <Field label="Tool-Typ" value={uploadKind} onChange={setUploadKind} options={ [['file','HTML- oder ZIP-Datei'],['link','Weblink']] } disabled={busy}/>
      {uploadKind==='link'?<label className="field"><span>Webadresse</span><input name="webUrl" type="url" maxLength={2048} required disabled={busy}/></label>:
      <label className="field"><span>HTML- oder ZIP-Datei</span><input name="file" type="file" accept=".html,.htm,.zip" required disabled={busy}/></label>}
      <label className="field"><span>Eigenes Vorschaubild (optional)</span><input name="ownThumbnail" type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy}/></label>
      <div className="actions"><button className="btn primary" disabled={busy}>{uploadKind==='link'?'Link als Entwurf speichern':'Als Entwurf hochladen'}</button></div>
    </form>}
    {error&&<p className="error" role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    {apps===null?<Spinner/>:apps.length===0?<Empty>Für dieses Projekt sind hier noch keine Apps verfügbar.</Empty>:
      <div className={teacher?'toolbox-grid':'project-tool-grid'}>{apps.map(item=>{
        const itemPath='/projects/'+item.source.id+'/apps/'+item.id
        const url='/api'+itemPath
        if(!teacher)return <ToolTile key={item.id} item={item} url={url} open={mode=>openTool(item,url+'/preview',mode)}/>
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
          <p>{item.web_url?new URL(item.web_url).hostname:item.kind.toUpperCase()+' · '+fileSize(item.size)}{teacher&&!item.managed?' · Für dieses Projekt freigegeben':''}</p>
          <div className="actions">
            {item.browser===1&&<OpenOptions url={url+'/preview'} open={mode=>openTool(item,url+'/preview',mode)}/>}
            {item.web_url?<a className="btn" href={item.web_url} target="_blank" rel="noopener noreferrer">Link öffnen <ArrowUpRight size={14}/></a>:<a className="btn" href={url+'/download'}>Herunterladen</a>}
          </div>
          {item.managed&&!item.source.data.archived&&<details>
            <summary>Tool aktualisieren</summary>
            <form className="form" onSubmit={event=>replace(event,itemPath)}>
              <label className="field"><span>Titel</span><input name="title" defaultValue={item.title} maxLength={160} required disabled={busy}/></label>
              {item.web_url?<label className="field"><span>Webadresse</span><input name="webUrl" type="url" defaultValue={item.web_url} maxLength={2048} required disabled={busy}/></label>:
                <label className="field"><span>Neue Datei (optional)</span><input name="file" type="file" accept={item.kind==='zip'?'.zip':'.html,.htm'} disabled={busy}/></label>}
              <label className="field"><span>Neues Vorschaubild (optional)</span><input name="ownThumbnail" type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy}/></label>
              <button type="submit" className="btn primary" disabled={busy}>Änderungen speichern</button>
            </form>
          </details>}
          {teacher&&item.managed&&(view==='projects'?projectToggle(project):<>
            {item.kind==='html'&&<>
              <Field label="Im Browser ausführbar" type="checkbox" value={item.browser} disabled={busy||item.source.data.archived} onChange={value=>update(!!item.visible,value)}/>
              <button type="button" className="btn" disabled={busy||item.source.data.archived} onClick={()=>{setNotice('');mutate(()=>saveThumbnail(itemPath))}}>Vorschaubild neu erstellen</button>
            </>}
            <fieldset>
              <legend>Freigabe für Projekte</legend>
              {projects.map(projectToggle)}
            </fieldset>
          </>)}
        </article>
      })}</div>}
    </div>
    {windows.map(tool=><ToolWindow key={tool.id} tool={tool} dataSources={dataSources} project={project} importResult={importResult} hidden={!!mainTool&&mainTool.id!==tool.id}
      focus={()=>focusTool(tool.id)} changeMode={mode=>openTool(tool,tool.url,mode)}
      close={()=>setWindows(current=>current.filter(item=>item.id!==tool.id))}/>)}
  </div>
}
