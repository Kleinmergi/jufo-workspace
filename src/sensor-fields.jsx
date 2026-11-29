import React,{useState} from 'react'
import { Cpu,Trash2 } from 'lucide-react'
import { sensorBoards,sensorTemplate,standardSensors } from '../server/sensor-templates.mjs'
import { blankCircuit,lightCircuit } from '../server/circuit-schema.mjs'
import { Field,IconButton } from './shared'

export const sensorStages=['Entwurf','Prototyp','Erprobt']
export const sensorTextFields=[
  ['purpose','Messgröße und Einsatzzweck'],['hardware','Bauteile und Geräte'],['interface','Schnittstelle und Datenformat'],
  ['range','Messbereich'],['resolution','Auflösung'],['uncertainty','Unsicherheit / Herstellerangabe'],
  ['calibration','Kalibrierung und Referenz'],['sampling','Messintervall und Aufzeichnung'],['tests','Funktionsprüfung und Beobachtungen']
]
export function SensorTemplatePicker({disabled,allowSketch,onApply,onSketch}){
  const [board,setBoard]=useState('esp32')
  const [sensor,setSensor]=useState('blank')
  const [applied,setApplied]=useState(null)
  const [includeSketch,setIncludeSketch]=useState(false)

  function apply(){
    const template=sensorTemplate(board,sensor)
    const simulation=board==='uno'&&sensor==='ldr'?lightCircuit():blankCircuit(board)
    onApply({...template.data,simulation})
    const selection={board,sensor}
    setApplied({...selection,title:template.data.title})
    setIncludeSketch(allowSketch)
    onSketch(allowSketch?selection:null)
  }

  return <details className="task-details">
    <summary>Mit einer Vorlage starten</summary>
    <div className="form">
      <div className="form-grid">
        <Field label="Mikrocontroller" options={sensorBoards} value={board} onChange={setBoard} disabled={disabled}/>
        <Field label="Sensor" options={standardSensors} value={sensor} onChange={setSensor} disabled={disabled}/>
      </div>
      <p className="muted small">Die Vorlage füllt den Anschlussplan und die Messfelder aus. Du kannst alles vor dem Speichern anpassen.</p>
      <button className="btn" type="button" disabled={disabled} onClick={apply}><Cpu size={16}/> Vorlage übernehmen</button>
      {applied&&<div role="status" className="muted small">Übernommen: {applied.title}</div>}
      {applied&&allowSketch&&<>
        <Field label="Arduino-Sketch in der Code-IDE anlegen und verknüpfen" type="checkbox" value={includeSketch} onChange={checked=>{setIncludeSketch(checked);onSketch(checked?{board:applied.board,sensor:applied.sensor}:null)}} disabled={disabled}/>
        {includeSketch&&<p className="muted small">Wenn du Pins im Anschlussplan änderst, passe sie auch im Sketch an. Zum Übertragen auf das Board öffnest du den Sketch in der Arduino IDE.</p>}
      </>}
    </div>
  </details>
}
export function SensorFields({data,change,disabled,input}){
  const pins=data.pins||[]
  return <>
    {input('stage','Stand','text',{options:sensorStages})}
    <div className="form-grid">{sensorTextFields.map(([key,label])=>input(key,label,'textarea',{rows:2}))}</div>
    <fieldset className="form measurement-sensor-pins">
      <legend>Anschlussplan</legend>
      {pins.map((pin,index)=><div key={index} className="form-grid">
        {[['from','Signal / Bauteil'],['to','Ziel / Pin'],['note','Hinweis']].map(([key,label])=><Field key={key} label={label+' '+(index+1)} value={pin[key]} disabled={disabled} onChange={value=>change('pins',pins.map((row,i)=>i===index?{...row,[key]:value}:row))}/>)}
        {!disabled&&<IconButton icon={Trash2} label={'Anschluss '+(index+1)+' entfernen'} onClick={()=>change('pins',pins.filter((_,i)=>i!==index))}/>}
      </div>)}
      {!disabled&&<button type="button" className="btn" disabled={pins.length>=60} onClick={()=>change('pins',[...pins,{from:'',to:'',note:''}])}>Anschluss hinzufügen</button>}
    </fieldset>
  </>
}
