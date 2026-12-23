import React,{useEffect,useRef,useState} from 'react'
import Papa from 'papaparse'
import { Database, Download, Play, Plus, Save } from 'lucide-react'
import { numeric } from '../server/measurement-schema.mjs'
import { api, download, Empty, Field, Heading, useAsync, useUnsavedChanges } from './shared'
import './science-ui.css'

const mime='application/vnd.sqlite3'
const filePath=(pid,id)=>'/api/projects/'+pid+'/files/'+id
const quote=value=>'"'+value.replaceAll('"','""')+'"'
const identifier=/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/
const sqlExample='SELECT name FROM sqlite_schema WHERE type = \'table\';'
const stateEmpty={tables:[],changed:false}
const types=['INTEGER','REAL','TEXT','NUMERIC']

function useSqlWorker(){
  const runtime=useRef(null)
  const pending=useRef(null)
  const next=useRef(0)
  function stop(){
    runtime.current?.terminate()
    runtime.current=null
    if(pending.current){
      clearTimeout(pending.current.timer)
      pending.current.reject(new Error('Die SQL-Sitzung wurde beendet.'))
      pending.current=null
    }
  }
  useEffect(()=>stop,[])
  return function ask(action,data={}){
    if(pending.current)return Promise.reject(new Error('Die Datenbank verarbeitet noch eine Anfrage.'))
    if(!runtime.current){
      runtime.current=new Worker(new URL('./sql-worker.js',import.meta.url),{type:'module'})
      runtime.current.onmessage=({data})=>{
        if(pending.current?.id!==data.id)return
        const {resolve,reject,timer}=pending.current
        clearTimeout(timer)
        pending.current=null
        if(data.error)reject(new Error(data.error))
        else resolve(data.value)
      }
      runtime.current.onerror=stop
    }
    return new Promise((resolve,reject)=>{
      const id=++next.current
      const timer=setTimeout(()=>{
        pending.current=null
        stop()
        reject(new Error('Die SQL-Anfrage dauerte zu lange. Öffne die gespeicherte Datenbank erneut.'))
      },5000)
      pending.current={id,resolve,reject,timer}
      runtime.current.postMessage({id,action,data})
    })
  }
}

function Result({data,label,editRow}){
  if(!data)return null
  return <section className="science-block" aria-label={label}>
    <p className="muted small">{data.rows.length} {data.rows.length===1?'Zeile':'Zeilen'}{data.truncated?' · Vorschau gekürzt':''}</p>
    <div className="science-table"><table><thead><tr>{data.columns.map((col,i)=><th key={i} scope="col">{col}</th>)}{editRow&&<th scope="col">Aktion</th>}</tr></thead>
      <tbody>{data.rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell==null?<em>NULL</em>:String(cell)}</td>)}{editRow&&<td>{data.editable[i]&&<button type="button" className="btn" aria-label={'Zeile '+(i+1)+' bearbeiten'} onClick={()=>editRow(row)}>Bearbeiten</button>}</td>}</tr>)}</tbody>
    </table></div>
  </section>
}

export default function SqlWorkspace({view,refresh,create,notify,canDataset,initialId}){
  const ask=useSqlWorker()
  const action=useAsync()
  const archive=view.project.data.archived
  const pid=view.project.id
  const files=view.records.filter(record=>record.type==='file'&&record.data.mime===mime)
  const datasets=canDataset?view.records.filter(record=>record.type==='dataset'):[]
  const [active,setActive]=useState(null), [title,setTitle]=useState(''), [createTitle,setCreateTitle]=useState('')
  const [state,setState]=useState(stateEmpty), [tab,setTab]=useState('ui')
  const [table,setTable]=useState(''), [inspect,setInspect]=useState(null)
  const [sql,setSql]=useState(sqlExample), [result,setResult]=useState(null), [executed,setExecuted]=useState(false)
  const [tableName,setTableName]=useState('messungen'), [fields,setFields]=useState([{name:'wert',type:'REAL'}])
  const [values,setValues]=useState({}), [selectedRow,setSelectedRow]=useState(null), [importId,setImportId]=useState(''), [importName,setImportName]=useState('')
  const [resultTitle,setResultTitle]=useState('SQL-Auswertung')

  const dirty=!!active&&(state.changed||title!==active.data.title)
  const discardPrompt='Ungespeicherte Änderungen an der geöffneten Datenbank verwerfen?'
  useUnsavedChanges(dirty,discardPrompt)

  function navigateReady(){
    return !dirty||window.confirm(discardPrompt)
  }
  async function loadTable(name){
    setTable(name)
    setValues({})
    setSelectedRow(null)
    setInspect(null)
    if(name)setInspect(await ask('table',{name}))
  }
  async function loadState(next,preferred){
    setState(next)
    await loadTable(next.tables.includes(preferred)?preferred:next.tables[0]||'')
  }
  async function open(record){
    if(!navigateReady())return
    const response=await fetch(filePath(pid,record.id))
    if(!response.ok)throw new Error('Diese Datenbank konnte nicht geladen werden.')
    const next=await ask('open',{bytes:await response.arrayBuffer()})
    setActive(record)
    setTitle(record.data.title)
    setResult(null)
    setExecuted(false)
    await loadState(next)
  }
  useEffect(()=>{
    const record=files.find(item=>item.id===initialId)
    if(record)action.run(()=>open(record))
  },[initialId])

  async function persist(path,method,payload,name,version){
    const body=new FormData()
    body.append('file',new Blob([payload],{type:mime}),name)
    if(version)body.append('version',String(version))
    return api('/projects/'+pid+'/sql-databases'+path,{method,body})
  }
  async function newDatabase(){
    if(!navigateReady())return
    const filename=createTitle.trim()
    if(!filename)throw new Error('Gib der Datenbank einen Namen.')
    setActive(null)
    const next=await ask('open')
    setState(next)
    setResult(null)
    setExecuted(false)
    const {bytes}=await ask('snapshot')
    const record=await persist('','POST',bytes,/\.sqlite3?$/i.test(filename)?filename:filename+'.sqlite')
    setActive(record)
    setTitle(record.data.title)
    setCreateTitle('')
    await loadState(next)
    await refresh()
    notify('Datenbank im Projekt angelegt.')
  }
  async function commit(){
    const {bytes}=await ask('snapshot')
    const record=await persist('/'+active.id,'PUT',bytes,title.trim(),active.version)
    setActive(record)
    setTitle(record.data.title)
    setState(await ask('saved'))
    await refresh()
    notify('SQLite-Datenbank gespeichert.')
  }
  async function run(){
    if(!sql.trim())return
    const next=await ask('sql',{sql})
    setResult(next.result)
    setExecuted(true)
    await loadState(next,table)
  }
  async function makeTable(){
    const name=tableName.trim(), columns=fields.map(field=>({...field,name:field.name.trim()}))
    if(!identifier.test(name)||columns.some(field=>!identifier.test(field.name)))
      throw new Error('Tabellen- und Spaltennamen brauchen Buchstaben, Ziffern oder Unterstriche und beginnen mit einem Buchstaben oder Unterstrich.')
    if(new Set(columns.map(field=>field.name.toLowerCase())).size!==columns.length)throw new Error('Jeder Spaltenname muss eindeutig sein.')
    const next=await ask('sql',{sql:'CREATE TABLE '+quote(name)+' ("id" INTEGER PRIMARY KEY, '+columns.map(field=>{
      const column=quote(field.name)
      return column+' '+field.type+(field.type==='INTEGER'?" CHECK ("+column+" IS NULL OR typeof("+column+")='integer')":'')
    }).join(', ')+')'})
    await loadState(next,name)
  }
  async function addRow(){
    const editable=inspect.columns.filter(([name,type,pk])=>!(pk===1&&type.toUpperCase()==='INTEGER'&&name==='id'))
    const next=await ask('insert',{name:table,columns:editable.map(([name])=>name),values:editable.map(([name])=>values[name]??null)})
    await loadState(next,table)
  }
  function editRow(row){
    setSelectedRow(row)
    setValues(Object.fromEntries(inspect.result.columns.map((name,i)=>[name,row[i]])))
  }
  function changeCell(name,value){
    setValues(old=>({...old,[name]:value}))
  }
  async function modifyRow(method){
    if(method==='delete'&&!window.confirm('Diese Zeile aus der Arbeitskopie löschen?'))return
    const keyColumns=inspect.columns.filter(column=>column[2]>0).sort((a,b)=>a[2]-b[2])
    const keys=keyColumns.map(([name])=>name)
    const columns=inspect.columns.map(([name])=>name).filter(name=>method==='delete'||values[name]!==selectedRow[inspect.result.columns.indexOf(name)])
    if(method==='update'&&!columns.length)return
    const original=keys.map(name=>selectedRow[inspect.result.columns.indexOf(name)])
    const next=await ask(method,{name:table,keys,original,columns,values:columns.map(name=>values[name]??null)})
    await loadState(next,table)
  }
  async function importSeries(){
    const source=datasets.find(record=>record.id===importId)
    if(!source||!identifier.test(importName.trim()))throw new Error('Wähle eine Messreihe und gib einen gültigen Tabellennamen ein.')
    const {columns,rows}=source.data
    const names=columns.map(({name,unit},index)=>'c'+(index+1)+'_'+(name||'Wert')+(unit?' ['+unit+']':''))
    const types=columns.map(column=>column.kind==='number'?'REAL':'TEXT')
    const next=await ask('import',{name:importName.trim(),columns:names,types,rows:rows.map(row=>columns.map((column,i)=>{
      const value=row[i]
      return value==null||value===''?null:types[i]==='REAL'?numeric(value):value
    }))})
    await loadState(next,importName.trim())
    notify('Messreihe als SQLite-Tabelle übernommen.')
  }
  async function toMeasurements(){
    if(!result?.columns.length||result.columns.length>48||!result.rows.length||!resultTitle.trim())throw new Error('Die Übernahme braucht einen Titel und ein Ergebnis mit 1–48 Spalten.')
    if(result.columns.some(name=>name.length>100)||result.rows.some(row=>row.some(cell=>String(cell??'').length>180)))
      throw new Error('Ein Spaltenname oder Wert ist für Messreihen zu lang. Kürze ihn in der Abfrage.')
    await create('dataset',{title:resultTitle,columns:result.columns.map((name,i)=>({name:name.trim()||'Spalte '+(i+1),unit:''})),
      rows:result.rows.map(row=>row.map(cell=>cell==null?'':String(cell)))})
    notify('SQL-Ergebnis als Projekt-Messreihe gespeichert.')
  }

  return <div className="science-ui">
    <Heading title="SQL-Datenbanken" subtitle="Tabellen im Projekt verwalten und mit SQLite auswerten."/>
    <section className="panel science-card">
      <div className="science-inline"><Field label="Projekt-Datenbank" value={active?.id||''} options={ [['','Datenbank auswählen …'],...files.map(record=>[record.id,record.data.title])] } disabled={action.busy} onChange={id=>{const record=files.find(item=>item.id===id);if(record)action.run(()=>open(record))}}/>
        {active&&<><button type="button" className="btn" disabled={action.busy} onClick={()=>action.run(()=>open(files.find(record=>record.id===active.id)||active))}>Projektstand neu öffnen</button>
          <a className="btn" href={filePath(pid,active.id)}><Download size={15}/> Gespeicherte SQLite-Datei</a></>}</div>
      {!archive&&<form className="science-inline" onSubmit={event=>{event.preventDefault();action.run(newDatabase)}}>
        <Field label="Name der neuen Datenbank" value={createTitle} onChange={setCreateTitle} maxLength={100} disabled={action.busy} required/>
        <button className="btn" disabled={action.busy}><Plus size={16}/> Anlegen</button>
      </form>}
      <p className="muted small">SQL läuft lokal im Browser. Gespeicherte Datenbanken liegen als SQLite-Dateien unter „Dateien“ und lassen sich z. B. im Forschungsbericht verknüpfen.</p>
    </section>
    {action.error&&<p className="error" role="alert">{action.error}</p>}
    {active?<section className="panel science-card">
      <div className="row spread actions">
        <h2><Database size={18}/> {active.data.title}</h2>
        <div className="actions" role="group" aria-label="SQLite-Ansicht">
          <button type="button" className={'btn '+(tab==='ui'?'primary':'')} onClick={()=>setTab('ui')}>Tabellenoberfläche</button>
          <button type="button" className={'btn '+(tab==='sql'?'primary':'')} onClick={()=>setTab('sql')}>SQL-Editor</button>
        </div>
      </div>
      {tab==='ui'?<>
        <div className="science-inline"><Field label="Tabelle oder View" value={table} options={ [['','Tabelle wählen …'],...state.tables] } disabled={action.busy} onChange={name=>action.run(()=>loadTable(name))}/></div>
        <Result label="Tabellenvorschau" data={inspect?.result} editRow={inspect?.result.editable.some(Boolean)?editRow:undefined}/>
        {selectedRow&&<form className="science-block science-form" onSubmit={event=>{event.preventDefault();action.run(()=>modifyRow('update'))}}>
          <h3>Zeile bearbeiten</h3>
          <div className="science-inline">{inspect.columns.map(([name])=><div key={name}>
            <Field label={name+' bearbeiten'} value={values[name]??''} onChange={value=>changeCell(name,value)} disabled={action.busy}/>
            <label className="small"><input type="checkbox" checked={values[name]===null} onChange={event=>changeCell(name,event.target.checked?null:'')}/> NULL</label>
          </div>)}</div>
          <div className="actions"><button className="btn primary" disabled={action.busy}>Änderung übernehmen</button>
            <button type="button" className="btn" disabled={action.busy} onClick={()=>action.run(()=>modifyRow('delete'))}>Zeile löschen</button>
            <button type="button" className="btn" onClick={()=>{setSelectedRow(null);setValues({})}}>Abbrechen</button></div>
        </form>}
        {!selectedRow&&inspect?.columns.length>0&&<details className="science-block"><summary>Zeile hinzufügen</summary>
          <form className="science-inline" onSubmit={event=>{event.preventDefault();action.run(addRow)}}>
            {inspect.columns.filter(([name,type,pk])=>!(pk===1&&type.toUpperCase()==='INTEGER'&&name==='id')).map(([name])=><Field key={name} label={name} value={values[name]??''} onChange={value=>setValues(old=>({...old,[name]:value}))}/>)}
            <button className="btn" disabled={action.busy}>Einfügen</button>
          </form>
        </details>}
        <details className="science-block" open={!state.tables.length||undefined}><summary>Tabelle anlegen</summary>
          <form className="science-form" onSubmit={event=>{event.preventDefault();action.run(makeTable)}}>
            <Field label="Tabellenname" value={tableName} onChange={setTableName} required/>
            {fields.map((field,i)=><div className="science-inline" key={i}>
              <Field label={'Spalte '+(i+1)} value={field.name} onChange={name=>setFields(old=>old.map((item,k)=>k===i?{...item,name}:item))} required/>
              <Field label={'Datentyp '+(i+1)} value={field.type} options={types} onChange={type=>setFields(old=>old.map((item,k)=>k===i?{...item,type}:item))}/>
              <button type="button" className="btn" aria-label={'Spalte '+(i+1)+' entfernen'} disabled={fields.length===1} onClick={()=>setFields(old=>old.filter((_,k)=>k!==i))}>Entfernen</button>
            </div>)}
            <div className="actions"><button type="button" className="btn" disabled={fields.length>=40} onClick={()=>setFields(old=>[...old,{name:'',type:'TEXT'}])}>Weitere Spalte</button><button className="btn" disabled={action.busy}>Tabelle erstellen</button></div>
          </form>
        </details>
        {datasets.length>0&&<details className="science-block"><summary>Projekt-Messreihe als Tabelle importieren</summary>
          <form className="science-inline" onSubmit={event=>{event.preventDefault();action.run(importSeries)}}>
            <Field label="Messreihe" value={importId} options={ [['','Messreihe wählen …'],...datasets.map(record=>[record.id,record.data.title])] } onChange={setImportId}/>
            <Field label="Import-Tabellenname" value={importName} onChange={setImportName} required/>
            <button className="btn" disabled={action.busy||!importId}>Importieren</button>
          </form>
        </details>}
      </>:<>
        <Field type="textarea" label="SQL-Anweisungen" className="sql-editor" rows={8} spellCheck={false} value={sql} onChange={setSql} maxLength={48000}/>
        <div className="actions"><button type="button" className="btn primary" disabled={action.busy||!sql.trim()} onClick={()=>action.run(run)}><Play size={16}/> SQL ausführen</button>
          {executed&&!result&&<span className="muted small" role="status">Anweisungen ausgeführt.</span>}
          {!!result?.rows.length&&<button type="button" className="btn" onClick={()=>download('sql-ergebnis.csv','\uFEFF'+Papa.unparse({fields:result.columns,data:result.rows},{delimiter:';',escapeFormulae:true}),'text/csv;charset=utf-8')}><Download size={15}/> Ergebnis als CSV</button>}
        </div>
        <Result label="SQL-Ergebnis" data={result}/>
        {canDataset&&!archive&&!!result?.rows.length&&<form className="science-inline" onSubmit={event=>{event.preventDefault();action.run(toMeasurements)}}>
          <Field label="Titel der Ergebnis-Messreihe" value={resultTitle} onChange={setResultTitle} maxLength={240} required/>
          <button className="btn" disabled={action.busy}>Angezeigte Zeilen als Messreihe übernehmen</button>
        </form>}
      </>}
      <div className="science-inline science-save">
        {!archive&&<><Field label="Dateiname" value={title} onChange={setTitle} maxLength={120}/><button type="button" className="btn primary" disabled={action.busy||!title.trim()||!state.changed&&title===active.data.title} onClick={()=>action.run(commit)}><Save size={16}/> Im Projekt speichern</button></>}
        <button type="button" className="btn" disabled={action.busy} onClick={()=>action.run(async()=>download(title||'projekt.sqlite',(await ask('snapshot')).bytes,mime))}>Arbeitsstand herunterladen</button>
        {state.changed&&<span className="muted small" role="status">Lokale Änderungen vorhanden</span>}
      </div>
    </section>:<Empty icon={Database}>Lege eine SQLite-Datenbank an oder öffne eine vorhandene Projektdatei.</Empty>}
  </div>
}
