import React from 'react'
import { Hand, Maximize, Minus, Plus } from 'lucide-react'
import { IconButton } from './shared'
import { boardHeight,boardWidth,useCircuitViewport } from './circuit-viewport'
import { boardPins,holes,parts,surfaceOrigins } from '../server/circuit-schema.mjs'
import { partSprite } from './circuit-sprites'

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
  const viewport=useCircuitViewport()
  const {view,svg,hand,panning,events,hoverPin,cursor}=viewport
  const controller={id:'board',...(circuit.layout?.board||surfaceOrigins.board)}
  const breadboard={id:'bb',...(circuit.layout?.bb||surfaceOrigins.bb)}
  const points=new Map()
  const grabSurface=(event,surface)=>viewport.startPart(event,surface,()=>{},locked)
  boardPins[circuit.board].forEach((pin,i)=>points.set('board:'+pin,[controller.x+(i<16?12:168),controller.y+42+(i%16)*20]))
  holes.forEach(id=>{
    const pin=id[3], row=Number(id.slice(4))
    const col='ABCDE FGHIJ'.indexOf(pin)
    const x=pin==='+'?240:pin==='−'?476:265+col*18
    points.set(id,[x+breadboard.x-219,breadboard.y+55+(row-1)*24])
  })
  const sprites=circuit.parts.map(part=>{
    const sprite=partSprite(part)
    const scale=Math.min(76/sprite.width,63/sprite.height)
    const width=sprite.width*scale, height=sprite.height*scale
    const x=part.x-width/2, y=part.y-31+(63-height)/2
    for(const [pin,[u,v]] of sprite.points)points.set(part.id+':'+pin,[x+u*width,y+v*height])
    return {part,sprite,x,y,width,height}
  })
  const pinPreview=points.get(hoverPin)
  const pending=first&&points.get(first)
  const destination=hoverPin!==first&&pinPreview?pinPreview:cursor&&[cursor.x,cursor.y]
  const highlighted=hoverPin&&circuit.wires.some(pair=>pair.includes(hoverPin))
  return <div className="circuit-canvas">
    <div className="sim-viewport-tools" role="group" aria-label="Steckbrett-Ansicht">
      <IconButton icon={Minus} label="Verkleinern" disabled={view.scale<=0.65} onClick={()=>viewport.zoom(1/1.25)}/>
      <output aria-label="Zoom">{Math.round(view.scale*100)} %</output>
      <IconButton icon={Plus} label="Vergrößern" disabled={view.scale>=4} onClick={()=>viewport.zoom(1.25)}/>
      <IconButton icon={Maximize} label="Ganze Schaltung zeigen" onClick={viewport.reset}/>
      <IconButton icon={Hand} label="Ansicht verschieben" aria-pressed={hand} onClick={()=>viewport.setHand(!hand)}/>
    </div>
    <svg ref={svg} className={'sim-viewport'+(hand?' hand-mode':'')+(panning?' panning':'')}
      viewBox={`0 0 ${boardWidth} ${boardHeight}`} aria-label="Steckbrett und Mikrocontroller" tabIndex={0}
      {...events} onPointerMove={event=>events.onPointerMove(event,onMove,Boolean(first)&&!hand&&!locked)}>
    <g className="sim-scene" transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
    <g data-part="board" className="sim-movable-surface" transform={`translate(${controller.x-16} ${controller.y-15})`}
      onPointerDown={event=>grabSurface(event,controller)}>
      <title>{boardNames[circuit.board]} verschieben</title>
      <rect className={'sim-pcb '+circuit.board} x="16" y="15" width="182" height="366" rx="15"/>
      <text className="sim-silkscreen" x="42" y="36">{boardNames[circuit.board]}</text>
      {circuit.board==='uno'?<>
        <rect x="76" y="129" width="48" height="108" rx="5" fill="#172221" stroke="#8ca5a3"/>
        <path d="M77 145h-9m9 15h-9m9 15h-9m9 15h-9m9 15h-9M124 145h9m-9 15h9m-9 15h9m-9 15h9m-9 15h9" stroke="#b5c8bc" strokeWidth="3"/>
        <rect x="83" y="278" width="45" height="61" rx="5" fill="#b6c9c5" stroke="#e0ecec" strokeWidth="3"/>
        <rect x="49" y="299" width="25" height="39" rx="5" fill="#182227"/>
      </>:<>
        <rect x="65" y="75" width="82" height="100" rx="5" fill="#343a3b" stroke="#8ca5a3"/>
        <path d="M74 91h10v-8h10v8h10v-8h10v8h10v-8h11" fill="none" stroke="#d9b870" strokeWidth="2"/>
        <rect x="73" y="103" width="66" height="63" rx="3" fill="#b5c1c4"/>
        <text x="106" y="139" fill="#283e4b" fontSize="8" textAnchor="middle">ESP32-WROOM</text>
        <rect x="86" y="303" width="42" height="28" rx="8" fill="#b8c6cb"/>
        <rect x="91" y="308" width="32" height="10" rx="4" fill="#37424d"/>
      </>}
    </g>
    <g data-part="bb" className="sim-movable-surface" transform={`translate(${breadboard.x-219} ${breadboard.y-39})`}
      onPointerDown={event=>grabSurface(event,breadboard)}>
      <title>Steckbrett verschieben</title>
    <rect className="sim-breadboard" x="219" y="39" width="279" height="300" rx="15"/>
    <text className="sim-board-label" x="232" y="22">Steckbrett</text>
    <path d="M354 80v238" stroke="#b3b2a9" strokeWidth="5"/>
    {['+','−'].map((rail,i)=><path key={rail} d={`M${i?484:232} 83v237`} stroke={i?'#426ca5':'#cf5454'} strokeWidth="3"/>)}
    {[...'ABCDE FGHIJ'].map((col,i)=>col!==' '&&<text key={col} className="sim-hole-label" x={265+i*18} y="75" textAnchor="middle">{col}</text>)}
    {Array.from({length:10},(_,i)=><text key={i} className="sim-hole-label" x="354" textAnchor="middle" y={98+i*24}>{i+1}</text>)}
    </g>
    {sprites.map(({part,sprite,x,y,width,height})=><g key={part.id} data-part={part.id}
      onPointerDown={event=>viewport.startPart(event,part,onSelect,locked)}>
      <title>{part.name||parts[part.type].name} · ziehen zum Verschieben</title>
      <rect className={'sim-part'+(selected===part.id?' selected':'')+(leds.includes(part.id)?' lit':'')} x={part.x-39} y={part.y-34} width="78" height="77" rx="10"/>
      <image className="sim-part-image" href={sprite.data} x={x} y={y} width={width} height={height}/>
      <text className="sim-part-label" x={part.x} y={part.y+39} textAnchor="middle">{labels[part.type]||parts[part.type].label}</text>
    </g>)}
    {circuit.wires.map(([a,b],i)=>{
      const [x1,y1]=points.get(a),[x2,y2]=points.get(b)
      const m=(x1+x2)/2+(i%3-1)*7
      return <path key={a+'/'+b} d={`M${x1} ${y1} C${m} ${y1} ${m} ${y2} ${x2} ${y2}`} className={'sim-wire'+(highlighted?(a===hoverPin||b===hoverPin?' is-highlighted':' is-muted'):'')} stroke={palette[i%palette.length]}/>
    })}
    {pending&&destination&&!hand&&!locked&&<path className="sim-wire sim-wire-preview"
      d={`M${pending[0]} ${pending[1]} Q${destination[0]} ${pending[1]} ${destination[0]} ${destination[1]}`}/>}
    {[...points].map(([id,[cx,cy]])=>{
      const pin=id.split(':')[1], board=id.startsWith('board:')
      return <g key={id} role="button" data-pin={id} tabIndex={locked||hand?-1:0} aria-disabled={locked||hand} aria-pressed={first===id} aria-label={endpointLabel(circuit,id)}
        onKeyDown={event=>{if(['Enter',' '].includes(event.key)&&!locked&&!hand){event.preventDefault();onPin(id)}}}
        onClick={event=>{if(!locked&&viewport.canWire(event))onPin(id)}} className={'sim-pin'+(wired.has(id)?' wired':'')+(first===id?' active':'')}>
        <title>{endpointLabel(circuit,id)}</title>
        <circle cx={cx} cy={cy} r="8" className="sim-pin-target"/>
        <circle cx={cx} cy={cy} r={board?5:4}/>
        {board&&<text className="sim-silkscreen" x={cx+(cx-controller.x<90?11:-11)} y={cy+3} textAnchor={cx-controller.x<90?'start':'end'}>{pin}</text>}
      </g>
    })}
    </g>
    </svg>
    <p className="muted small sim-viewport-help">Boards am Gehäuse ziehen · Hintergrund ziehen für die Ansicht · Strg/⌘ + Mausrad oder zwei Finger zum Zoomen</p>
  </div>
}
