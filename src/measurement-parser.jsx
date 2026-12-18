import React,{useEffect,useRef,useState} from 'react'
import { CodeEditor } from './simulation-studio'
import { Modal } from './shared'

const example=`function parse({ text, bytes, name }) {
  // Passe den Pfad zur Liste an deine Datei an.
  const data = JSON.parse(text);
  const messungen = Array.isArray(data) ? data : data.messungen;
  return {
    columns: ["Zeit [s]", "Messwert"],
    rows: messungen.map(m => [m.zeit, m.wert])
  };
}`

export default function MeasurementParser({file,url,close,apply}){
  const [code,setCode]=useState(example),[ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null)
  const frame=useRef(), job=useRef(0), timer=useRef(), fetchJob=useRef()
  function finish(message){
    clearTimeout(timer.current)
    setBusy(false)
    setError(message)
  }
  useEffect(()=>{
    function receive(event){
      if(event.origin!=='null'||event.source!==frame.current?.contentWindow)return
      if(event.data?.type==='simulation-ready')setReady(true)
      if(!timer.current||event.data?.type!=='simulation-result'||event.data.id!==job.current)return
      finish(event.data.error||event.data.result?.error||'')
      timer.current=null
      if(Array.isArray(event.data.result?.columns)&&Array.isArray(event.data.result?.rows))setResult(event.data.result)
    }
    window.addEventListener('message',receive)
    return ()=>{window.removeEventListener('message',receive);clearTimeout(timer.current);fetchJob.current?.abort()}
  },[])
  async function run(){
    setBusy(true);setError('');setResult(null)
    fetchJob.current=new AbortController()
    try{
      if(code.length>50000)throw new Error('Der Parser darf höchstens 50.000 Zeichen enthalten.')
      const response=await fetch(url,{signal:fetchJob.current.signal})
      if(!response.ok)throw new Error('Die Datei konnte nicht geladen werden.')
      const input=await response.arrayBuffer()
      const name=file.data.title
      const source=`
        self.onmessage = async ({data}) => {
          try {
          const bytes = new Uint8Array(data);
          const text = new TextDecoder().decode(bytes);
          ${code}
          const {columns, rows} = await parse({text, bytes, name:${JSON.stringify(name)}});
          if(!Array.isArray(columns)||!columns.length||columns.length>48||
            columns.some(name=>typeof name!=='string'||!name.trim()||name.length>100)||
            !Array.isArray(rows)||rows.length>5000||rows.some(row=>!Array.isArray(row)||row.length!==columns.length))
            throw new Error('Erwartet werden bis zu 48 Spalten und 5000 gleich lange Datenzeilen.');
          const clean=rows.map(row=>Array.from(row,value=>{
            if(value==null)return '';
            if(!['number','string','boolean'].includes(typeof value)||String(value).length>180)
              throw new Error('Zellen brauchen Einzelwerte mit höchstens 180 Zeichen.');
            return String(value);
          }));
          postMessage({columns, rows:clean});
          } catch(error) { postMessage({error:String(error.message||error).slice(0,500)}); }
        };
      `
      const id=++job.current
      timer.current=setTimeout(()=>{timer.current=null;finish('Der Parser hat das Zeitlimit erreicht.')},7000)
      frame.current.contentWindow.postMessage({type:'simulate',id,source,input},'*',[input])
    }catch(cause){if(cause.name!=='AbortError')finish(cause.message)}
  }
  return <Modal title="Datei mit eigenem Parser öffnen" close={close} wide><div className="form">
    <p>{file.data.title} · JavaScript erhält den Dateiinhalt als <code>text</code> und <code>bytes</code>. Gib <code>columns</code> und <code>rows</code> zurück.</p>
    <CodeEditor value={code} label="JavaScript-Parser" onChange={value=>{setCode(value);setResult(null)}}/>
    <div className="actions">
      <button className="btn" type="button" disabled={!ready||busy} onClick={run}>Parser ausführen</button>
      {result&&<button className="btn primary" type="button" onClick={()=>apply(result)}>Als Messreihe öffnen</button>}
    </div>
    {result&&<p role="status">{result.rows.length} Zeilen · {result.columns.join(' · ')}</p>}
    {error&&<p className="error" role="alert">{error}</p>}
    <iframe ref={frame} title="Isolierter Parser" src="/simulation-runner.html" sandbox="allow-scripts" hidden
      onLoad={()=>frame.current?.contentWindow.postMessage({type:'simulation-connect'},'*')}/>
  </div></Modal>
}
