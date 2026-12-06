import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addSceneObject, defaultScene, validateScene } from '../src/scene-models.js'
import { simulate } from '../src/scene-engines.js'

const run=scene=>simulate(validateScene(scene,scene.subject))

test('Matter.js: Richtungswechsel und Impuls beim elastischen Stoß',()=>{
  const result=run(defaultScene('physics'))
  const start=result.frames[0], end=result.frames.at(-1)
  assert.ok(Math.abs(start.measurements[0].values[2]-2)<1e-10)
  assert.ok(end.measurements[0].values[2]<0)
  assert.ok(end.measurements[1].values[2]>0)
  assert.ok(Math.abs(end.extra[1]-start.extra[1])<1e-5)
})

test('Astronomy Engine: weiterer Planet und Erdbahn in AE',()=>{
  const scene=addSceneObject(defaultScene('astronomy'),'planet')
  const result=run(scene)
  assert.equal(result.frames[0].measurements.length,3)
  assert.equal(result.frames[0].date,'2026-01-01')
  assert.ok(Math.abs(result.frames[0].measurements[0].values[2]-1)<.03)
  const copy=structuredClone(scene)
  copy.objects[2].body='Earth'
  assert.throws(()=>run(copy),/einmal/)
})

test('ODEX: Änderung der Startpopulation und Erhaltung des Gesamtstoffs',()=>{
  const base=defaultScene('biology')
  const changed=structuredClone(base)
  changed.objects[1].initial=32
  assert.notDeepEqual(run(base).frames[20].values,run(changed).frames[20].values)
  const reaction=addSceneObject(defaultScene('chemistry'),'reaction')
  const frames=run(reaction).frames
  assert.ok(frames.at(-1).values[2]>.1)
  assert.ok(frames.every(frame=>Math.abs(frame.extra[1]-1)<1e-7))
})
