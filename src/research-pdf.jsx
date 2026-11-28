import React,{useEffect,useRef,useState} from 'react'
import { GlobalWorkerOptions,getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc=workerUrl

export function PdfDesk({url,title}){
  const pageCanvas=useRef(null)
  const viewport=useRef(null)
  const [document,setDocument]=useState(null)
  const [page,setPage]=useState(1)
  const [width,setWidth]=useState(0)
  const [error,setError]=useState('')
  const [ready,setReady]=useState(false)

  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>setWidth(Math.floor(entry.contentRect.width)))
    observer.observe(viewport.current)
    return ()=>observer.disconnect()
  },[])

  useEffect(()=>{
    const task=getDocument({url,useWasm:false,isEvalSupported:false,useSystemFonts:true})
    let current=true
    task.promise.then(pdf=>{if(current)setDocument(pdf)}).catch(()=>{
      if(current)setError('Dieses PDF konnte in der Vorschau nicht geöffnet werden.')
    })
    return ()=>{current=false;void task.destroy().catch(()=>{})}
  },[url])

  useEffect(()=>{
    if(!document||!width)return
    let current=true, rendering
    setReady(false)
    setError('')
    document.getPage(page).then(pdfPage=>{
      if(!current)return
      const original=pdfPage.getViewport({scale:1})
      const scale=Math.min(width/original.width,1.65)
      const density=Math.min(window.devicePixelRatio||1,2)
      const dimensions=pdfPage.getViewport({scale:scale*density})
      const canvas=pageCanvas.current
      canvas.width=Math.max(1,Math.floor(dimensions.width))
      canvas.height=Math.max(1,Math.floor(dimensions.height))
      canvas.style.width=dimensions.width/density+'px'
      rendering=pdfPage.render({canvas,viewport:dimensions})
      return rendering.promise.then(()=>{if(current)setReady(true)})
    }).catch(()=>{
      if(current)setError('Diese Seite konnte in der Vorschau nicht dargestellt werden.')
    })
    return ()=>{current=false;rendering?.cancel()}
  },[document,page,width])

  return <div className="research-pdf">
    {document&&<div className="actions research-page-controls">
      <button className="btn" disabled={page===1} onClick={()=>setPage(page-1)}>Zurück</button>
      <span role="status">Seite {page} von {document.numPages}</span>
      <button className="btn" disabled={page===document.numPages} onClick={()=>setPage(page+1)}>Weiter</button>
    </div>}
    <div className="research-canvas" ref={viewport}>
      {error?<p role="alert" className="error">{error}</p>:!ready&&<p role="status" className="muted">PDF wird geladen …</p>}
      <canvas ref={pageCanvas} hidden={!ready||!!error} role="img" aria-label={title+' · Seite '+page}/>
    </div>
  </div>
}
