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

const parserPrompt=`Ich arbeite mit dem Datei-Parser in JuFo Workspace. Analysiere die angehängte Messdatei oder den anonymisierten Ausschnitt und schreibe dafür einen passenden JavaScript-Parser.

Mein Ziel: [Welche Messwerte brauche ich? Welche Einheit soll jede Spalte haben?]
Infos zur Datei: [Gerät, Exportprogramm oder Format, falls bekannt.]

1. Prüfe den tatsächlichen Aufbau der Datei. Achte auf Kopfzeilen, verschachtelte Daten, Trennzeichen, Dezimalkommas, Zeitstempel und fehlende Werte. Bei Binärdaten prüfe anhand der Formatbeschreibung auch Byte-Reihenfolge und Skalierung. Wenn für einen verlässlichen Parser Angaben fehlen, frage gezielt nach. Erfinde keine Messwerte, Einheiten oder Dateistrukturen.
2. Schreibe genau eine Funktion function parse({ text, bytes, name }) { … }. text ist der als UTF-8 gelesene Inhalt, bytes ist ein Uint8Array mit den Originaldaten, name ist der Dateiname. Verwende nur JavaScript ohne Imports, externe Bibliotheken, Netzwerkzugriffe oder DOM.
3. Gib { columns, rows } zurück. columns ist eine Liste eindeutiger Spaltennamen (maximal 48, je 100 Zeichen), etwa "Zeit [s]". rows ist eine Liste von maximal 5000 Zeilen, jeweils mit genau einem Wert pro Spalte. Erlaubt sind endliche Zahlen, Texte mit maximal 180 Zeichen, Wahrheitswerte und null für fehlende Werte. Übernimm Nullwerte korrekt und erhalte die ursprüngliche Reihenfolge. Falls das Ergebnis zu groß ist, erkläre, wie ich eine sinnvolle Teilmenge auswählen kann.
4. Prüfe die Struktur im Code und melde verständliche Fehler. Verarbeite die Werte aus den Funktionsargumenten, damit der Parser auch für weitere Dateien desselben Formats funktioniert.
5. Gib mir den kopierbaren Funktionscode in einem JavaScript-Codeblock. Zeige darunter, sofern die Beispieldaten verfügbar sind, die erwarteten Spalten und die ersten ein bis zwei Zeilen zur Kontrolle. Nenne getroffene Annahmen.`

export default function MeasurementParser({file,url,close,apply}){
  const [code,setCode]=useState(example),[ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null)
  const promptField=useRef(),[copied,setCopied]=useState(false)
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
    <details>
      <summary>KI-Prompt für deinen Parser</summary>
      <p>Ergänze dein Ziel und gib der KI die Datei oder einen anonymisierten Ausschnitt. Bei Binärdateien hilft eine Formatbeschreibung. Füge den erzeugten Funktionscode unten ein und vergleiche die erste Zeile mit deiner Datei.</p>
      <label className="field"><span>Prompt zum Kopieren</span><textarea ref={promptField} readOnly rows={8} value={parserPrompt}/></label>
      <button className="btn" type="button" onClick={async()=>{
        setCopied(false)
        try{await navigator.clipboard.writeText(parserPrompt);setCopied(true)}
        catch{promptField.current?.focus();promptField.current?.select()}
      }}>Prompt kopieren</button>
      {copied&&<span role="status"> Prompt kopiert.</span>}
    </details>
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
