import React,{useRef,useState} from 'react'
import { Field, number } from './shared'
import { columnLabel, numeric } from '../server/measurement-schema.mjs'

const types={table:'Tabelle',diagram:'Diagramm',text:'Textbereich'}
export const defaultProtocol=[{type:'table',title:'Messwerte',lines:12},{type:'text',title:'Beobachtungen',hint:'',text:'',lines:4}]
const grid=Array.from({length:6},(_,i)=>i/5)
const axisName=(key,columns)=>key==='index'?'Messung Nr.':columnLabel(columns[Number(key)]||{name:'Messwert'})

function Diagram({block,data,blank}){
  const points=blank?[]:data.rows.flatMap((row,index)=>{
    const x=block.x==='index'?index+1:numeric(row[Number(block.x)])
    const y=numeric(row[Number(block.y)])
    return x===null||y===null?[]:[[x,y]]
  })
  function range(axis,start,end){
    if(!points.length)return [start,end]
    const values=points.map(point=>point[axis])
    const low=Math.min(...values),high=Math.max(...values)
    return low===high?[low-1,high+1]:[low,high]
  }
  const [x0,x1]=range(0,0,5),[y0,y1]=range(1,0,5)
  return <svg className="protocol-plot" viewBox="0 0 640 230" role="img" aria-label="Messdiagramm">
    <rect width="640" height="230" fill="white"/>
    {grid.map(fraction=><g key={fraction} fontSize="11" fill="#263643">
      <path d={'M '+(70+540*fraction)+' 20 v 160 M 70 '+(180-160*fraction)+' h 540'} stroke="#c3ccd4" fill="none"/>
      {!!points.length&&<><text x={70+540*fraction} y="196" textAnchor="middle">{number.format(x0+(x1-x0)*fraction)}</text><text x="65" y={184-160*fraction} textAnchor="end">{number.format(y0+(y1-y0)*fraction)}</text></>}
    </g>)}
    <path d="M70 20 V180 H610" fill="none" stroke="#263643"/>
    <text x="340" y="221" textAnchor="middle" fill="#263643">{axisName(block.x,data.columns)}</text>
    <text transform="translate(14 100) rotate(-90)" textAnchor="middle" fill="#263643">{axisName(block.y,data.columns)}</text>
    {points.map(([x,y],index)=><circle key={index} cx={70+540*(x-x0)/(x1-x0)} cy={180-160*(y-y0)/(y1-y0)} r="3" fill="#166e52"/>)}
  </svg>
}

export default function MeasurementProtocol({data,change,disabled,editSchema,renderTable,exportTemplate}){
  const [view,setView]=useState('design'),[printError,setPrintError]=useState(''),[preview,setPreview]=useState(false)
  const sheet=useRef()
  const blocks=data.protocol??defaultProtocol
  const axisOptions=data.columns.flatMap((field,index)=>!field.kind||field.kind==='number'?[[String(index),columnLabel(field)]]:[])
  function update(index,values){change('protocol',blocks.map((block,i)=>i===index?{...block,...values}:block))}
  function move(index,to){change('protocol',blocks.map((block,i)=>i===index?blocks[to]:i===to?blocks[index]:block))}
  function fill(){
    const table=blocks.find(block=>block.type==='table')
    if(table&&!disabled){
      const size=Math.max(1,Math.min(50,Number(table.lines)||12))
      const missing=Math.max(0,size-data.rows.length)
      if(missing)change('rows',[...data.rows,...Array.from({length:missing},()=>data.columns.map(()=>''))])
    }
    setView('fill')
  }
  function add(type){
    change('protocol',[...blocks,{type,title:types[type],...(type==='diagram'?{x:'index',y:axisOptions[0]?.[0]??''}:type==='table'?{lines:12}:{text:'',hint:'',lines:4})}])
  }
  function print(){
    setPrintError('')
    const paper=window.open('','_blank')
    if(!paper){setPrintError('Erlaube ein neues Fenster für die Druckansicht.');return}
    paper.opener=null
    const doc=paper.document
    doc.title=data.title||'Messprotokoll'
    const css=doc.createElement('style')
    css.textContent='@page{size:A4 portrait;margin:13mm}body{font:13px system-ui;color:#17212b}section{margin:0 0 14px}h2{break-after:avoid;font-size:16px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #596571;padding:6px;overflow-wrap:anywhere}td{height:18px}thead{display:table-header-group}tr{break-inside:avoid}svg{width:100%;break-inside:avoid}.protocol-line{height:24px;border-bottom:1px solid #aeb8bf}.protocol-text{white-space:pre-wrap;overflow-wrap:anywhere}@media print{button{display:none}}'
    doc.head.append(css)
    const button=doc.createElement('button')
    button.textContent='Drucken / als PDF speichern'
    button.onclick=()=>paper.print()
    doc.body.append(button,doc.importNode(sheet.current,true))
    doc.body.lastElementChild.hidden=false
  }
  const filled=view==='fill'
  return <div className="form">
    <div className="actions" aria-label="Protokollansicht">
      {!disabled&&<button type="button" className="btn" onClick={editSchema}>Messgrößen festlegen</button>}
      <button type="button" className="btn" aria-pressed={!filled} onClick={()=>setView('design')}>Protokoll gestalten</button>
      <button type="button" className="btn" aria-pressed={filled} onClick={fill}>Digital ausfüllen</button>
    </div>
    {!filled&&!disabled&&<div className="actions">
      {Object.entries(types).map(([type,title])=><button type="button" key={type} className="btn" disabled={blocks.length>=16||type==='diagram'&&!axisOptions.length} onClick={()=>add(type)}>{title} hinzufügen</button>)}
    </div>}
    {!blocks.length&&<p>Füge einen Block zum Messprotokoll hinzu.</p>}
    {blocks.map((block,index)=><section className="panel form" key={index}>
      {!filled&&!disabled?<><Field label={types[block.type]+' – Überschrift'} value={block.title} maxLength={100} onChange={title=>update(index,{title})}/>
        {block.type==='diagram'?<div className="form-grid">
          <Field label="X-Achse" options={ [['index','Messung Nr.'],...axisOptions] } value={block.x} onChange={x=>update(index,{x})}/>
          <Field label="Y-Achse" options={ [['','Messgröße wählen'],...axisOptions] } value={block.y} onChange={y=>update(index,{y})}/>
        </div>:<Field label="Zeilen auf dem Ausdruck" type="number" min={1} max={50} value={block.lines} onChange={lines=>update(index,{lines})}/>}
        {block.type==='text'&&<Field label="Arbeitsauftrag / Hinweis" type="textarea" maxLength={1000} value={block.hint} onChange={hint=>update(index,{hint})}/>}
        <div className="actions">
          <button type="button" className="btn" disabled={!index} onClick={()=>move(index,index-1)}>Nach oben</button>
          <button type="button" className="btn" disabled={index===blocks.length-1} onClick={()=>move(index,index+1)}>Nach unten</button>
          <button type="button" className="btn" onClick={()=>{if(!block.text||window.confirm('Textbereich mit Einträgen entfernen?'))change('protocol',blocks.filter((_,i)=>i!==index))}}>Block entfernen</button>
        </div>
      </>:<><h3>{block.title||types[block.type]}</h3>
        {block.type==='table'&&renderTable()}
        {block.type==='diagram'&&<Diagram block={block} data={data}/>}
        {block.type==='text'&&<><p>{block.hint}</p><Field label="Eintrag" type="textarea" maxLength={6000} disabled={disabled} value={block.text} onChange={text=>update(index,{text})}/></>}
      </>}
    </section>)}
    <div className="actions">
      <button type="button" className="btn" aria-expanded={preview} onClick={()=>setPreview(!preview)}>Seitenvorschau</button>
      <button type="button" className="btn primary" disabled={!blocks.length} onClick={print}>{filled?'Ausgefülltes Protokoll drucken':'Leeres Protokoll drucken'}</button>
      <button type="button" className="btn" onClick={exportTemplate}>CSV-Vorlage</button>
    </div>
    {printError&&<p role="alert">{printError}</p>}
    <div className="protocol-sheet" hidden={!preview} ref={sheet}><h1>{data.title||'Messprotokoll'}</h1>
      <p>Name / Team _____________________ · Datum __________ · Ort __________________</p>
      {blocks.map((block,index)=><section key={index}><h2>{block.title||types[block.type]}</h2>
        {block.type==='table'&&<table><thead><tr><th>Nr.</th>{data.columns.map((field,i)=><th key={i}>{columnLabel(field)}</th>)}</tr></thead>
          <tbody>{Array.from({length:filled?Math.max(1,data.rows.length):Math.max(1,Math.min(50,Number(block.lines)||12))},(_,i)=>
            <tr key={i}><th>{i+1}</th>{data.columns.map((_,j)=><td key={j}>{filled?data.rows[i]?.[j]:''}</td>)}</tr>)}</tbody></table>}
        {block.type==='diagram'&&<Diagram block={block} data={data} blank={!filled}/>}
        {block.type==='text'&&<>{block.hint&&<p className="protocol-text">{block.hint}</p>}{filled?<p className="protocol-text">{block.text}</p>:
          Array.from({length:Math.max(1,Math.min(50,Number(block.lines)||4))},(_,i)=><div className="protocol-line" key={i}/>)}</>}
      </section>)}
    </div>
  </div>
}
