import React from 'react'
import { Trash2 } from 'lucide-react'
import { Field,IconButton } from './shared'

export const sensorStages=['Entwurf','Prototyp','Erprobt']
export const sensorTextFields=[
  ['purpose','Messgröße und Einsatzzweck'],['hardware','Bauteile und Geräte'],['interface','Schnittstelle und Datenformat'],
  ['range','Messbereich'],['resolution','Auflösung'],['uncertainty','Unsicherheit / Herstellerangabe'],
  ['calibration','Kalibrierung und Referenz'],['sampling','Messintervall und Aufzeichnung'],['tests','Funktionsprüfung und Beobachtungen']
]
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
