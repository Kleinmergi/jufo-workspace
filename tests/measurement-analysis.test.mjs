import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calculus } from '../src/measurement-analysis.mjs'

test('Integral und Ableitung verwenden interpolierte Grenzen und behandeln Nulldurchgänge',()=>{
  const result=calculus([{x:3,y:4},{x:0,y:-2}],.5,2)
  assert.deepEqual(result.curve,[{x:.5,y:-1},{x:2,y:2}])
  assert.deepEqual(result.derivative,[{x:1.25,y:2}])
  assert.equal(result.signed,.75)
  assert.equal(result.area,1.25)
  assert.match(calculus([{x:1,y:2},{x:1,y:3}]).error,/denselben/)
  assert.match(calculus([{x:0,y:0},{x:1,y:2}],2,4).error,/X-Bereich/)
})
