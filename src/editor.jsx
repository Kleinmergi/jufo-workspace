import { SensorFields, SensorTemplatePicker } from './sensor-fields'
import { RecordHistory } from './record-history'
import { recordModule } from './presentation'
import React,{useEffect,useState} from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { ArrowDown, ArrowUp, Camera, History, Link2, MessageSquare, Plus, Trash2 } from 'lucide-react'
import { api, Field, IconButton, Modal, roleNames, safeUrl, today, clock, typeNames, useAsync } from './shared'

export const experimentFields=[['question','Forschungsfrage'],['hypothesis','Hypothese'],['materials','Materialliste'],['setup','Versuchsaufbau'],['procedure','Durchführung'],['independent','Unabhängige Variable'],['dependent','Abhängige Variable'],['constants','Konstant zu haltende Bedingungen'],['series','Versuchsreihen (eine pro Zeile)'],['protocol','Messprotokoll'],['observations','Beobachtungen'],['results','Ergebnisse'],['errors','Fehlerquellen'],['conclusion','Schlussfolgerung']]
export const fileUrl=(pid,id,inline=false)=>'/api/projects/'+pid+'/files/'+id+(inline?'?inline=1':'')
const optional=records=>[['','—'],...records.map(r=>[r.id,r.data.title])]
const blockTypes=['Text','Beobachtung','Problem / Fehler','Ergebnis','Nächste Schritte','Tabelle','Formel','Bild / Skizze']
const blockText=block=>block.type==='Formel'?'$$\n'+block.text+'\n$$':block.text
export const asMarkdown=(d)=>d.blocks?.map(b=>[b.type!=='Text'?'### '+b.type:'',blockText(b)].filter(Boolean).join('\n\n')).join('\n\n')||''
export function Blocks({blocks=[],pid,records=[]}){
  return <div className="document">{blocks.length?blocks.map((b,i)=>{
    const file=records.find(r=>r.id===b.file)
    return <section key={i}>{b.type!=='Text'&&<h4>{b.type}</h4>}{b.text&&<Markdown remarkPlugins={[remarkGfm,remarkMath]} rehypePlugins={[rehypeKatex]} components={{img:()=>null}}>{blockText(b)}</Markdown>}{file&&(file.data.mime?.startsWith('image/')?<a href={fileUrl(pid,file.id)}><img className="block-image" src={fileUrl(pid,file.id,true)} alt={file.data.title}/></a>:<a href={fileUrl(pid,file.id)}>{file.data.title}</a>)}</section>
  }):<p className="muted">Noch kein Text.</p>}</div>
}
function BlockEditor({blocks,update,view,upload,readOnly}){
  const [preview,setPreview]=useState(false), [type,setType]=useState('Text'),[uploadError,setUploadError]=useState(''),[busy,setBusy]=useState(false)
  const change=(i,part)=>update(blocks.map((b,j)=>j===i?{...b,...part}:b))
  const swap=(i,j)=>{const copy=[...blocks];[copy[i],copy[j]]=[copy[j],copy[i]];update(copy)}
  async function uploadImage(i,file){
    if(!file)return
    setUploadError('');setBusy(true)
    try{const result=await upload(file,'');change(i,{file:result.id})}
    catch(e){setUploadError(e.message)}finally{setBusy(false)}
  }
  return <div className="block-editor">
    {!readOnly&&<div className="actions"><button className="btn" type="button" onClick={()=>setPreview(!preview)}>{preview?'Weiter bearbeiten':'Vorschau'}</button><span className="muted small">Markdown, Tabellen und LaTeX</span></div>}
    {preview||readOnly?<Blocks blocks={blocks} pid={view.project.id} records={view.records}/>:<>
      {blocks.map((b,i)=><div className="block" key={i}><div className="row spread"><b>{b.type}</b><div className="actions"><IconButton icon={ArrowUp} label="Block nach oben" disabled={i===0||busy} onClick={()=>swap(i,i-1)}/><IconButton icon={ArrowDown} label="Block nach unten" disabled={i===blocks.length-1||busy} onClick={()=>swap(i,i+1)}/><IconButton icon={Trash2} label="Block entfernen" disabled={busy} onClick={()=>update(blocks.filter((_,j)=>i!==j))}/></div></div>
        <Field label={b.type==='Bild / Skizze'?'Bildbeschreibung':'Inhalt'} type="textarea" rows={b.type==='Text'?5:3} value={b.text} disabled={busy} onChange={v=>change(i,{text:v})} placeholder={b.type==='Formel'?'z. B. E = m c^2':b.type==='Tabelle'?'| Ort | Messwert |\n| --- | --- |\n| A | 12 |':undefined}/>
        {b.type==='Bild / Skizze'&&<div className="actions"><Field label="Projektdatei" value={b.file} options={optional(view.records.filter(r=>r.type==='file'))} onChange={v=>change(i,{file:v})} disabled={busy}/><label className="btn upload-label"><Camera size={17}/> Kamera / Bild<input type="file" accept="image/*" capture="environment" disabled={busy} onChange={e=>uploadImage(i,e.target.files[0])}/></label></div>}
      </div>)}
      {uploadError&&<div className="error">{uploadError}</div>}
      <div className="actions"><Field label="Blocktyp" options={blockTypes} value={type} onChange={setType}/><button className="btn" type="button" disabled={busy} onClick={()=>update([...blocks,{type,text:''}])}><Plus size={16}/> Block</button></div>
    </>}
  </div>
}
function SelectMany({label,choices,value=[],set,disabled}){
  const [expanded,setExpanded]=useState(false)
  if(!choices.length)return null
  return <div className="selection"><button type="button" className="btn" onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}><Link2 size={15}/>{label}{value.length>0&&<span className="badge">{value.length}</span>}</button>{expanded&&<div className="selection-options">{choices.map(([id,title])=><label key={id}><input type="checkbox" checked={value.includes(id)} disabled={disabled} onChange={e=>set(e.target.checked?[...value,id]:value.filter(x=>x!==id))}/>{title}</label>)}</div>}</div>
}
export function RecordEditor({model,view,user,save,remove,create,upload,close,openRecord,refresh,guided=false,lite=false,allowedRecord=()=>true}){
  const {record,type,defaults}=model
  const [d,set]=useState(()=>({...({task:{status:'open',priority:'Normal',progress:0},event:{date:today(),eventType:'Projekttreffen'},milestone:{date:today()},journal:{date:today(),blocks:[{type:'Text',text:''}]},report:{position:view.records.filter(r=>r.type==='report').length,blocks:[{type:'Text',text:''}]},source:{type:'Webseite'},sensor:{stage:'Entwurf'},onenote:{kind:'Notizbuch'}}[type]||{}),...defaults,...record?.data}))
  const [confirm,setConfirm]=useState(false),[history,setHistory]=useState(null)
  const [sketch,setSketch]=useState(null)
  const action=useAsync()
  const disabled=view.project.data.archived||(['comment','message'].includes(type)&&record&&record.author!==user.id&&user.role==='student')
  const working=action.busy||disabled
  const records=view.records.filter(r=>r.id!==record?.id), columns=view.project.data.columns
  const change=(key,value)=>set(old=>({...old,[key]:value}))
  const input=(key,label,type='text',props={})=><Field key={key} label={label} value={d[key]} type={type} onChange={v=>change(key,v)} disabled={working} {...props}/>
  const phase=()=>input('phase','Projektphase','text',{options:optional(records.filter(r=>r.type==='phase'))})
  const sourcePdfs=type==='source'?records.filter(r=>r.type==='file'&&r.data.mime==='application/pdf'):[]
  const pdfIds=new Set(sourcePdfs.map(r=>r.id))
  const links=records.filter(r=>!pdfIds.has(r.id)&&allowedRecord(r.type)&&!['comment','message','folder','phase'].includes(r.type))
  const linked=(d.links||[]).map(id=>records.find(r=>r.id===id)).filter(item=>item&&allowedRecord(item.type))
  const pid=view.project.id
  const noteBlocks=d.blocks||[]
  const noteIndex=noteBlocks.findIndex(block=>block.type==='Text'&&!block.file)
  const noteValue=noteIndex<0?'':noteBlocks[noteIndex].text
  function changeNote(value){
    const next=noteIndex<0?[...noteBlocks,{type:'Text',text:value}]:noteBlocks.map((block,i)=>i===noteIndex?{...block,text:value}:block)
    change('blocks',next)
  }
  const moreTaskFields=<>
    <div className="form-grid">
      {input('priority','Priorität','text',{options:['Niedrig','Normal','Hoch']})}
      {input('start','Startdatum','date')}
      {allowedRecord('phase')&&phase()}
      {allowedRecord('milestone')&&input('milestone','Meilenstein','text',{options:optional(records.filter(r=>r.type==='milestone'))})}
      {input('tags','Schlagwörter')}
      {input('progress','Fortschritt in %','number',{min:0,max:100})}
    </div>
    <SelectMany label="Vorgängeraufgaben" choices={records.filter(r=>r.type==='task').map(r=>[r.id,r.data.title])} value={d.dependencies} set={v=>change('dependencies',v)} disabled={working}/>
  </>
  return <Modal module={recordModule[type]} title={(typeNames[type]||type)+(record?' bearbeiten':' anlegen')} close={close} wide={['journal','experiment','report','sensor'].includes(type)}>
    <form className={lite?"form lite-entry-form":"form"} onSubmit={e=>{e.preventDefault();action.run(async()=>{await save(type,d,record,sketch);close()})}}>
      {type==='sensor'&&!record&&<SensorTemplatePicker disabled={working} allowSketch={allowedRecord('code')} onApply={data=>set(old=>({...old,...data}))} onSketch={setSketch}/>}
      {input('title','Titel','text',{required:true,maxLength:240,autoFocus:!lite&&type!=='sensor'})}
      {type==='task'&&<>
        {input('description','Beschreibung','textarea')}
        <div className="form-grid">{input('status','Status','text',{options:columns.map(c=>[c.id,c.label])})}{input('end','Abgabedatum','date')}</div>
        <SelectMany label="Verantwortliche" choices={view.members.map(m=>[m.id,m.name])} value={d.assignees} set={v=>change('assignees',v)} disabled={working}/>
        {!lite&&(guided?<details className="task-details"><summary>Weitere Aufgabendetails</summary><div className="form">{moreTaskFields}</div></details>:moreTaskFields)}
        {!lite&&<fieldset className="checklist"><legend>Checkliste</legend>{(d.checklist||[]).map((c,i)=><div className="row" key={i}><input type="checkbox" aria-label="Teilschritt abgeschlossen" checked={c.done} disabled={working} onChange={e=>change('checklist',d.checklist.map((x,j)=>i===j?{...x,done:e.target.checked}:x))}/><input aria-label="Teilschritt" value={c.text} disabled={working} onChange={e=>change('checklist',d.checklist.map((x,j)=>i===j?{...x,text:e.target.value}:x))}/><IconButton icon={Trash2} label="Teilschritt entfernen" disabled={working} onClick={()=>change('checklist',d.checklist.filter((_,j)=>i!==j))}/></div>)}<button type="button" className="btn" disabled={working} onClick={()=>change('checklist',[...(d.checklist||[]),{text:'',done:false}])}><Plus size={16}/> Teilschritt</button></fieldset>}
      </>}
      {type==='milestone'&&<><div className="form-grid">{input('date','Datum','date',{required:true})}{phase()}</div>{input('description','Beschreibung','textarea')}{input('done','Erreicht','checkbox')}</>}
      {type==='event'&&<><div className="form-grid">{input('date','Datum','date',{required:true})}{input('time','Uhrzeit','time')}{input('eventType','Typ','text',{options:[...new Set(['Projekttreffen','Messung','Experiment','Abgabetermin','Wettbewerbstermin','Individueller Termin',d.eventType].filter(Boolean))]})}{!lite&&input('reminder','Erinnerung (Minuten vorher)','number',{min:0,max:10080})}{!lite&&input('rrule','Wiederholung','text',{options:[['','Einmalig'],['FREQ=DAILY','Täglich'],['FREQ=WEEKLY','Wöchentlich'],['FREQ=MONTHLY','Monatlich'],...d.rrule&&!['FREQ=DAILY','FREQ=WEEKLY','FREQ=MONTHLY'].includes(d.rrule)?[[d.rrule,'Importierte Regel']]:[]]})}</div>{input('description','Beschreibung','textarea')}</>}
      {type==='journal'&&<div className="form-grid">{input('date','Datum','date')}{input('time','Uhrzeit','time')}</div>}
      {type==='report'&&input('position','Position in der Gliederung','number',{min:0,max:999})}
      {lite&&type==='journal'&&<>
        <Field label="Notiz" type="textarea" value={noteValue} onChange={changeNote} rows={5} maxLength={20000} disabled={working||(noteIndex<0&&noteBlocks.length>=100)}/>
        {noteBlocks.some((_,i)=>i!==noteIndex)&&<details className="lite-disclosure">
          <summary>Weitere Inhalte</summary>
          <Blocks blocks={noteBlocks.filter((_,i)=>i!==noteIndex)} pid={pid} records={view.records}/>
        </details>}
      </>}
      {!lite&&['journal','report'].includes(type)&&<BlockEditor blocks={d.blocks||[]} update={v=>change('blocks',v)} view={view} upload={upload} readOnly={disabled}/>}
      {type==='source'&&<><div className="form-grid">{input('type','Quellenart','text',{options:['Webseite','Buch','Fachartikel','Video','Interview','Dokument']})}{input('author','Verfasser/in')}{input('published','Erscheinungsdatum','date')}{input('accessed','Abrufdatum','date')}</div>{input('url','Webadresse','url')}{input('tags','Schlagwörter')}{input('summary','Zusammenfassung','textarea')}{input('notes','Gemeinsame Notizen','textarea')}</>}
      {type==='source'&&<SelectMany label="Projekt-PDFs verknüpfen" choices={sourcePdfs.map(pdf=>[pdf.id,pdf.data.title])} value={(d.links||[]).filter(id=>pdfIds.has(id))} set={ids=>change('links',[...(d.links||[]).filter(id=>!pdfIds.has(id)),...ids])} disabled={working}/>}
      {type==='sensor'&&<SensorFields data={d} change={change} disabled={working} input={input}/>}
      {type==='experiment'&&<div className="form-grid">{experimentFields.map(([k,l])=>input(k,l,'textarea',{rows:3}))}</div>}
      {type==='onenote'&&<>{input('kind','Linktyp','text',{options:['Notizbuch','Abschnitt','Seite']})}{input('url','OneNote-Link','url',{required:true})}{input('description','Beschreibung','textarea')}</>}
      {['folder','file'].includes(type)&&input('folder','Speicherort','text',{options:[['','Projektdateien'],...records.filter(r=>r.type==='folder').map(r=>[r.id,r.data.title])]})}
      {['comment','message'].includes(type)&&input('body','Text','textarea',{required:true})}
      {!lite&&!['folder','message','comment'].includes(type)&&<SelectMany label="Inhalte verknüpfen" choices={links.map(r=>[r.id,(typeNames[r.type]||r.type)+' · '+r.data.title])} value={(d.links||[]).filter(id=>!pdfIds.has(id))} set={v=>change('links',[...(d.links||[]).filter(id=>pdfIds.has(id)),...v])} disabled={working}/>}
      {!lite&&linked.length>0&&<div className="actions">{linked.map(item=>item.type==='onenote'&&safeUrl(item.data.url)?<a className="badge" key={item.id} href={safeUrl(item.data.url)} target="_blank" rel="noreferrer">{item.data.title} ↗</a>:item.type==='file'?<a className="badge" key={item.id} href={fileUrl(pid,item.id)}>{item.data.title} ↓</a>:<button className="badge" key={item.id} type="button" onClick={()=>openRecord(item)}>{item.data.title}</button>)}</div>}
      {action.error&&<div role="alert" className="error">{action.error}</div>}
      {!disabled&&<div className="form-footer">{!lite&&record&&<button type="button" className="btn danger" disabled={working} onClick={()=>setConfirm(!confirm)}><Trash2 size={16}/> Löschen</button>}<button className="btn primary" disabled={working}>{action.busy?'Speichert …':'Speichern'}</button></div>}
      {confirm&&<div className="message"><p>„{d.title}“ dauerhaft löschen?</p><button type="button" className="btn danger" disabled={working} onClick={()=>action.run(async()=>{await remove(record);close()})}>Löschen bestätigen</button></div>}
    </form>
    {!lite&&record&&['journal','report'].includes(type)&&<div className="editor-section"><button type="button" className="btn" onClick={()=>action.run(async()=>setHistory(history?null:await api('/projects/'+pid+'/records/'+record.id+'/history')))}><History size={16}/> Änderungsverlauf</button>{history&&<div>{history.length?history.map(v=><details key={v.version}><summary>Version {v.version} · {v.name||'Entferntes Konto'} · {clock(v.updated)}</summary><Blocks blocks={v.data.blocks} pid={pid} records={view.records}/></details>):<p className="muted">Noch keine früheren Versionen.</p>}</div>}</div>}
    {!lite&&record&&['experiment','sensor'].includes(type)&&<RecordHistory project={view.project} record={record} onRestore={user.role!=='student'?async()=>{await refresh();close()}:null}/>}
    {!lite&&record&&['task','experiment','journal','report','source','milestone'].includes(type)&&<RecordComments view={view} record={record} user={user} create={create} edit={openRecord}/>}
  </Modal>
}

export function RecordComments({view,record,user,create,edit}){
  const [comment,setComment]=useState('')
  const action=useAsync()
  const comments=view.records.filter(r=>r.type==='comment'&&r.data.target===record.id)
  return <section className="editor-section comments">
    <h3><MessageSquare size={16}/> Kommentare und Feedback</h3>
    {comments.map(c=>{
      const author=view.members.find(m=>m.id===c.author)
      return <div className="comment" key={c.id}>
        <b>{author?.name||'Entferntes Konto'}</b>
        {author&&<span className="badge">{roleNames[author.role]}</span>}
        <p>{c.data.body}</p><small className="muted">{clock(c.created)}</small>
        {(c.author===user.id||user.role!=='student')&&<button className="text-button small" onClick={()=>edit(c)}>Bearbeiten</button>}
      </div>
    })}
    {!view.project.data.archived&&<form className="form" onSubmit={e=>{e.preventDefault();action.run(async()=>{
      await create('comment',{title:record.data.title,target:record.id,body:comment})
      setComment('')
    })}}>
      <Field label="Kommentar" value={comment} onChange={setComment} type="textarea" rows={3} maxLength={24000} placeholder="@Name für eine Erwähnung" required/>
      <button className="btn" disabled={action.busy||!comment.trim()}>Senden</button>
      {action.error&&<p className="error" role="alert">{action.error}</p>}
    </form>}
  </section>
}
