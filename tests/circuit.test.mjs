import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { blankCircuit,cleanCircuit,lightCircuit } from '../server/circuit-schema.mjs'
import { avrCircuit,firmwareWords } from '../src/avr-circuit.mjs'
import { connectCircuit,electricalState } from '../src/circuit-physics.mjs'
import { oneWireDevice } from '../src/one-wire.mjs'

test('Arduino-Firmware liest die Spannung des verdrahteten Fotowiderstands',()=>{
  const hex=readFileSync(new URL('../src/unolicht.hex',import.meta.url),'utf8')
  let serial=''
  const model=avrCircuit(hex,cleanCircuit(lightCircuit()),byte=>serial+=String.fromCharCode(byte))
  assert.equal(model.run(16000000).a0,2.5)
  model.adjust('licht',100)
  assert.ok(model.run(17000000).a0>4.7)
  assert.match(serial,/zeit_ms;helligkeit_roh\r?\n0;512\r?\n1000;975/)
  assert.throws(()=>firmwareWords(hex.replace(/^:10/,':11')),/Prüfsumme/)
  const disconnected=lightCircuit()
  disconnected.wires.pop()
  assert.equal(avrCircuit(hex,disconnected,()=>{}).run(5000).a0,null)
})

test('Kontakte, Spannungsquellen und eigene Sensordefinitionen',()=>{
  const circuit=blankCircuit('uno')
  circuit.parts.push({id:'eingang',type:'sensor',protocol:'analog',name:'Spannungssonde',value:3.2})
  circuit.wires.push(['board:5V','eingang:VCC'],['board:GND','eingang:GND'],['eingang:OUT','bb:A1'],['board:A1','bb:E1'])
  const model=cleanCircuit(circuit)
  assert.equal(electricalState(model,connectCircuit(model)).voltage('board:A1'),3.2)
  model.wires.push(['bb:B1','board:GND'])
  assert.equal(electricalState(model,connectCircuit(model)).shorted,true)
  assert.throws(()=>cleanCircuit({...circuit,wires:[['board:A0','sensor:OUT']]}),/ungültigen Anschluss/)
})

test('PNG-Sprites und Kabelpunkte bleiben an ihren logischen Pin gebunden',()=>{
  const data='data:image/png;base64,'+readFileSync(new URL('../public/circuit-parts/button.png',import.meta.url)).toString('base64')
  const circuit=blankCircuit('uno')
  circuit.parts.push({id:'bild',type:'sensor',protocol:'i2c',sprite:{data,width:1,height:1},
    pinPositions:{SDA:[0.231245,0.7],MOSI:[0.2,0.6],SCL:[2,0.4]}})
  circuit.wires.push(['board:A4','bild:SDA'])
  const result=cleanCircuit(circuit)
  assert.deepEqual(result.parts[0].sprite,{data,width:96,height:52})
  assert.deepEqual(result.parts[0].pinPositions,{SDA:[0.2312,0.7]})
  assert.deepEqual(result.wires,circuit.wires)
  circuit.parts[0].sprite.data='data:image/svg+xml;base64,'+Buffer.from('<svg/>').toString('base64')
  assert.throws(()=>cleanCircuit(circuit),/PNG/)
})

test('1-Wire-Modell liefert eigene Temperatur über den Scratchpad-Registersatz',()=>{
  let time=0,low=false,events=[]
  const device=oneWireDevice({id:'test',value:21.5},(callback,delay)=>events.push([time+delay,callback]),value=>{low=value},()=>time*16)
  function wait(us){
    const goal=time+us
    while(events.some(([due])=>due<=goal)){
      events.sort((a,b)=>a[0]-b[0])
      const [due,callback]=events.shift()
      time=due
      callback()
    }
    time=goal
  }
  function pulse(duration){
    device.observe(true)
    wait(duration)
    device.observe(false)
  }
  function byte(value){
    for(let bit=0;bit<8;bit++){
      pulse(value&(1<<bit)?7:61)
      wait(65)
    }
  }
  function reset(){
    pulse(480)
    wait(70)
    assert.ok(low)
    wait(410)
  }
  reset()
  byte(0xcc)
  byte(0x44)
  reset()
  byte(0xcc)
  byte(0xbe)
  let raw=0
  for(let bit=0;bit<16;bit++){
    pulse(6)
    wait(10)
    if(!low)raw|=1<<bit
    wait(54)
  }
  assert.equal(raw/16,21.5)
})
