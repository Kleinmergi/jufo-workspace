import { hardwareParts } from './hardware-parts.mjs'

const unoDigital=Array.from({length:14},(_,i)=>'D'+i)
const unoAnalog=Array.from({length:6},(_,i)=>'A'+i)
export const boardPins={
  uno:[...unoDigital,...unoAnalog,'5V','3V3','GND','AREF','RESET'],
  esp32:[...([0,2,4,5,12,13,14,15,16,17,18,19,21,22,23,25,26,27,32,33,34,35,36,39].map(pin=>'GPIO'+pin)),'5V','3V3','GND','EN']
}
export const interfaces={
  analog:{name:'Analog (ADC)',pins:['VCC','GND','OUT'],uno:'A0–A5',esp32:'z. B. GPIO32–GPIO39 (je nach Board)',simulated:true},
  gpio:{name:'Digital (GPIO)',pins:['VCC','GND','OUT'],uno:'D2–D13',esp32:'GPIO entsprechend der Pinbelegung',simulated:true},
  i2c:{name:'I²C',pins:['VCC','GND','SDA','SCL'],uno:'A4 SDA · A5 SCL',esp32:'GPIO21 SDA · GPIO22 SCL',simulated:true},
  spi:{name:'SPI',pins:['VCC','GND','MOSI','MISO','SCK','CS'],uno:'D11 MOSI · D12 MISO · D13 SCK · D10 CS',esp32:'GPIO23 MOSI · GPIO19 MISO · GPIO18 SCK · GPIO5 CS',simulated:true},
  onewire:{name:'1-Wire',pins:['VCC','GND','DQ'],uno:'z. B. D2 · Pull-up laut Datenblatt',esp32:'z. B. GPIO27 · Pull-up laut Datenblatt',simulated:true},
  uart:{name:'UART',pins:['VCC','GND','RX','TX'],uno:'D0 RX · D1 TX (USB-Seriell)',esp32:'z. B. GPIO16 RX · GPIO17 TX (Board prüfen)'},
  pwm:{name:'PWM / Pulssignal',pins:['VCC','GND','OUT'],uno:'z. B. D2 zur Pulsmessung',esp32:'GPIO entsprechend der Pinbelegung'}
}
export const parts={
  ...hardwareParts,
  ldr:{name:'Fotowiderstand',pins:['1','2'],value:50},
  resistor:{name:'Widerstand',pins:['1','2'],value:10000},
  led:{name:'LED',pins:['A','K'],value:0},
  button:{name:'Taster',pins:['1','2'],value:0},
  sensor:{name:'Eigener Sensor',pins:[],value:0}
}
export const holes=Array.from({length:10},(_,i)=>i+1).flatMap(row=>[...'ABCDE FGHIJ +−'.replaceAll(' ','')].map(letter=>'bb:'+letter+row))
const partId=/^[a-z0-9-]{1,48}$/i
export const pinsFor=part=>part.type==='sensor'?interfaces[part.protocol].pins:parts[part.type].pins
export const endpointIds=circuit=>[...boardPins[circuit.board].map(pin=>'board:'+pin),...holes,...circuit.parts.flatMap(part=>pinsFor(part).map(pin=>part.id+':'+pin))]
const safeNumber=(value,fallback,min,max)=>Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback

export const spriteLimit=210000
export const circuitSpriteLimit=1000000

function cleanSprite(data){
  const prefix='data:image/png;base64,'
  if(typeof data!=='string'||data.length>spriteLimit||!data.startsWith(prefix))throw Error('Das Sensorbild muss ein PNG mit höchstens 210 kB sein.')
  const base64=data.slice(prefix.length)
  if(base64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))throw Error('Das Sensorbild ist beschädigt.')
  const bytes=atob(base64.slice(0,32))
  if(!bytes.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR'))throw Error('Das Sensorbild ist kein gültiges PNG.')
  const size=offset=>bytes.charCodeAt(offset)*2**24+bytes.charCodeAt(offset+1)*2**16+bytes.charCodeAt(offset+2)*256+bytes.charCodeAt(offset+3)
  const width=size(16), height=size(20)
  if(!width||!height||width>192||height>192)throw Error('Das Sensorbild darf höchstens 192 × 192 Pixel groß sein.')
  return {data,width,height}
}

export const circuitWidth=740,circuitHeight=420
export const surfaceBounds={
  board:{minX:0,maxX:558,minY:0,maxY:54},
  bb:{minX:0,maxX:461,minY:20,maxY:120},
  part:{minX:40,maxX:700,minY:40,maxY:376}
}
export const surfaceOrigins={board:{x:16,y:15},bb:{x:219,y:39}}

export function cleanCircuit(input){
  if(!input||!Object.hasOwn(boardPins,input.board)||!Array.isArray(input.parts)||!Array.isArray(input.wires)||input.parts.length>24||input.wires.length>120)throw Error('Prüfe Board, Bauteile und Leitungen der Schaltung.')
  const ids=new Set()
  let spriteBytes=0
  const components=input.parts.map(part=>{
    if(!part||typeof part.id!=='string'||!partId.test(part.id)||['board','bb'].includes(part.id)||ids.has(part.id)||!Object.hasOwn(parts,part.type))throw Error('Die Schaltung enthält ein ungültiges Bauteil.')
    ids.add(part.id)
    const {type,id}=part
    const result={id,type,x:safeNumber(part.x,560,surfaceBounds.part.minX,surfaceBounds.part.maxX),y:safeNumber(part.y,55,25,surfaceBounds.part.maxY),
      value:safeNumber(part.value,parts[type].value,type==='resistor'?1:0,type==='resistor'?1e8:type==='ldr'?100:65535)}
    const model=hardwareParts[type]?.model
    if(model==='onewire')result.value=safeNumber(part.value,22,-55,125)
    if(model==='ultrasound')result.value=safeNumber(part.value,100,2,400)
    if(model==='analog'||model==='dual')result.value=safeNumber(part.value,1,0,circuitVoltage(input.board))
    if(model==='digital')result.value=safeNumber(part.value,0,0,1)
    if(type==='sensor'){
      if(!Object.hasOwn(interfaces,part.protocol))throw Error('Wähle eine Schnittstelle für den eigenen Sensor.')
      const text=(value,length)=>typeof value==='string'?value.trim().slice(0,length):''
      const protocol=part.protocol
      Object.assign(result,{protocol,name:text(part.name,65)||'Eigener Sensor',unit:text(part.unit,24),
        address:Math.round(safeNumber(part.address,64,8,119)),register:Math.round(safeNumber(part.register,0,0,255)),
        value:safeNumber(part.value,0,protocol==='onewire'?-55:0,protocol==='onewire'?125:protocol==='analog'?circuitVoltage(input.board):protocol==='gpio'?1:65535)})
    }
    if(part.sprite){
      result.sprite=cleanSprite(part.sprite.data)
      spriteBytes+=result.sprite.data.length
      if(spriteBytes>circuitSpriteLimit)throw Error('Die Sensorbilder einer Schaltung dürfen zusammen höchstens 1 MB umfassen.')
    }
    if(part.pinPositions){
      const points={}
      for(const pin of pinsFor(result)){
        const point=part.pinPositions[pin]
        if(Array.isArray(point)&&point.length===2&&point.every(v=>Number.isFinite(v)&&v>=0&&v<=1)){
          points[pin]=point.map(v=>Math.round(v*10000)/10000)
        }
      }
      if(Object.keys(points).length)result.pinPositions=points
    }
    return result
  })
  const circuit={board:input.board,parts:components,wires:[]}
  if(input.layout&&typeof input.layout==='object'){
    const layout={}
    for(const [id,origin] of Object.entries(surfaceOrigins)){
      if(!input.layout[id])continue
      const bounds=surfaceBounds[id]
      layout[id]={x:safeNumber(input.layout[id].x,origin.x,bounds.minX,bounds.maxX),
        y:safeNumber(input.layout[id].y,origin.y,bounds.minY,bounds.maxY)}
    }
    if(Object.keys(layout).length)circuit.layout=layout
  }
  const endpoints=new Set(endpointIds(circuit)), seen=new Set()
  for(const wire of input.wires){
    if(!Array.isArray(wire)||wire.length!==2||wire[0]===wire[1]||!wire.every(id=>endpoints.has(id)))throw Error('Eine Leitung hat einen ungültigen Anschluss.')
    const key=[...wire].sort().join('/')
    if(!seen.has(key))circuit.wires.push(wire)
    seen.add(key)
  }
  return circuit
}

export const circuitVoltage=board=>board==='uno'?5:3.3
export const blankCircuit=board=>({board,parts:[],wires:[]})
export function lightCircuit(){
  return {board:'uno',parts:[
    {id:'licht',type:'ldr',x:557,y:105,value:50},
    {id:'r1',type:'resistor',x:669,y:245,value:10000}
  ],wires:[
    ['board:5V','bb:+2'],['board:GND','bb:−2'],['licht:1','bb:+5'],
    ['licht:2','bb:A4'],['r1:1','bb:D4'],['r1:2','bb:−7'],['board:A0','bb:E4']
  ]}
}
