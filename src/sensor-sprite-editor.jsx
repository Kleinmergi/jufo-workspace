import React,{useEffect,useRef,useState} from 'react'
import { ImagePlus } from 'lucide-react'
import { spriteLimit } from '../server/circuit-schema.mjs'
import { partSprite } from './circuit-sprites'
import { Field } from './shared'

async function pngSprite(file){
  if(file.size>8*1024*1024)throw Error('Wähle eine Bilddatei mit höchstens 8 MB.')
  // Accept raster formats only and draw into a fresh canvas so metadata is not stored.
  if(!/\.(png|jpe?g|webp)$/i.test(file.name)||!['image/png','image/jpeg','image/webp',''].includes(file.type)){
    throw Error('Wähle ein PNG-, JPG- oder WebP-Bild.')
  }
  const header=new Uint8Array(await file.slice(0,12).arrayBuffer())
  const signature=String.fromCharCode(...header)
  if(!(signature.startsWith('\x89PNG\r\n\x1a\n')||signature.startsWith('\xff\xd8\xff')||
      (signature.startsWith('RIFF')&&signature.slice(8)==='WEBP')))throw Error('Die Datei ist kein gültiges PNG-, JPG- oder WebP-Bild.')
  const url=URL.createObjectURL(file)
  try{
    const img=new Image()
    img.src=url
    await img.decode()
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,192/Math.max(img.naturalWidth,img.naturalHeight))
    const width=Math.max(1,Math.round(img.naturalWidth*scale))
    const height=Math.max(1,Math.round(img.naturalHeight*scale))
    const minSide=Math.ceil(Math.max(width,height)/6)
    canvas.width=Math.max(width,minSide)
    canvas.height=Math.max(height,minSide)
    const ctx=canvas.getContext('2d')
    ctx.drawImage(img,(canvas.width-width)/2,(canvas.height-height)/2,width,height)
    const data=canvas.toDataURL('image/png')
    if(data.length>spriteLimit)throw Error('Das verkleinerte Bild ist zu groß. Wähle eine kleinere Grafik.')
    return {data,width:canvas.width,height:canvas.height}
  }finally{URL.revokeObjectURL(url)}
}

export function SensorSpriteEditor({part,locked,change}){
  const sprite=partSprite(part)
  const [pin,setPin]=useState(sprite.points[0][0])
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const upload=useRef(0)
  useEffect(()=>()=>{upload.current++},[])
  const current=sprite.points.find(([key])=>key===pin)??sprite.points[0]
  const [key,point]=current
  function move(x,y){
    change(old=>({pinPositions:{...old.pinPositions,[key]:[x,y]}}))
  }
  async function load(file){
    const generation=++upload.current
    setError('')
    setBusy(true)
    try{
      const image=await pngSprite(file)
      if(generation===upload.current)change(()=>({sprite:image,pinPositions:undefined}))
    }catch(e){if(generation===upload.current)setError(e.message||'Das Bild konnte nicht geladen werden.')}
    finally{if(generation===upload.current)setBusy(false)}
  }
  const readOnly=locked||busy
  return <details className="task-details sim-sprite-editor">
    <summary>Sensorbild und Kabelanschlüsse</summary>
    <div className="form">
      <div className="actions">
        <label className="btn upload-label"><ImagePlus size={16}/> {busy?'Bild wird geladen …':'Eigenes Bild wählen'}
          <input aria-label="Eigenes Bild wählen" type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" disabled={readOnly}
            onChange={event=>{const file=event.target.files[0];event.target.value='';if(file)load(file)}}/>
        </label>
        {(part.sprite||part.pinPositions)&&<button type="button" className="btn" disabled={readOnly}
          onClick={()=>{setError('');change(()=>({sprite:undefined,pinPositions:undefined}))}}>Standard wiederherstellen</button>}
      </div>
      <p className="muted small">Wähle einen Pin und tippe im Bild auf den Kontakt. Vorhandene Leitungen folgen dem Pin.</p>
      <Field label="Pin platzieren" value={key} options={sprite.points.map(([id])=>id)} onChange={setPin} disabled={readOnly}/>
      <div className="sim-sprite-preview" style={{aspectRatio:sprite.width+'/'+sprite.height,maxWidth:Math.min(420,240*sprite.width/sprite.height)}}
        onClick={event=>{
          if(readOnly)return
          const bounds=event.currentTarget.getBoundingClientRect()
          const ratio=(offset,length)=>Math.max(0,Math.min(1,offset/length))
          move(ratio(event.clientX-bounds.left,bounds.width),ratio(event.clientY-bounds.top,bounds.height))
        }}>
        <img src={sprite.data} alt="Vorschau des Sensorbilds" draggable={false}/>
        {sprite.points.map(([id,[x,y]])=><button key={id} type="button" aria-label={'Pin '+id+' auswählen'} aria-pressed={id===key}
          disabled={readOnly} style={{left:(x*100)+'%',top:(y*100)+'%'}}
          onClick={event=>{event.stopPropagation();setPin(id)}}>{id}</button>)}
      </div>
      <div className="form-grid">
        {['X','Y'].map((axis,i)=><Field key={axis} label={axis+'-Position (%)'} type="number" min={0} max={100} step={1}
          disabled={readOnly} value={Math.round(point[i]*100)} onChange={value=>{
            const next=point.slice()
            next[i]=Math.max(0,Math.min(100,Number(value)))/100
            move(...next)
          }}/>)}
      </div>
      {error&&<p role="alert" className="error">{error}</p>}
    </div>
  </details>
}
