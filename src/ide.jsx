import React,{useEffect,useRef,useState} from 'react'
import { basicSetup,EditorView } from 'codemirror'
import { javascript } from '@codemirror/lang-javascript'
import { python } from '@codemirror/lang-python'
import { java } from '@codemirror/lang-java'
import { cpp } from '@codemirror/lang-cpp'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { json } from '@codemirror/lang-json'
import { CodeXml,Download,FileCode2,Folder,Save } from 'lucide-react'
import { validCodePath } from '../server/code-path.mjs'
import { download,Empty,Field,Heading,Modal,NewButton,Panel,useAsync } from './shared'
import { RecordHistory } from './record-history'

const modes={
  js:['JavaScript',javascript],mjs:['JavaScript',javascript],cjs:['JavaScript',javascript],
  ts:['TypeScript',()=>javascript({typescript:true})],jsx:['JSX',()=>javascript({jsx:true})],
  tsx:['TSX',()=>javascript({typescript:true,jsx:true})],
  py:['Python',python],java:['Java',java],cpp:['C++',cpp],cc:['C++',cpp],hpp:['C++',cpp],
  c:['C',cpp],h:['C / C++',cpp],ino:['Arduino / C++',cpp],
  html:['HTML',html],css:['CSS',css],json:['JSON',json]
}
const modeFor=path=>modes[path.toLowerCase().split('.').at(-1)]||['Text',()=>[]]

function CodeEditor({path,value,readOnly,onChange,onSave}){
  const host=useRef(null)
  const callbacks=useRef({onChange,onSave})
  callbacks.current={onChange,onSave}
  useEffect(()=>{
    const view=new EditorView({
      parent:host.current,
      doc:value,
      extensions:[
        basicSetup,modeFor(path)[1](),EditorView.lineWrapping,
        EditorView.editable.of(!readOnly),
        EditorView.contentAttributes.of({'aria-label':'Quellcode',spellcheck:'false'}),
        EditorView.theme({
          '&':{fontSize:'14px',backgroundColor:'var(--ide-bg)',color:'var(--ide-ink)'},
          '.cm-scroller':{fontFamily:'ui-monospace, SFMono-Regular, Consolas, monospace'},
          '.cm-gutters':{backgroundColor:'var(--ide-gutter)',color:'var(--ide-muted)',borderRight:'1px solid var(--frame)'},
          '.cm-activeLine, .cm-activeLineGutter':{backgroundColor:'var(--ide-highlight)'},
          '.cm-cursor':{borderLeftColor:'var(--ide-ink)'}
        }),
        EditorView.updateListener.of(update=>{
          if(update.docChanged)callbacks.current.onChange(update.state.doc.toString())
        }),
        EditorView.domEventHandlers({
          keydown(event){
            if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){
              event.preventDefault()
              callbacks.current.onSave()
              return true
            }
            return false
          }
        })
      ]
    })
    return ()=>view.destroy()
  },[path,readOnly])
  return <div className="ide-editor" ref={host}/>
}

function fileTree(files){
  const root={folders:new Map(),files:[]}
  for(const file of files){
    const pieces=file.data.title.split('/')
    const name=pieces.pop()
    let level=root
    for(const part of pieces){
      if(!level.folders.has(part))level.folders.set(part,{folders:new Map(),files:[]})
      level=level.folders.get(part)
    }
    level.files.push({name,file})
  }
  return root
}
function FileTree({node,select,selected,drafts}){
  return <ul className="ide-tree">
    {[...node.folders].map(([name,children])=><li key={name}><details open>
      <summary><Folder size={15}/> {name}</summary>
      <FileTree node={children} select={select} selected={selected} drafts={drafts}/>
    </details></li>)}
    {node.files.map(({name,file})=><li key={file.id}><button type="button" className="text-button ide-file" title={file.data.title} aria-current={selected===file.id?'true':undefined} onClick={()=>select(file.id)}>
      <FileCode2 size={15}/><span>{name}</span>{drafts[file.id]&&<span aria-label="Ungespeicherte Änderungen">●</span>}
    </button></li>)}
  </ul>
}

export function IDE({view,user,create,save,remove,refresh,notify,initialFile,edit,allowedRecord}){
  const {project,records}=view
  const [selected,setSelected]=useState(initialFile||'')
  const [tabs,setTabs]=useState(initialFile?[initialFile]:[])
  const [drafts,setDrafts]=useState({})
  const [filter,setFilter]=useState('')
  const [fileDialog,setFileDialog]=useState(null)
  const [reset,setReset]=useState(0)
  const action=useAsync()
  const readOnly=project.data.archived
  const files=records.filter(record=>record.type==='code').sort((a,b)=>a.data.title.localeCompare(b.data.title))
  const active=files.find(file=>file.id===selected)
  const circuits=allowedRecord('sensor')&&active?records.filter(record=>record.type==='sensor'&&
    (record.data.program??record.data.links?.find(id=>records.some(item=>item.id===id&&item.type==='code'&&/\.ino$/i.test(item.data.title))))===active.id):[]
  const draft=drafts[selected]
  const value=draft?.content??active?.data.content??''
  const outdated=!!draft&&active?.version!==draft.version
  function select(id){
    action.setError('')
    setSelected(id)
    setTabs(list=>list.includes(id)?list:[...list,id])
  }
  function clearDraft(id){
    setDrafts(previous=>{
      const next={...previous}
      delete next[id]
      return next
    })
  }
  async function persist(path=active?.data.title){
    if(!active||readOnly||outdated||action.busy)return
    await save('code',{...active.data,title:path,content:value},active)
    clearDraft(active.id)
    setFileDialog(null)
    notify('Code-Datei gespeichert.')
  }
  function submit(){
    if(draft&&!outdated&&!action.busy)action.run(()=>persist())
  }
  return <>
    <Heading title="Code-IDE" subtitle="Code-Dateien gemeinsam im Projekt bearbeiten." actions={!readOnly&&<NewButton onClick={()=>setFileDialog({path:'',rename:false})}>Code-Datei</NewButton>}/>
    <div className="ide-layout">
      <Panel title="Projektdateien" icon={CodeXml}>
        <Field label="Code-Dateien suchen" type="search" value={filter} onChange={setFilter}/>
        {files.length?<FileTree node={fileTree(files.filter(file=>file.data.title.toLowerCase().includes(filter.toLowerCase())))} select={select} selected={selected} drafts={drafts}/>:<Empty>Lege eine Datei an, etwa src/main.py.</Empty>}
      </Panel>
      <Panel title={active?.data.title||'Editor'} extra="ide-main">
        {tabs.length>0&&<div className="tabs ide-tabs" aria-label="Geöffnete Dateien">{tabs.map(id=>{
          const file=files.find(record=>record.id===id)
          return file&&<button type="button" key={id} className={id===selected?'selected':''} aria-pressed={id===selected} onClick={()=>select(id)}>
            {file.data.title.split('/').at(-1)}{drafts[id]?' ●':''}
          </button>
        })}</div>}
        {active?<>
          {circuits.length>0&&<div className="actions">
            {circuits.map(record=><button type="button" className="btn" key={record.id} onClick={()=>{
              if(!Object.keys(drafts).length||window.confirm('Code-IDE mit ungespeicherten Änderungen verlassen?'))edit('sensor',record)
            }}>Zur Schaltung · {record.data.title}</button>)}
          </div>}
          <div className="toolbar">
            <span className="badge">{modeFor(active.data.title)[0]}</span>
            <div className="actions">
              <button type="button" className="btn" onClick={()=>download(active.data.title.split('/').at(-1),value,'text/plain;charset=utf-8')}><Download size={16}/> Datei</button>
              {!readOnly&&<>
                <button type="button" className="btn" disabled={action.busy||outdated} onClick={()=>setFileDialog({path:active.data.title,rename:true})}>Umbenennen</button>
                <button type="button" className="btn" disabled={action.busy||outdated||!!draft} onClick={()=>{
                  if(window.confirm('Diese Code-Datei aus dem Arbeitsstand entfernen?'))action.run(async()=>{
                    await remove(active)
                    setTabs(previous=>previous.filter(id=>id!==active.id))
                    setSelected('')
                  })
                }}>Entfernen</button>
                <button type="button" className="btn primary" disabled={action.busy||outdated||!draft} onClick={submit}><Save size={16}/> Speichern</button>
              </>}
            </div>
          </div>
          {outdated&&<div className="message">
            Die Datei wurde inzwischen geändert. Du kannst deinen Entwurf sichern, indem du ihn herunterlädst.
            <button type="button" className="btn" onClick={()=>{clearDraft(active.id);setReset(previous=>previous+1)}}>Aktuellen Stand laden</button>
          </div>}
          <CodeEditor key={active.id+':'+(draft?.version??active.version)+':'+reset} path={active.data.title} value={value} readOnly={readOnly} onSave={submit} onChange={content=>{
            setDrafts(previous=>({...previous,[active.id]:{content,version:previous[active.id]?.version??active.version}}))
          }}/>
          <RecordHistory key={active.id+':'+active.version} project={project} record={active} onRestore={user.role!=='student'&&!draft?async()=>{await refresh()}:null}/>
        </>:<Empty icon={CodeXml}>Wähle eine Code-Datei aus der Liste.</Empty>}
        {action.error&&!fileDialog&&<p className="error" role="alert">{action.error}</p>}
      </Panel>
    </div>
    {fileDialog&&<Modal module="ide" title={fileDialog.rename?'Code-Datei umbenennen':'Neue Code-Datei'} close={()=>{action.setError('');setFileDialog(null)}}>
      <form className="form" onSubmit={event=>{
        event.preventDefault()
        action.run(async()=>{
          const path=fileDialog.path.trim()
          if(!validCodePath(path))throw new Error('Gib einen gültigen Pfad ein, zum Beispiel src/main.py.')
          if(fileDialog.rename){await persist(path);return}
          const file=await create('code',{title:path,content:''})
          select(file.id)
          setFileDialog(null)
        })
      }}>
        <Field label="Dateipfad" value={fileDialog.path} onChange={path=>setFileDialog(previous=>({...previous,path}))} placeholder="src/main.py" maxLength={180} required/>
        {action.error&&<p className="error" role="alert">{action.error}</p>}
        <button className="btn primary" disabled={action.busy}>{fileDialog.rename?'Speichern':'Datei anlegen'}</button>
      </form>
    </Modal>}
  </>
}
