import assert from 'node:assert/strict'
import test from 'node:test'
import { forecastEvidence,formatForecastValue } from '../src/utils/forecastEvidence.mjs'
test('no evidence or report-only gain cannot imply actual comparative performance',()=>{
 const absent=forecastEvidence(null)
 assert.equal(absent.visible,0);assert.equal(absent.paired,false)
 const insufficient=forecastEvidence({trtr_mae:2,tstr_mae:-1,augmented_mae:NaN,persistence_mae:0,augmentation_gain_percent:90})
 assert.equal(insufficient.visible,2)
 assert.equal(insufficient.rows[3].value,0)
 assert.equal(insufficient.hasOnlyReportedRatio,true)
 assert.equal(insufficient.difference,null)
})
test('zero baseline does not produce relative gains while a real zero remains distinct from missing',()=>{
 const result=forecastEvidence({trtr_mae:0,augmented_mae:.01,augmentation_gain_percent:40})
 assert.equal(result.paired,true);assert.equal(result.zeroBaseline,true)
 assert.equal(result.difference,.01);assert.equal(result.relativeChange,null)
 assert.equal(formatForecastValue(0),'0');assert.equal(formatForecastValue(null),'未提供')
 assert.notEqual(formatForecastValue(.000000017),'0')
})
test('absolute and percent comparison use actual values, not claim; rounded and malformed discrepancies guarded',()=>{
 const actual=forecastEvidence({trtr_mae:2,augmented_mae:1.5,augmentation_gain_percent:90})
 assert.equal(actual.difference,-.5);assert.equal(actual.relativeChange,-25)
 assert.equal(actual.ratioMismatch,true)
 assert.equal(forecastEvidence({trtr_mae:2,augmented_mae:1.5,augmentation_gain_percent:25.08}).ratioMismatch,false)
 assert.equal(forecastEvidence({trtr_mae:Number.MIN_VALUE,augmented_mae:10}).relativeChange,null)
})
