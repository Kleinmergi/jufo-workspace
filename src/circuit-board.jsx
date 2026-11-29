import React,{useRef} from 'react'
import { boardPins,holes,parts,pinsFor } from '../server/circuit-schema.mjs'

const labels={ldr:'LDR',resistor:'R',led:'LED',button:'Taster',sensor:'Sensor'}
export const boardNames={uno:'Arduino Uno R3',esp32:'ESP32 DevKitC'}
export const endpointLabel=(circuit,id)=>{
  const [part,pin]=id.split(':')
  if(part==='board')return boardNames[circuit.board]+' · '+pin
  if(part==='bb')return 'Steckbrett · '+pin
  const device=circuit.parts.find(item=>item.id===part)
  return (device?.name||parts[device?.type]?.name||part)+' · '+pin
}

const palette=['#2dd4bf','#f59e0b','#60a5fa','#f472b6','#a78bfa','#f87171']
export function CircuitBoard({circuit,selected,first,wired,onPin,onSelect,onMove,leds,locked}){
  const drag=useRef(null), svg=useRef(null)
  const points=new Map()
  boardPins[circuit.board].forEach((pin,i)=>points.set('board:'+pin,[i<16?28:184,57+(i%16)*20]))
  holes.forEach(id=>{
    const pin=id[3], row=Number(id.slice(4))
    const col='ABCDE FGHIJ'.indexOf(pin)
    const x=pin==='+'?240:pin==='−'?476:265+col*18
    points.set(id,[x,94+(row-1)*24])
  })
  for(const part of circuit.parts)pinsFor(part).forEach((pin,i)=>points.set(part.id+':'+pin,[part.x+((-1)**(i+1))*30,part.y-17+Math.floor(i/2)*17]))
  const position=event=>new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.current.getScreenCTM().inverse())
  return <div className="circuit-canvas"><svg ref={svg} viewBox="0 0 740 400" aria-label="Steckbrett und Mikrocontroller"
    onPointerMove={event=>{
      const active=drag.current
      if(!active||event.pointerId!==active.pointer)return
      const point=position(event)
      onMove(active.id,Math.round(Math.min(695,Math.max(515,point.x+active.dx))),Math.round(Math.min(368,Math.max(40,point.y+active.dy))))
    }} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}>
    <rect className="sim-pcb" x="16" y="15" width="182" height="366" rx="15"/>
    <text className="sim-silkscreen" x="42" y="36">{boardNames[circuit.board]}</text>
    <rect x="76" y="129" width="48" height="108" rx="5" fill="#172221" stroke="#8ca5a3"/>
    <path d="M77 145h-9m9 15h-9m9 15h-9m9 15h-9m9 15h-9m9 15h-9M124 145h9m-9 15h9m-9 15h9m-9 15h9m-9 15h9m-9 15h9" stroke="#b5c8bc" strokeWidth="3"/>
    <rect x="82" y="257" width="36" height="36" rx="4" fill="#b5c8bc"/>
    <rect className="sim-breadboard" x="219" y="39" width="279" height="300" rx="15"/>
    <text className="sim-board-label" x="232" y="22">Steckbrett</text>
    <path d="M354 80v238" stroke="#b3b2a9" strokeWidth="5"/>
    {['+','−'].map((rail,i)=><path key={rail} d={`M${i?484:232} 83v237`} stroke={i?'#426ca5':'#cf5454'} strokeWidth="3"/>)}
    {[...'ABCDE FGHIJ'].map((col,i)=>col!==' '&&<text key={col} className="sim-hole-label" x={265+i*18} y="75" textAnchor="middle">{col}</text>)}
    {Array.from({length:10},(_,i)=><text key={i} className="sim-hole-label" x="354" textAnchor="middle" y={98+i*24}>{i+1}</text>)}
    <text className="sim-board-label" x="518" y="22">Bauteile</text>
    {circuit.parts.map(part=><g key={part.id} onPointerDown={event=>{
      if(event.button!==0)return
      onSelect(part.id)
      if(locked)return
      const point=position(event)
      drag.current={id:part.id,pointer:event.pointerId,dx:part.x-point.x,dy:part.y-point.y}
      event.currentTarget.setPointerCapture(event.pointerId)
    }}>
      <rect className={'sim-part'+(selected===part.id?' selected':'')+(leds.includes(part.id)?' lit':'')} x={part.x-31} y={part.y-29} width="62" height="68" rx="10"/>
      <text className="sim-part-label" x={part.x} y={part.y+35} textAnchor="middle">{labels[part.type]}</text>
    </g>)}
    {circuit.wires.map(([a,b],i)=>{
      const [x1,y1]=points.get(a),[x2,y2]=points.get(b)
      const m=(x1+x2)/2+(i%3-1)*7
      return <path key={a+'/'+b} d={`M${x1} ${y1} C${m} ${y1} ${m} ${y2} ${x2} ${y2}`} className="sim-wire" stroke={palette[i%palette.length]}/>
    })}
    {[...points].map(([id,[cx,cy]])=>{
      const pin=id.split(':')[1], board=id.startsWith('board:'), part=!board&&!id.startsWith('bb:')
      return <g key={id} role="button" tabIndex={locked?-1:0} aria-disabled={locked} aria-pressed={first===id} aria-label={endpointLabel(circuit,id)}
        onKeyDown={event=>{if(['Enter',' '].includes(event.key)&&!locked){event.preventDefault();onPin(id)}}}
        onClick={()=>{if(!locked)onPin(id)}} className={'sim-pin'+(wired.has(id)?' wired':'')+(first===id?' active':'')}>
        <circle cx={cx} cy={cy} r="8" className="sim-pin-target"/>
        <circle cx={cx} cy={cy} r={board?5:4}/>
        {board&&<text className="sim-silkscreen" x={cx+(cx<100?11:-11)} y={cy+3} textAnchor={cx<100?'start':'end'}>{pin}</text>}
        {part&&<text className="sim-part-pin" x={cx+(cx<=(circuit.parts.find(p=>p.id===id.split(':')[0]).x)?8:-8)} y={cy+3} textAnchor={cx<=(circuit.parts.find(p=>p.id===id.split(':')[0]).x)?'start':'end'}>{pin}</text>}
      </g>
    })}
  </svg></div>
}
