import React,{useLayoutEffect,useRef,useState} from 'react'
import { Atom, Download, Pause, Play, RotateCcw } from 'lucide-react'
import { Heading, download, number } from './shared'

const dt=0.1
const maxSteps=240
const initial={count:160,diffusion:1,seed:1234}
const colors={grid:'#405362',field:'#12202a',particles:'#75eac7',model:'#ffbf72',text:'#d3e2e8'}

function createRun(settings){
  const points=new Float64Array(settings.count*2)
  const samples=[[0,0,0]]
  let seed=settings.seed>>>0
  function uniform(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return (seed+0.5)/4294967296
  }
  return {settings,points,samples,uniform,step:0}
}

function advance(run){
  const sigma=Math.sqrt(2*run.settings.diffusion*dt)
  let sum=0
  for(let i=0;i<run.points.length;i+=2){
    const radius=sigma*Math.sqrt(-2*Math.log(run.uniform()))
    const angle=2*Math.PI*run.uniform()
    run.points[i]+=radius*Math.cos(angle)
    run.points[i+1]+=radius*Math.sin(angle)
    sum+=run.points[i]**2+run.points[i+1]**2
  }
  const time=++run.step*dt
  run.samples.push([time,sum/run.settings.count,4*run.settings.diffusion*time])
}

function drawField(canvas,run){
  const ctx=canvas.getContext('2d')
  const {width,height}=canvas
  ctx.fillStyle=colors.field
  ctx.fillRect(0,0,width,height)
  const extent=Math.max(2,3.8*Math.sqrt(2*run.settings.diffusion*maxSteps*dt))
  const scale=Math.min(width,height)/(2*extent)
  ctx.strokeStyle=colors.grid
  ctx.lineWidth=1
  ctx.beginPath()
  ctx.moveTo(width/2,0)
  ctx.lineTo(width/2,height)
  ctx.moveTo(0,height/2)
  ctx.lineTo(width,height/2)
  ctx.stroke()
  ctx.fillStyle=colors.particles
  ctx.beginPath()
  for(let i=0;i<run.points.length;i+=2){
    const x=width/2+run.points[i]*scale
    const y=height/2+run.points[i+1]*scale
    ctx.moveTo(x+2.6,y)
    ctx.arc(x,y,2.6,0,2*Math.PI)
  }
  ctx.fill()
}

function drawChart(canvas,run){
  const ctx=canvas.getContext('2d')
  const {width,height}=canvas
  ctx.fillStyle=colors.field
  ctx.fillRect(0,0,width,height)
  const left=65, top=30, right=width-24, bottom=height-42
  const end=maxSteps*dt
  const maximum=Math.max(4*run.settings.diffusion*end,...run.samples.map(row=>row[1]))*1.08
  const x=time=>left+(right-left)*time/end
  const y=value=>bottom-(bottom-top)*value/maximum
  ctx.font='18px system-ui'
  ctx.lineWidth=1
  ctx.strokeStyle=colors.grid
  ctx.fillStyle=colors.text
  for(let tick=0;tick<=4;tick++){
    const value=maximum*tick/4
    ctx.fillText(number.format(Math.round(value*10)/10),5,y(value)+4)
    ctx.beginPath()
    ctx.moveTo(left,y(value))
    ctx.lineTo(right,y(value))
    ctx.stroke()
  }
  ctx.fillText('MSD (LE²)',8,19)
  ctx.fillText('0',left,bottom+26)
  ctx.fillText('24 s',right-33,bottom+26)
  ctx.lineWidth=2.5
  ctx.strokeStyle=colors.model
  ctx.beginPath()
  ctx.moveTo(x(0),y(0))
  ctx.lineTo(x(end),y(4*run.settings.diffusion*end))
  ctx.stroke()
  ctx.strokeStyle=colors.particles
  ctx.beginPath()
  run.samples.forEach(([time,msd],i)=>i?ctx.lineTo(x(time),y(msd)):ctx.moveTo(x(time),y(msd)))
  ctx.stroke()
}

export default function ParticleLab(){
  const [settings,setSettings]=useState(initial)
  const [running,setRunning]=useState(false)
  const run=useRef(null)
  const field=useRef(null), chart=useRef(null)
  const [sample,setSample]=useState([0,0,0])
  if(!run.current)run.current=createRun(initial)

  function paint(current){
    if(!field.current||!chart.current)return
    drawField(field.current,current)
    drawChart(chart.current,current)
    setSample(current.samples.at(-1))
  }
  function reset(next=settings){
    setRunning(false)
    run.current=createRun(next)
    paint(run.current)
  }
  function change(key,value){
    const next={...settings,[key]:value}
    setSettings(next)
    reset(next)
  }
  useLayoutEffect(()=>{
    paint(run.current)
  },[])
  useLayoutEffect(()=>{
    if(!running)return
    const timer=setInterval(()=>{
      const current=run.current
      advance(current)
      paint(current)
      if(current.step>=maxSteps){
        clearInterval(timer)
        setRunning(false)
      }
    },1000/30)
    return ()=>clearInterval(timer)
  },[running])

  function exportSamples(){
    const headers='t_s;msd_LE2;theorie_4Dt_LE2;teilchen;D_LE2_pro_s;zufallsstart'
    const rows=run.current.samples.map(([time,msd,theory])=>[time.toFixed(1),msd.toFixed(6),theory.toFixed(6),settings.count,settings.diffusion,settings.seed]
      .join(';').replace(/\./g,','))
    download('partikelsimulation.csv','\uFEFF'+[headers,...rows].join('\r\n'),'text/csv;charset=utf-8')
  }

  return <>
    <Heading title="Partikelsimulation" subtitle="Brownsche Bewegung in zwei Dimensionen" icon={Atom}/>
    <div className="panel lab-controls">
      <label>Teilchen <output>{settings.count}</output><input type="range" min="10" max="500" step="10" value={settings.count} onChange={event=>change('count',event.target.valueAsNumber)}/></label>
      <label>Diffusion D (LE²/s) <output>{number.format(settings.diffusion)}</output><input type="range" min="0.1" max="4" step="0.1" value={settings.diffusion} onChange={event=>change('diffusion',event.target.valueAsNumber)}/></label>
      <label>Zufallsstart<select value={settings.seed} onChange={event=>change('seed',Number(event.target.value))}>
        {[1234,2718,3141,4099,9876].map(seed=><option key={seed}>{seed}</option>)}
      </select></label>
      <div className="actions">
        <button type="button" className="btn primary" onClick={()=>setRunning(!running)} disabled={sample[0]>=maxSteps*dt}>{running?<Pause size={16}/>:<Play size={16}/>} {running?'Pause':sample[0]?'Weiter':'Start'}</button>
        <button type="button" className="btn" onClick={()=>reset()}><RotateCcw size={16}/> Zurücksetzen</button>
        <button type="button" className="btn" disabled={!sample[0]} onClick={exportSamples}><Download size={16}/> CSV</button>
      </div>
    </div>
    <div className="lab-columns">
      <section className="panel lab-panel"><h2>Teilchenfeld</h2><canvas width="640" height="420" ref={field} role="img" aria-label="Animierte Positionen der Teilchen relativ zum gemeinsamen Startpunkt"/></section>
      <section className="panel lab-panel"><h2>Mittlere quadratische Verschiebung</h2><canvas width="640" height="420" ref={chart} role="img" aria-label="Messkurve der Simulation und erwartete Gerade nach 4 D t"/><div className="lab-legend"><span>Simulation</span><span>Modell 4Dt</span></div></section>
    </div>
    <dl className="lab-readouts">
      <div><dt>Modellzeit</dt><dd>{number.format(sample[0])} s</dd></div>
      <div><dt>Simulation</dt><dd>{number.format(sample[1])} LE²</dd></div>
      <div><dt>Modell 4Dt</dt><dd>{number.format(sample[2])} LE²</dd></div>
    </dl>
    <p className="muted small">Alle Teilchen starten im Ursprung und bewegen sich unabhängig. LE steht für eine beliebige Längeneinheit. Der Bildausschnitt zeigt einen Teil des unbegrenzten Modellraums. Vergleiche bei gleichem D mehrere Zufallsstarts oder unterschiedlich viele Teilchen.</p>
  </>
}
