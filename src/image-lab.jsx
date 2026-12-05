import React,{useEffect,useRef,useState} from 'react'
import { Download, Image } from 'lucide-react'
import { Heading, download, number } from './shared'

const channels={luma:'Helligkeit (gewichtetes RGB)',red:'Rot',green:'Grün',blue:'Blau'}
const maxPixels=12_000_000

function histogram(pixels,channel){
  const counts=new Uint32Array(256)
  const offset=['red','green','blue'].indexOf(channel)
  let sum=0, total=0, min=255, max=0
  for(let i=0;i<pixels.length;i+=4){
    if(!pixels[i+3])continue
    const value=channel==='luma'?Math.round(.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]):pixels[i+offset]
    counts[value]++
    total++
    sum+=value
    min=Math.min(min,value)
    max=Math.max(max,value)
  }
  return {counts,total,mean:total?sum/total:null,min,max}
}

function drawHistogram(canvas,result,threshold){
  const context=canvas.getContext('2d')
  const {width,height}=canvas
  context.fillStyle='#12202a'
  context.fillRect(0,0,width,height)
  const left=23,right=width-24,bottom=height-34,top=23
  const peak=Math.max(1,...result.counts)
  const step=(right-left)/256
  result.counts.forEach((value,i)=>{
    const h=value/peak*(bottom-top)
    context.fillStyle=i>=threshold?'#75eac7':'#648898'
    context.fillRect(left+i*step,bottom-h,step,h)
  })
  const marker=left+threshold*step
  context.strokeStyle='#ffbf72'
  context.beginPath()
  context.moveTo(marker,top)
  context.lineTo(marker,bottom)
  context.stroke()
  context.fillStyle='#d3e2e8'
  context.font='16px system-ui'
  context.textAlign='center'
  for(const value of [0,64,128,192,255])context.fillText(String(value),left+value*step,bottom+23)
}

export default function ImageLab(){
  const imageCanvas=useRef(null), plot=useRef(null), drag=useRef(null), loadNumber=useRef(0)
  const [dimensions,setDimensions]=useState(null), [region,setRegion]=useState(null)
  const [channel,setChannel]=useState('luma'), [threshold,setThreshold]=useState(128)
  const [result,setResult]=useState(null), [preview,setPreview]=useState(null)
  const [error,setError]=useState('')
  const full=dimensions&&{x:0,y:0,w:dimensions.width,h:dimensions.height}

  async function load(file){
    const sequence=++loadNumber.current
    setError('')
    if(!file?.type.startsWith('image/')||file.size>32*1024*1024){
      setError('Wähle ein Browser-Bildformat wie PNG, JPEG oder WebP mit höchstens 32 MB.')
      return
    }
    const url=URL.createObjectURL(file)
    try{
      const image=new window.Image()
      image.src=url
      await image.decode()
      if(sequence!==loadNumber.current||!imageCanvas.current)return
      const {naturalWidth:width,naturalHeight:height}=image
      if(!width||!height||width*height>maxPixels)throw new Error('Das Bild darf bis zu 12 Megapixel groß sein.')
      const canvas=imageCanvas.current
      canvas.width=width
      canvas.height=height
      canvas.getContext('2d',{willReadFrequently:true}).drawImage(image,0,0)
      drag.current=null
      setPreview(null)
      setDimensions({width,height,name:file.name})
      setRegion({x:0,y:0,w:width,h:height})
    }catch(cause){
      if(sequence===loadNumber.current)setError(cause.message.startsWith('Das Bild')?cause.message:'Dieses Bild konnte der Browser nicht öffnen.')
    }finally{URL.revokeObjectURL(url)}
  }

  useEffect(()=>{
    if(!region||!imageCanvas.current)return
    const pixels=imageCanvas.current.getContext('2d').getImageData(region.x,region.y,region.w,region.h).data
    setResult(histogram(pixels,channel))
  },[region,channel])
  useEffect(()=>{
    if(result&&plot.current)drawHistogram(plot.current,result,threshold)
  },[result,threshold])

  function position(event){
    const bounds=event.currentTarget.getBoundingClientRect()
    return {
      x:Math.min(dimensions.width-1,Math.max(0,Math.floor((event.clientX-bounds.left)/bounds.width*dimensions.width))),
      y:Math.min(dimensions.height-1,Math.max(0,Math.floor((event.clientY-bounds.top)/bounds.height*dimensions.height)))
    }
  }
  function rectangle(start,end){
    return {x:Math.min(start.x,end.x),y:Math.min(start.y,end.y),w:Math.abs(start.x-end.x)+1,h:Math.abs(start.y-end.y)+1}
  }
  function pointerDown(event){
    if(!dimensions||drag.current||event.button!==0)return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current={id:event.pointerId,start:position(event)}
  }
  function pointerMove(event){
    if(drag.current?.id===event.pointerId)setPreview(rectangle(drag.current.start,position(event)))
  }
  function pointerEnd(event){
    if(drag.current?.id!==event.pointerId)return
    if(event.type==='pointerup')setRegion(rectangle(drag.current.start,position(event)))
    drag.current=null
    setPreview(null)
  }
  function changeRegion(key,value){
    if(!Number.isFinite(value))return
    const next={...region,[key]:Math.trunc(value)}
    next.x=Math.max(0,Math.min(full.w-1,next.x))
    next.y=Math.max(0,Math.min(full.h-1,next.y))
    next.w=Math.max(1,Math.min(full.w-next.x,next.w))
    next.h=Math.max(1,Math.min(full.h-next.y,next.h))
    setRegion(next)
  }
  function saveHistogram(){
    const headers='pixelwert;anzahl;schwellenwert;kanal;ausschnitt_x;ausschnitt_y;breite;hoehe'
    const rows=Array.from(result.counts,(count,i)=>[i,count,threshold,channel,region.x,region.y,region.w,region.h].join(';'))
    download('bild-histogramm.csv','\uFEFF'+[headers,...rows].join('\r\n'),'text/csv;charset=utf-8')
  }

  const highlighted=result?.counts.slice(threshold).reduce((sum,value)=>sum+value,0)
  const shown=preview||region
  return <>
    <Heading title="Bildanalyse" subtitle="Pixelwerte, Histogramm und Flächenanteil" icon={Image}/>
    <div className="panel lab-controls">
      <label>Bild auswählen<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif" onChange={event=>{const file=event.target.files?.[0];if(file)load(file);event.target.value=''}}/></label>
      {dimensions&&<><label>Kanal<select value={channel} onChange={event=>setChannel(event.target.value)}>{Object.entries(channels).map(([key,text])=><option key={key} value={key}>{text}</option>)}</select></label>
        <label>Schwellenwert <output>{threshold}</output><input type="range" min="0" max="255" value={threshold} onChange={event=>setThreshold(event.target.valueAsNumber)}/></label>
        <div className="actions"><button type="button" className="btn" onClick={()=>setRegion(full)}>Ganzes Bild</button><button type="button" className="btn" disabled={!result?.total} onClick={saveHistogram}><Download size={16}/> Histogramm als CSV</button></div></>}
    </div>
    {error&&<p className="error" role="alert">{error}</p>}
    {!dimensions&&<p className="muted small">JPG, PNG, WebP und weitere Browserformate bis 12 Megapixel. Das Bild bleibt auf deinem Gerät.</p>}
    <div className="lab-columns">
      <section className="panel lab-panel" hidden={!dimensions}>
        <h2>Bild und Messbereich</h2>
        {dimensions&&<p className="muted small">{dimensions.name} · {dimensions.width} × {dimensions.height} px. Ziehe ein Rechteck oder gib die Koordinaten ein.</p>}
        <div className="image-lab-stage">
          <canvas ref={imageCanvas} role="img" aria-label="Geladenes Bild" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd}/>
          {shown&&<div className="image-lab-roi" style={{left:shown.x/full.w*100+'%',top:shown.y/full.h*100+'%',width:shown.w/full.w*100+'%',height:shown.h/full.h*100+'%'}}/>}
        </div>
        {region&&<div className="lab-region">
          {Object.entries({x:'X',y:'Y',w:'Breite',h:'Höhe'}).map(([key,label])=><label key={key}>{label} (px)<input type="number" min={key==='x'||key==='y'?0:1} value={region[key]} onChange={event=>changeRegion(key,event.target.valueAsNumber)}/></label>)}
        </div>}
      </section>
      {result&&<section className="panel lab-panel">
        <h2>Histogramm</h2>
        <canvas ref={plot} width="640" height="320" role="img" aria-label="Häufigkeit der Pixelwerte von 0 bis 255. Werte ab dem Schwellenwert sind grün dargestellt."/>
        <dl className="lab-readouts">
          <div><dt>Ausgewertete Pixel</dt><dd>{number.format(result.total)}</dd></div>
          <div><dt>Mittelwert</dt><dd>{result.total?number.format(result.mean):'—'}</dd></div>
          <div><dt>Minimum / Maximum</dt><dd>{result.total?result.min+' / '+result.max:'—'}</dd></div>
          <div><dt>Fläche ab {threshold}</dt><dd>{result.total?number.format(highlighted/result.total*100)+' %':'—'}</dd></div>
        </dl>
        <p className="muted small">Die Skala zeigt RGB-Bildwerte. Vollständig transparente Pixel zählen nicht. Für kalibrierte FITS-Photometrie stehen Fachwerkzeuge im Katalog.</p>
      </section>}
    </div>
  </>
}
