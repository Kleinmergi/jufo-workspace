import React,{lazy,Suspense,useState} from 'react'
import { Download, ExternalLink, FileText, Link2, NotebookPen, Search, Upload } from 'lucide-react'
import { citation } from './collections'
import { RecordComments, fileUrl } from './editor'
import { Empty, Field, Heading, NewButton, Panel, Spinner, download, inOrder, safeUrl, typeNames, useAsync } from './shared'

const PdfDesk=lazy(()=>import('./research-pdf').then(module=>({default:module.PdfDesk})))

export function Research({view,user,edit,save,create,upload,allowedRecord}){
  const [search,setSearch]=useState('')
  const [selected,setSelected]=useState('')
  const [drafts,setDrafts]=useState({})
  const action=useAsync()
  const {project,records,uploadMB}=view
  const sources=records.filter(record=>record.type==='source').sort(inOrder('title'))
  const visible=sources.filter(record=>Object.values(record.data).filter(value=>typeof value==='string').join(' ').toLocaleLowerCase('de').includes(search.trim().toLocaleLowerCase('de')))
  const source=visible.find(record=>record.id===selected)||visible[0]
  return <>
    <Heading title="Recherche" subtitle="Lest eure Quellen und haltet fest, was für euer Projekt wichtig ist." actions={<>
      <button className="btn" disabled={!sources.length} onClick={()=>download('Quellenverzeichnis.md',['# Quellenverzeichnis',...sources.map(record=>'- '+citation(record))].join('\n\n'))}><Download size={16}/> Quellenverzeichnis</button>
      {!project.data.archived&&<>
        <label className="btn upload-label"><Upload size={16}/>{action.busy?'Lädt hoch …':'PDF hinzufügen'}<input aria-label="PDF hinzufügen" type="file" accept=".pdf,application/pdf" disabled={action.busy} onChange={event=>{
          const file=event.target.files[0]
          event.target.value=''
          if(file)action.run(async()=>{
            const entry=await upload(file,'',{source:true})
            setSearch('')
            setSelected(entry.id)
          })
        }}/></label>
        <NewButton onClick={()=>edit('source')}>Quelle / Link</NewButton>
      </>}
    </>}/>
    {action.error&&<p className="error" role="alert">{action.error}</p>}
    <div className="research-desk">
      <Panel title="Quellen" icon={Search} extra="research-sources">
        <Field label="Quellen durchsuchen" type="search" value={search} onChange={setSearch} placeholder="Titel, Stichwort …"/>
        <div className="research-source-list">
          {visible.map(record=><button type="button" className="research-source" key={record.id} aria-pressed={source?.id===record.id} onClick={()=>setSelected(record.id)}>
            {record.data.url?<Link2 size={16}/>:<FileText size={16}/>}<span><strong>{record.data.title}</strong><small>{record.data.type||'Quelle'}</small></span>
          </button>)}
          {!visible.length&&<Empty>{search?'Keine passende Quelle gefunden.':`Füge einen Link oder ein PDF bis ${uploadMB} MB hinzu.`}</Empty>}
        </div>
      </Panel>
      {source&&<SourceDesk key={source.id} source={source} view={view} user={user} edit={edit} save={save} create={create} allowedRecord={allowedRecord} draft={drafts[source.id]} setDraft={next=>setDrafts(previous=>({...previous,[source.id]:next}))}/>}
    </div>
  </>
}

function SourceDesk({source,view,user,edit,save,create,allowedRecord,draft,setDraft}){
  const [choice,setChoice]=useState('')
  const [embeddedUrl,setEmbeddedUrl]=useState('')
  const [tab,setTab]=useState('preview')
  const action=useAsync()
  const {project,records}=view
  const href=safeUrl(source.data.url)
  const embed=!!href&&embeddedUrl===href
  const pdfs=(source.data.links||[]).map(id=>records.find(record=>record.id===id&&record.type==='file'&&record.data.mime==='application/pdf')).filter(Boolean)
  const related=records.filter(record=>allowedRecord(record.type)&&record.id!==source.id&&!pdfs.includes(record)&&(source.data.links?.includes(record.id)||record.data.links?.includes(source.id)))
  const active=choice==='web'&&href?'web':pdfs.find(record=>record.id===choice)?.id||pdfs[0]?.id||(href?'web':'')
  const pdf=pdfs.find(record=>record.id===active)
  const notes=draft?.text??source.data.notes??''
  const readOnly=project.data.archived
  return <div className="research-source-desk">
    <Panel title={source.data.title} extra="research-details" action={<button className="btn" onClick={()=>edit('source',source)}>{readOnly?'Details':'Bearbeiten'}</button>}>
      {source.data.author&&<p className="muted">{source.data.author}</p>}
      {source.data.summary&&<p className="research-prose">{source.data.summary}</p>}
      {source.data.tags&&<span className="badge">{source.data.tags}</span>}
      {!!related.length&&<div className="actions link-row">{related.map(record=><button type="button" className="badge" key={record.id} onClick={()=>edit(record.type,record)}>{typeNames[record.type]} · {record.data.title}</button>)}</div>}
      <div className="research-mobile-switch" role="group" aria-label="Arbeitstisch">
        <button className="btn" aria-pressed={tab==='preview'} onClick={()=>setTab('preview')}>Vorschau</button>
        <button className="btn" aria-pressed={tab==='notes'} onClick={()=>setTab('notes')}>Notizen & Kommentare</button>
      </div>
    </Panel>
    <div className="research-workbench" data-view={tab}>
      <Panel title="Vorschau" icon={FileText} extra="research-preview">
        {(pdfs.length>1||pdfs.length>0&&href)&&<Field label="Datei oder Webseite" value={active} onChange={value=>{setChoice(value);setEmbeddedUrl('')}} options={[...pdfs.map(record=>[record.id,record.data.title]),...(href?[['web','Webseite']]:[])]}/>}
        {pdf&&<>
          <Suspense fallback={<Spinner/>}><PdfDesk key={pdf.id} title={pdf.data.title} url={fileUrl(project.id,pdf.id,true)}/></Suspense>
          <div className="actions research-preview-actions">
            <a className="btn" href={fileUrl(project.id,pdf.id,true)} target="_blank" rel="noreferrer"><ExternalLink size={15}/> PDF im Browser öffnen</a>
            <a className="btn" href={fileUrl(project.id,pdf.id)}><Download size={15}/> Herunterladen</a>
          </div>
        </>}
        {active==='web'&&<>
          <div className="actions research-preview-actions"><a className="btn" href={href} target="_blank" rel="noreferrer"><ExternalLink size={15}/> Webseite im neuen Tab öffnen</a></div>
          {new URL(href).protocol==='https:'&&<>
            {embed?<iframe className="research-web-frame" title={'Webvorschau: '+source.data.title} src={href} sandbox="allow-scripts" referrerPolicy="no-referrer"/>:<button className="btn" onClick={()=>setEmbeddedUrl(href)}>Externe Vorschau laden</button>}
            <p className="muted small">{embed?'Falls die Webseite die Einbettung blockiert, öffne sie im neuen Tab.':'Beim Laden der Vorschau stellt dein Browser eine Verbindung zur externen Webseite her.'}</p>
          </>}
        </>}
        {!active&&<Empty icon={FileText}>Verknüpfe unter „Bearbeiten“ eine vorhandene PDF-Datei oder füge eine Webadresse hinzu.</Empty>}
      </Panel>
      <Panel title="Notizen" icon={NotebookPen} extra="research-notes">
        <form className="form" onSubmit={event=>{event.preventDefault();action.run(async()=>{
          if(!draft)return
          if(draft.version!==source.version)throw new Error('Die Quelle wurde geändert. Kopiere deinen Entwurf und lade den aktuellen Stand.')
          await save('source',{...source.data,notes},source)
          setDraft(null)
        })}}>
          <Field label="Gemeinsame Notizen" type="textarea" rows={7} maxLength={24000} value={notes} onChange={text=>{
            action.setError('')
            setDraft({text,version:draft?.version??source.version})
          }} readOnly={readOnly} disabled={action.busy} placeholder="Wichtige Stellen, Seitenzahlen und offene Fragen …"/>
          {!readOnly&&<div className="actions">
            <button className="btn primary" disabled={action.busy||!draft||notes===(source.data.notes||'')}>Notizen speichern</button>
            {draft&&<button type="button" className="text-button" disabled={action.busy} onClick={()=>{setDraft(null);action.setError('')}}>Stand übernehmen</button>}
          </div>}
          {action.error&&<p className="error" role="alert">{action.error}</p>}
        </form>
        <RecordComments view={view} record={source} user={user} create={create} edit={record=>edit(record.type,record)}/>
      </Panel>
    </div>
  </div>
}
