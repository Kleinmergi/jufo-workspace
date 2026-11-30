import { hardwareParts } from './hardware-parts.mjs'
import { cleanCircuit } from './circuit-schema.mjs'

const sensor=(name,protocol,value,unit='')=>({type:'sensor',name,protocol,value,unit,address:64,register:0})
export const standardParts=[
  {id:'ldr',name:'Fotowiderstand',detail:'Widerstand ändert sich mit dem Licht',part:{type:'ldr',value:50}},
  {id:'resistor',name:'Widerstand',detail:'10 kΩ · anpassbar',part:{type:'resistor',value:10000}},
  {id:'led',name:'LED',detail:'Anode und Kathode',part:{type:'led',value:0}},
  {id:'button',name:'Taster',detail:'Schaltkontakt',part:{type:'button',value:0}},
  {id:'analog',name:'Analoge Sonde',detail:'Einstellbare Ausgangsspannung',part:sensor('Analoge Sonde','analog',2.5,'V')},
  {id:'gpio',name:'Digitaler Sensor',detail:'Ausgang LOW oder HIGH',part:sensor('Digitaler Sensor','gpio',0)},
  {id:'i2c',name:'I²C-Messsensor',detail:'16 Bit · Adresse 0x40 · Register 0',part:sensor('I²C-Messsensor','i2c',1000)},
  {id:'spi',name:'SPI-Messsensor',detail:'16 Bit · Modus 0 · Register 0',part:sensor('SPI-Messsensor','spi',1000)},
  ...Object.entries(hardwareParts).map(([id,part])=>({
    id,name:part.name,category:part.category,
    detail:part.model==='ultrasound'?'Trigger und Echo · Uno-Simulation':
      part.model==='onewire'?'Temperatur · Uno-Simulation':
      part.model?'Einstellbares Signal · Uno-Simulation':'Verdrahtung',
    part:{type:id,value:part.value}
  })),
  {id:'ds18b20',name:'DS18B20',detail:'Temperatur · 1-Wire',part:sensor('DS18B20','onewire',22,'°C')}
]
export const newSensor=()=>sensor('','analog',0)

export function cleanSensorPreset(input){
  const name=typeof input?.name==='string'?input.name.trim().slice(0,65):''
  if(!name)throw Error('Gib der Sensorvorlage einen Namen.')
  const part=cleanCircuit({board:'uno',parts:[{...input,id:'preset',type:'sensor',name}],wires:[]}).parts[0]
  const {id,x,y,...definition}=part
  return definition
}

export function studentCircuitAllowed(circuit,previous,catalog){
  if(!circuit)return !previous?.parts?.length
  const normalize=(part,board)=>{
    const {id,x,y,value,...definition}=cleanCircuit({board,parts:[{...part,id:'preset'}],wires:[]}).parts[0]
    return JSON.stringify(definition)
  }
  return circuit.parts.every(part=>{
    const old=previous?.parts.find(item=>item.id===part.id)
    const signature=normalize(part,circuit.board)
    if(old&&signature===normalize(old,circuit.board))return true
    return catalog.some(({part:template})=>template.type===part.type&&template.name===part.name&&
      template.protocol===part.protocol&&signature===normalize(template,circuit.board))
  })
}
