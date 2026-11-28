import test from 'node:test'
import assert from 'node:assert/strict'
import { exportFilename, isZip } from '../src/utils/studioDownload.mjs'
test('only a ZIP payload becomes a download, not a success page or proxy error', async () => {
  assert.equal(await isZip(new Blob(['<!doctype html>'], { type: 'application/zip' })), false)
  assert.equal(await isZip(new Blob(['{"error":"offline"}'])), false)
  assert.equal(await isZip(new Blob([Uint8Array.of(80, 75, 3, 4, 0)])), true)
  assert.equal(await isZip(new Blob([Uint8Array.of(80, 75, 5, 6, 0)])), true)
  assert.equal(await isZip(new Blob(['PK'])), false)
  assert.equal(exportFilename('run/subpath'), 'shuprophet-run_subpath.zip')
})
