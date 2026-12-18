import statisticsSource from '../node_modules/simple-statistics/dist/simple-statistics.min.js?raw'
import seedSource from 'seedrandom/seedrandom.min.js?raw'
import odeSource from 'odex/src/odex.js?raw'

const libraries=[
  statisticsSource,seedSource,
  'const ode = (() => { const exports = {};\n'+odeSource+'\nreturn exports })()'
].join('\n;\n')

function makeApi(){
  const output={charts:[],tables:[],logs:[]}
  const trim=(value,max=160)=>String(value??'').slice(0,max)
  function number(value){
    const text=String(value??'').trim().replace(',','.')
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)?Number(text):NaN
  }
  function chart(title,x,y,series,mode='line'){
    if(output.charts.length>=4)throw new Error('Pro Lauf sind bis zu vier Diagramme möglich.')
    if(!Array.isArray(series)||!series.length||series.length>8)throw new Error('Ein Diagramm braucht ein bis acht Datenreihen.')
    const data=series.map(item=>{
      if(!Array.isArray(item.points)||item.points.length>5000)throw new Error('Eine Datenreihe unterstützt bis zu 5.000 Punkte.')
      if(item.points.some(point=>!Array.isArray(point)||!Number.isFinite(point[0])||!Number.isFinite(point[1])))
        throw new Error('Jeder Diagrammpunkt braucht zwei endliche Zahlen.')
      return {label:trim(item.label),scatter:!!item.scatter,points:item.points.map(([x,y])=>[x,y])}
    })
    output.charts.push({title:trim(title),x:trim(x),y:trim(y),mode:mode==='bar'?'bar':'line',series:data})
  }
  function table(title,columns,rows){
    if(output.tables.length>=4||!Array.isArray(columns)||!columns.length||columns.length>20||
        !Array.isArray(rows)||rows.length>5000)throw new Error('Pro Lauf: maximal vier Tabellen mit je 20 Spalten und 5.000 Zeilen.')
    output.tables.push({title:trim(title),columns:columns.map(value=>trim(value)),rows:rows.map(row=>{
      if(!Array.isArray(row)||row.length!==columns.length)throw new Error('Jede Tabellenzeile muss zur Spaltenanzahl passen.')
      return row.map(value=>typeof value==='number'&&Number.isFinite(value)?value:trim(value,260))
    })})
  }
  function log(...values){
    if(output.logs.length<30)output.logs.push(values.slice(0,20).map(value=>trim(value,500)).join(' '))
  }
  return {output,number,chart,table,log}
}

export function simulationSource(code,csv){
  return `${libraries}
const __respond = self.postMessage.bind(self);
self.postMessage = undefined;
self.Worker = undefined;
self.SharedWorker = undefined;
const {output: __output, number, chart, table, log} = (${makeApi.toString()})();
console.log = log;
console.warn = log;
const csv = ${JSON.stringify(csv)};
const stats = globalThis.ss;
const seedrandom = Math.seedrandom;
async function __runExperiment() {
"use strict";
${code}
}
__runExperiment().then(
  () => __respond(__output),
  error => __respond({error: String(error?.message ?? error).slice(0, 500)})
);`
}
