import React,{useEffect,useRef,useState} from 'react'
import Papa from 'papaparse'
import { ArrowLeft, ArrowRight, BookOpen, Download, FlaskConical, Pause, Play, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { download, Heading, number } from './shared'
import { addSceneObject, defaultScene, scenes, validateScene } from './scene-models'
import { drawScene, simulate } from './scene-engines'
import './scene-lab.css'

const subjects=Object.keys(scenes)
const links={
  physics:'https://brm.io/matter-js/docs/',
  astronomy:'https://github.com/cosinekitty/astronomy',
  biology:'https://github.com/littleredcomputer/odex-js',
  chemistry:'https://github.com/littleredcomputer/odex-js'
}

function restored(userId,subject){
  try{
    const saved=localStorage.getItem('jufo-scene:'+userId+':'+subject)
    if(saved)return validateScene(JSON.parse(saved),subject)
  }catch{/* Open the example if stored settings are unavailable. */}
  return defaultScene(subject)
}

function Parameter({id,field,value,onChange,objects}){
  let options=field.options
  if(field.kind==='body')options=[['','Körper wählen …'],...objects.filter(object=>['ball','box'].includes(object.type)).map(object=>[object.id,object.name])]
  return <label className="scene-field">
    <span>{field.label}</span>
    {options?<select value={value??''} onChange={event=>onChange(id,event.target.value)}>
      {options.map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select>:<input type={field.kind} min={field.kind==='date'?'1900-01-01':field.min} max={field.kind==='date'?'2099-12-31':field.max}
      step={field.step} value={value??''} maxLength={field.kind==='text'?60:undefined}
      onChange={event=>onChange(id,field.kind==='number'&&event.target.value!==''?event.target.valueAsNumber:event.target.value)}/>}
  </label>
}

function SceneWorkbench({subject,userId}){
  const definition=scenes[subject]
  const [scene,setScene]=useState(()=>restored(userId,subject))
  const [result,setResult]=useState(()=>simulate(scene))
  const [source,setSource]=useState(()=>JSON.stringify(scene,null,2))
  const [kind,setKind]=useState(Object.keys(definition.types)[0])
  const [selected,setSelected]=useState(scene.objects[0].id)
  const [index,setIndex]=useState(0),[running,setRunning]=useState(false),[error,setError]=useState('')
  const canvas=useRef(null), visualPanel=useRef(null)
  const last=result.frames.length-1
  const frame=result.frames[index]||result.frames[0]
  const object=scene.objects.find(item=>item.id===selected)
  const bodyCount=scene.objects.filter(item=>item.type==='planet').length
  const canAdd=scene.objects.length<16&&(subject!=='astronomy'||bodyCount<8)&&(kind!=='tether'||scene.objects.some(item=>['ball','box'].includes(item.type)))
  const [changed,setChanged]=useState(false)

  useEffect(()=>{
    if(canvas.current)drawScene(canvas.current,result,index)
  },[result,index])

  useEffect(()=>{
    if(!running)return
    let token,start
    const startIndex=index
    const realDuration=subject==='physics'?result.frames.at(-1).time*1000:12000
    function step(now){
      start??=now
      const next=Math.min(last,startIndex+Math.floor((now-start)/realDuration*last))
      setIndex(next)
      if(next===last)setRunning(false)
      else token=requestAnimationFrame(step)
    }
    token=requestAnimationFrame(step)
    return ()=>cancelAnimationFrame(token)
  },[running,result,last,subject])

  function update(next){
    setScene(next)
    setSource(JSON.stringify(next,null,2))
    setChanged(true)
    setRunning(false)
    setError('')
  }

  function apply(input,play){
    try{
      const normalized=validateScene(input,subject)
      const computed=simulate(normalized)
      setScene(normalized)
      setSource(JSON.stringify(normalized,null,2))
      setResult(computed)
      setIndex(0)
      setRunning(play)
      setChanged(false)
      setError('')
      if(!normalized.objects.some(item=>item.id===selected))setSelected(normalized.objects[0].id)
      try{localStorage.setItem('jufo-scene:'+userId+':'+subject,JSON.stringify(normalized))}catch{/* The applied scene remains usable in this tab. */}
      if(play&&window.matchMedia('(max-width: 820px)').matches)visualPanel.current?.scrollIntoView({block:'start'})
    }catch(error){setError(error.message||'Die Szene konnte nicht berechnet werden.')}
  }

  function importSource(){
    try{apply(JSON.parse(source),false)}
    catch{setError('Der Szenen-Code enthält ungültiges JSON. Prüfe Anführungszeichen, Kommas und Klammern.')}
  }

  function toggle(){
    if(changed){apply(scene,true);return}
    if(running){setRunning(false);return}
    if(index>=last)setIndex(0)
    setRunning(true)
  }

  function add(){
    const next=addSceneObject(scene,kind)
    update(next)
    setSelected(next.objects.at(-1).id)
  }

  function editObject(key,value){
    const patch=key==='body'?{[key]:value,name:documentedPlanet(value)}:{[key]:value}
    update({...scene,objects:scene.objects.map(item=>item.id===selected?{...item,...patch}:item)})
  }

  function remove(){
    const objects=scene.objects.filter(item=>item.id!==selected&&item.target!==selected)
    if(!objects.length)return
    update({...scene,objects})
    setSelected(objects[0].id)
  }

  function exportData(){
    const first=result.frames[0]
    const date=first.date?['Datum (UTC)']:[]
    const total=first.extra?[first.extra[0]+' ('+first.extra[2]+')']:[]
    const rows=result.frames.flatMap(frame=>frame.measurements.map(({name,values})=>[
      frame.time,...(frame.date?[frame.date]:[]),name,...values,...(frame.extra?[frame.extra[1]]:[])
    ]))
    download(subject+'-messreihe.csv','\uFEFF'+Papa.unparse({fields:[result.timeLabel,...date,'Objekt',...result.headers,...total],data:rows},
      {delimiter:';',escapeFormulae:/^[=+@\-\t\r]/}),'text/csv;charset=utf-8')
  }

  return <>
    <div className="scene-grid">
      <section className="panel scene-panel scene-editor" aria-label="Szene und Parameter">
        <h2>Szene aufbauen</h2>
        <div className="scene-fields">{Object.entries(definition.fields).map(([id,field])=><Parameter key={id} id={id} field={field}
          value={scene.settings[id]} onChange={(key,value)=>update({...scene,settings:{...scene.settings,[key]:value}})}/>)}</div>
        <div className="scene-add">
          <label className="scene-field"><span>Baustein</span><select value={kind} onChange={event=>setKind(event.target.value)}>
            {Object.entries(definition.types).map(([id,type])=><option key={id} value={id}>{type.label}</option>)}
          </select></label>
          <button type="button" className="btn primary" disabled={!canAdd} onClick={add}><Plus size={16}/> Hinzufügen</button>
        </div>
        <div className="scene-objects" aria-label="Bausteine der Szene">
          {scene.objects.map(item=><button type="button" key={item.id} className="btn" aria-pressed={selected===item.id}
            onClick={()=>setSelected(item.id)}>{item.name}</button>)}
        </div>
        {object&&<div className="scene-inspector">
          <div className="row spread"><h3>{definition.types[object.type].label}</h3>
            <button type="button" className="btn" aria-label="Ausgewählten Baustein entfernen"
              disabled={scene.objects.filter(item=>item.id!==selected&&item.target!==selected).length===0}
              onClick={remove}><Trash2 size={16}/></button></div>
          <div className="scene-fields">
            <Parameter id="name" field={{label:'Name',kind:'text'}} value={object.name} onChange={editObject}/>
            {Object.entries(definition.types[object.type].fields).map(([id,field])=><Parameter key={id} id={id}
              field={field} value={object[id]} objects={scene.objects} onChange={editObject}/>)}
          </div>
        </div>}
        {changed&&<button type="button" className="btn" onClick={()=>apply(scene,true)}><Play size={16}/> Änderungen testen</button>}
      </section>
      <section ref={visualPanel} className="panel scene-panel scene-visual" aria-label="Simulation und Messwerte">
        <div className="row spread actions"><h2>Simulation</h2><span className="muted small">{definition.engine}</span></div>
        <canvas ref={canvas} width={result.width} height={result.height} aria-label={definition.topic} role="img"/>
        <div className="actions">
          <button type="button" className="btn primary" onClick={toggle}>
            {running?<Pause size={16}/>:<Play size={16}/>} {running?'Pause':changed?'Szene berechnen und starten':'Start'}
          </button>
          <button type="button" className="btn" onClick={()=>{setRunning(false);setIndex(0)}}><RotateCcw size={15}/> Zeit zurück</button>
          <button type="button" className="btn" disabled={changed} onClick={exportData}><Download size={15}/> Messreihe als CSV</button>
        </div>
        {error&&<p role="alert" className="error">{error}</p>}
        {changed&&<p className="small muted">Starte die geänderte Szene, um die Messwerte zu aktualisieren.</p>}
        <label className="scene-field"><span>{result.timeLabel} · {number.format(frame.time)}{frame.date?' · '+frame.date:''}</span>
          <input type="range" min="0" max={last} value={index} aria-label="Simulationszeit wählen" onChange={event=>{setRunning(false);setIndex(Number(event.target.value))}}/>
        </label>
        {frame.measurements.length>0&&<div className="scene-table"><table>
          <thead><tr><th scope="col">Objekt</th>{result.headers.map(header=><th key={header} scope="col">{header}</th>)}</tr></thead>
          <tbody>{frame.measurements.map((row,i)=><tr key={i}><th scope="row"><i aria-hidden="true" className="scene-swatch" style={{background:row.color}}/> {row.name}</th>
            {row.values.map((value,j)=><td key={j}>{number.format(value)}</td>)}</tr>)}</tbody>
        </table></div>}
        {frame.extra&&<p className="small muted">{frame.extra[0]} <strong>{number.format(frame.extra[1])} {frame.extra[2]}</strong></p>}
      </section>
    </div>
    <details className="panel scene-panel scene-source">
      <summary>Szenen-Code (JSON)</summary>
      <p className="small muted">Ein Eintrag in <code>objects</code> entspricht einem Baustein. Kopiere einen vorhandenen Eintrag, gib ihm eine neue <code>id</code> und ändere seine Werte.</p>
      <textarea aria-label="Szenen-Code" spellCheck={false} rows={13} maxLength={20000} value={source} onChange={event=>setSource(event.target.value)}/>
      <div className="actions">
        <button type="button" className="btn primary" onClick={importSource}>Szenen-Code anwenden</button>
        <button type="button" className="btn" onClick={()=>download(subject+'-szene.json',source,'application/json')}><Download size={15}/> Szene speichern</button>
        <button type="button" className="btn" onClick={()=>{if(window.confirm('Die Vorlage wiederherstellen und die aktuelle Szene ersetzen?'))apply(defaultScene(subject),false)}}>Vorlage wiederherstellen</button>
      </div>
      {error&&<p className="small muted">Die Fehlermeldung steht bei den Simulationssteuerungen.</p>}
    </details>
  </>
}

function documentedPlanet(value){
  return scenes.astronomy.types.planet.fields.body.options.find(([id])=>id===value)?.[1]??value
}

export default function SceneLab({userId}){
  const [subject,setSubject]=useState(subjects[0])
  const touch=useRef(null)
  const definition=scenes[subject]
  function move(offset){
    setSubject(subjects[(subjects.indexOf(subject)+offset+subjects.length)%subjects.length])
  }
  return <div className="scene-lab">
    <Heading title="Simulationslabor" icon={FlaskConical} subtitle="Bausteine einsetzen, Parameter verändern und Messreihen vergleichen."
      actions={<a className="btn" href="#werkzeuge/simulation-code">Freier JavaScript-Editor</a>}/>
    <section className="panel scene-panel scene-guide" aria-label="Versuchsanleitungen"
      onTouchStart={event=>{const finger=event.touches[0];touch.current=event.touches.length===1?[finger.clientX,finger.clientY]:null}}
      onTouchCancel={()=>{touch.current=null}}
      onTouchEnd={event=>{
        if(!touch.current)return
        const finger=event.changedTouches[0]
        const dx=finger.clientX-touch.current[0],dy=finger.clientY-touch.current[1]
        touch.current=null
        if(Math.abs(dx)>50&&Math.abs(dx)>1.5*Math.abs(dy))move(dx<0?1:-1)
      }}>
      <div className="row spread actions">
        <div className="actions" role="group" aria-label="Wissenschaft wählen">
          {subjects.map(id=><button type="button" className="btn" key={id} aria-pressed={id===subject} onClick={()=>setSubject(id)}>{scenes[id].title}</button>)}
        </div>
        <div className="actions">
          <button type="button" className="btn" aria-label="Vorheriges Fach" onClick={()=>move(-1)}><ArrowLeft size={16}/></button>
          <button type="button" className="btn" aria-label="Nächstes Fach" onClick={()=>move(1)}><ArrowRight size={16}/></button>
        </div>
      </div>
      <h2>{definition.topic}</h2><p>{definition.task}</p>
      <p className="small muted">{definition.model}</p>
      <a className="small" href={links[subject]} target="_blank" rel="noopener noreferrer"><BookOpen size={14}/> {definition.engine} – Dokumentation</a>
    </section>
    <SceneWorkbench key={subject} subject={subject} userId={userId}/>
  </div>
}
