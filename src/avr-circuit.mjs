import {
  CPU, avrInstruction, AVRADC, adcConfig, AVRIOPort, portBConfig, portCConfig, portDConfig,
  AVRTimer, timer0Config, timer1Config, timer2Config, AVRUSART, usart0Config,
  AVRTWI, twiConfig, AVRSPI, spiConfig, PinState
} from 'avr8js'
import { connectCircuit,electricalState } from './circuit-physics.mjs'
import { hardwareParts } from '../server/hardware-parts.mjs'
import { ultrasoundDevice } from './ultrasound.mjs'
import { oneWireDevice } from './one-wire.mjs'

export function firmwareWords(hex){
  if(typeof hex!=='string'||!hex||hex.length>200000)throw Error('Wähle eine Uno-Datei im Intel-HEX-Format.')
  const bytes=new Uint8Array(32768).fill(255)
  let base=0, eof=false, count=0
  for(const line of hex.trim().split(/\r?\n/)){
    if(eof||!/^:(?:[0-9a-f]{2}){5,260}$/i.test(line))throw Error('Ungültiges Intel-HEX-Format.')
    const record=line.slice(1).match(/../g).map(value=>parseInt(value,16))
    const [size,high,low,type]=record
    const address=(high<<8)|low
    if(record.length!==size+5||record.reduce((total,value)=>total+value,0)%256)throw Error('Die HEX-Prüfsumme stimmt nicht.')
    if(type===0){
      if(base+address+size>bytes.length)throw Error('Das Programm passt nicht in den Flash des Arduino Uno.')
      bytes.set(record.slice(4,-1),base+address)
      count+=size
    }else if(type===1&&size===0)eof=true
    else if((type===2||type===4)&&size===2)base=((record[4]<<8)|record[5])*(type===2?16:65536)
    else if(!((type===3||type===5)&&size===4))throw Error('Dieser HEX-Datensatz wird nicht unterstützt.')
  }
  if(!eof||!count)throw Error('Die HEX-Datei ist unvollständig.')
  return new Uint16Array(bytes.buffer)
}

const clock=16000000
export function avrCircuit(hex,circuit,onByte){
  const cpu=new CPU(firmwareWords(hex))
  const ports=[new AVRIOPort(cpu,portDConfig),new AVRIOPort(cpu,portBConfig),new AVRIOPort(cpu,portCConfig)]
  const boardPins=ports.flatMap((port,index)=>Array.from({length:[8,6,6][index]},(_,bit)=>{
    const name=index===2?'A'+bit:'D'+(bit+(index===1?8:0))
    return {port,bit,name}
  }))
  const adc=new AVRADC(cpu,adcConfig)
  for(const config of [timer0Config,timer1Config,timer2Config])new AVRTimer(cpu,config)
  const uart=new AVRUSART(cpu,usart0Config,clock)
  uart.onByteTransmit=onByte
  const twi=new AVRTWI(cpu,twiConfig,clock)
  const spi=new AVRSPI(cpu,spiConfig,clock)
  const net=connectCircuit(circuit)
  const components=new Map(circuit.parts.map(part=>[part.id,part]))
  const wired=(part,table)=>Object.entries(table).every(([pin,board])=>net.same(part.id+':'+pin,'board:'+board))
  const i2c=circuit.parts.filter(part=>part.type==='sensor'&&part.protocol==='i2c'&&net.powered(part)&&wired(part,{SDA:'A4',SCL:'A5'}))
  const spiParts=circuit.parts.filter(part=>part.type==='sensor'&&part.protocol==='spi'&&net.powered(part)&&wired(part,{MOSI:'D11',MISO:'D12',SCK:'D13'}))
  const registers=new Map()
  let i2cPart=null, selectRegister=false, spiPart=null, spiIndex=-1
  const read=(part,index)=>index===part.register?(Math.round(part.value)>>8)&255:index===(part.register+1)%256?Math.round(part.value)&255:0
  twi.eventHandler={
    start(){twi.completeStart()},
    stop(){i2cPart=null;twi.completeStop()},
    connectToSlave(address,write){
      const candidates=i2c.filter(part=>part.address===address)
      i2cPart=candidates.length===1?candidates[0]:null
      selectRegister=write
      twi.completeConnect(!!i2cPart)
    },
    writeByte(byte){
      if(i2cPart&&selectRegister)registers.set(i2cPart.id,byte)
      const accepted=!!i2cPart&&selectRegister
      selectRegister=false
      twi.completeWrite(accepted)
    },
    readByte(){
      const index=i2cPart?(registers.get(i2cPart.id)??i2cPart.register):0
      if(i2cPart)registers.set(i2cPart.id,(index+1)&255)
      twi.completeRead(i2cPart?read(i2cPart,index):255)
    }
  }
  const selectSpi=()=>{
    const selected=spiParts.filter(part=>boardPins.some(({port,bit,name})=>
      net.same(part.id+':CS','board:'+name)&&port.pinState(bit)===PinState.Low))
    return selected.length===1?selected[0]:null
  }
  spi.onByte=byte=>{
    const active=selectSpi()
    if(active!==spiPart){spiPart=active;spiIndex=-1}
    let value=255
    if(active&&spi.isMaster&&spi.spiMode===0&&spi.dataOrder==='msbFirst'){
      if(spiIndex<0)spiIndex=byte
      else{value=read(active,spiIndex);spiIndex=(spiIndex+1)&255}
    }
    cpu.addClockEvent(()=>spi.completeTransfer(value),spi.transferCycles)
  }
  const oneWireParts=circuit.parts.filter(part=>((part.type==='sensor'&&part.protocol==='onewire')||hardwareParts[part.type]?.model==='onewire')&&net.powered(part))
  const lowPins=new Set()
  const oneWire=boardPins.flatMap(({name})=>{
    const attached=oneWireParts.filter(part=>wired(part,{DQ:name}))
    if(attached.length!==1)return []
    const device=oneWireDevice(attached[0],
      (callback,microseconds)=>cpu.addClockEvent(callback,microseconds*16),
      low=>{if(low)lowPins.add(name);else lowPins.delete(name);refresh(true,false)},
      ()=>cpu.cycles)
    return [{name,device}]
  })
  const echo=new Map()
  const ultrasound=circuit.parts.flatMap(part=>{
    if(hardwareParts[part.type]?.model!=='ultrasound'||!net.powered(part)||net.supply(part)!==5)return []
    const pin=boardPins.find(({name})=>wired(part,{TRIG:name}))
    if(!pin)return []
    const endpoint=part.id+':ECHO'
    echo.set(endpoint,0)
    const observe=ultrasoundDevice(part,(callback,cycles)=>cpu.addClockEvent(callback,cycles),voltage=>{
      echo.set(endpoint,voltage)
      refresh(true,false)
    },()=>cpu.cycles)
    return [{pin:pin.name,observe}]
  })
  let lastSignature='', state=null
  function refresh(force=false,observe=true){
    if(spiPart&&selectSpi()!==spiPart){spiPart=null;spiIndex=-1}
    const outputs=Object.fromEntries(boardPins.map(({port,bit,name})=>[name,port.pinState(bit)]))
    const signature=Object.values(outputs).join('')
    if(!force&&signature===lastSignature)return
    lastSignature=signature
    if(observe)for(const {name,device} of oneWire)device.observe(outputs[name]===PinState.Low)
    if(observe)for(const device of ultrasound)device.observe(outputs[device.pin]===PinState.High)
    state=electricalState(circuit,net,outputs,lowPins,echo)
    if(state.shorted)return
    for(const {port,bit,name} of boardPins){
      const volts=state.voltage('board:'+name)
      if(name.startsWith('A'))adc.channelValues[bit]=volts??0
      const output=outputs[name]
      if(output===PinState.Input||output===PinState.InputPullUp)port.setPin(bit,(volts??0)>=3)
    }
  }
  for(const port of ports)port.addListener(()=>refresh())
  refresh(true)
  return {
    adjust(id,value){const part=components.get(id);if(part){part.value=value;refresh(true)}},
    run(cycles){
      const goal=cpu.cycles+cycles
      while(cpu.cycles<goal&&!state.shorted){avrInstruction(cpu);cpu.tick()}
      refresh()
      return {cycles:cpu.cycles,shorted:state.shorted,leds:state.leds,a0:state.voltage('board:A0')??null}
    }
  }
}
