import { strToU8, zipSync } from 'fflate'
import { download } from './shared'

const escape=value=>String(value??'').replace(/[<>&"']/g,key=>({
  '<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'
}[key]))
const htmlDocument=(title,lines)=>`<!doctype html><html lang="de"><meta charset="utf-8"><title>${escape(title)}</title>
<style>@page{size:A4;margin:18mm}body{max-width:760px;margin:2rem auto;padding:0 1rem;font:16px/1.55 system-ui;color:#17212b;background:#fff}h1,h2,h3{break-after:avoid;line-height:1.2}p{white-space:pre-wrap;overflow-wrap:anywhere}@media print{body{margin:0;padding:0}}</style>
<body>${lines.map(({tag,text})=>`<${tag}>${escape(text)}</${tag}>`).join('\n')}</body></html>`

function wordDocument(lines){
  const paragraphs=lines.map(({tag,text})=>{
    const level={h1:0,h2:1,h3:2}[tag]
    const properties=level===undefined?'':`<w:pPr><w:keepNext/><w:outlineLvl w:val="${level}"/></w:pPr>`
    const style=level===undefined?'':`<w:rPr><w:b/><w:sz w:val="${[42,32,26][level]}"/></w:rPr>`
    const body=String(text).split('\n').map(line=>`<w:t xml:space="preserve">${escape(line.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,''))}</w:t>`).join('<w:br/>')
    return `<w:p>${properties}<w:r>${style}${body}</w:r></w:p>`
  }).join('')
  return zipSync({
    '[Content_Types].xml':strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels':strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml':strToU8(`<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1020" w:right="1020" w:bottom="1020" w:left="1020"/></w:sectPr></w:body></w:document>`)
  })
}

export function exportReport(format,title,lines){
  if(format==='docx'){
    download('Forschungsbericht.docx',wordDocument(lines),'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    return
  }
  const html=htmlDocument(title,lines)
  if(format==='html'){download('Forschungsbericht.html',html,'text/html;charset=utf-8');return}
  const paper=window.open('','_blank')
  if(!paper)throw new Error('Erlaube ein neues Fenster für die PDF-Druckansicht.')
  paper.opener=null
  paper.document.write(html)
  paper.document.close()
  if(paper.document.readyState==='complete')paper.print()
  else paper.addEventListener('load',()=>paper.print(),{once:true})
}
