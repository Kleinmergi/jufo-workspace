import React from 'react'
import { Field, useAsync } from './shared'
import { columnLabel,fieldKinds } from '../server/measurement-schema.mjs'

export function MeasurementField({column,label=columnLabel(column),value,onChange,disabled}){
  if(column.kind==='choice')return <Field label={label} value={value} onChange={onChange} disabled={disabled} options={[[ '', '—'],...(column.choices||[])]}/>
  const type=['date','time'].includes(column.kind)?column.kind:'text'
  return <Field label={label} type={type} value={value} onChange={onChange} disabled={disabled} inputMode={!column.kind||column.kind==='number'?'decimal':undefined} maxLength={180}/>
}

export function SchemaEditor({columns,change,disabled,move,remove}){
  return <div className="measurement-schema">
    {columns.map((column,index)=>{
      const field=(key,value)=>change(columns.map((c,i)=>i===index?{...c,[key]:value}:c))
      return <fieldset key={index} className="form">
        <legend>{column.name||'Feld '+(index+1)}</legend>
        <div className="form-grid">
          <Field label="Feldname" value={column.name} onChange={value=>field('name',value)} disabled={disabled} maxLength={100}/>
          <Field label="Eingabetyp" value={column.kind||''} onChange={value=>field('kind',value)} disabled={disabled} options={[[ '', 'Freie Eingabe'],...Object.entries(fieldKinds)]}/>
          <Field label="Einheit" value={column.unit} onChange={value=>field('unit',value)} disabled={disabled} maxLength={40}/>
          {(!column.kind||column.kind==='number')&&<>
            <Field label="Auflösung des Geräts" value={column.resolution} onChange={value=>field('resolution',value)} disabled={disabled} inputMode="decimal" placeholder="z. B. 0,1"/>
            <Field label="Standardunsicherheit (±)" value={column.uncertainty} onChange={value=>field('uncertainty',value)} disabled={disabled} inputMode="decimal" placeholder="z. B. 0,05"/>
          </>}
          {column.kind==='choice'&&<Field label="Auswahlwerte, einer pro Zeile" type="textarea" value={column.choicesText??column.choices?.join('\n')??''} onChange={value=>field('choicesText',value)} disabled={disabled}/>}
          <Field label="Pflichtfeld" type="checkbox" value={column.required} onChange={value=>field('required',value)} disabled={disabled}/>
          <Field label="Bei Wiederholung übernehmen" type="checkbox" value={column.repeat} onChange={value=>field('repeat',value)} disabled={disabled}/>
        </div>
        {!disabled&&<div className="actions">
          <button className="btn" type="button" aria-label={column.name+' nach oben'} disabled={index===0} onClick={()=>move(index,index-1)}>Nach oben</button>
          <button className="btn" type="button" aria-label={column.name+' nach unten'} disabled={index===columns.length-1} onClick={()=>move(index,index+1)}>Nach unten</button>
          {columns.length>1&&<button className="btn" type="button" aria-label={column.name+' entfernen'} onClick={()=>remove(index)}>Entfernen</button>}
        </div>}
      </fieldset>
    })}
  </div>
}

export function prepareColumns(columns){
  return columns.map(({choicesText,...column})=>({...column,choices:choicesText===undefined?column.choices:choicesText.split(/\r?\n/).map(value=>value.trim()).filter(Boolean)}))
}

export const skyColumns=[
  {name:'Standort',kind:'text',required:true,repeat:true},
  {name:'Datum',kind:'date',required:true},
  {name:'Uhrzeit',kind:'time',required:true},
  {name:'Bewölkung',kind:'number',unit:'%'},
  {name:'Weihnachtsbeleuchtung',kind:'choice',choices:['an','aus'],required:true},
  {name:'Belichtungszeit',kind:'number',unit:'s',repeat:true},
  {name:'Verstärkung / ISO',kind:'text',repeat:true},
  {name:'Aufnahmedatei',kind:'text'},
  {name:'Himmelshelligkeit',kind:'number',unit:'mag/arcsec²'}
]

export function DeleteMeasurement({record,remove,notify}){
  const action=useAsync()
  const label=record.type==='file'?'Rohdatei':'Messreihe'
  return <>
    <button className="btn danger" type="button" disabled={action.busy} aria-label={record.data.title+' löschen'} onClick={()=>{
      if(!window.confirm(label+' „'+record.data.title+'“ dauerhaft löschen?'))return
      action.run(async()=>{await remove(record);notify(label+' gelöscht.')})
    }}>{action.busy?'Wird gelöscht …':'Löschen'}</button>
    {action.error&&<p className="error" role="alert">{action.error}</p>}
  </>
}
