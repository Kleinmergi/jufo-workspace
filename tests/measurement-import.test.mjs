import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readMeasurements } from '../src/measurement-import.mjs'

test('Tabellenimport übernimmt Einheiten, Textspalten und Dezimalkommas',async()=>{
  const tsv=new File(['Standort\tTemperatur [°C]\nDorf\t12,5\n'],'messung.tsv')
  const result=await readMeasurements([tsv])
  assert.deepEqual(result.columns,[{name:'Standort',unit:'',kind:'text'},{name:'Temperatur',unit:'°C'}])
  assert.deepEqual(result.rows,[['Dorf','12,5']])
  const json=new File(['[{"Ort":"Dorf","Messwert":4},{"Messwert":5}]'],'messung.json')
  assert.deepEqual((await readMeasurements([json])).rows,[['Dorf','4'],['','5']])
})

test('FITS-Import wertet skalierte Big-Endian-Pixel aus und überspringt BLANK',async()=>{
  const cards=['SIMPLE  = T','BITPIX  = 16','NAXIS   = 2','NAXIS1  = 2','NAXIS2  = 2','BSCALE  = 2','BZERO   = 10','BLANK   = -999','END']
  const header=cards.map(card=>card.padEnd(80)).join('').padEnd(2880)
  const pixels=Buffer.alloc(2880)
  ;[0,2,4,-999].forEach((value,i)=>pixels.writeInt16BE(value,i*2))
  const result=await readMeasurements([new File([header,pixels],'himmel.fits')])
  assert.deepEqual(result.rows,[['himmel.fits','2','2','3','10','14','14','4','18']])
  await assert.rejects(readMeasurements([new File(['broken'],'kaputt.fits')]),/zweidimensionales FITS/)
})
