// Optional Chromium smoke test. Run from the project root with playwright-core installed.
import { build } from 'esbuild'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE
  ? pathToFileURL(process.env.PLAYWRIGHT_CORE) : 'playwright-core')
const { outputFiles } = await build({
  stdin: { contents: 'import {loadChar,unloadChar} from "./src/assets.ts"; Object.assign(window,{loadChar,unloadChar})', resolveDir: process.cwd() },
  define: { 'import.meta.env.BASE_URL': '"/"' },
  bundle: true, write: false
})
const root = resolve('public/assets') + sep
const server = createServer(async (req, res) => {
  if (req.url === '/') return res.end('<script src="/loader.js"></script>')
  if (req.url === '/loader.js') {
    res.setHeader('Content-Type','application/javascript')
    return res.end(outputFiles[0].contents)
  }
  const file = resolve('public', '.' + req.url)
  if (file.startsWith(root)) {
    try { return res.end(await readFile(file)) } catch {}
  }
  res.writeHead(404).end()
})
const browser = await chromium.launch({executablePath: process.env.CHROME_BIN})
try {
  await new Promise(ok => server.listen(0,'127.0.0.1',ok))
  const tab = await browser.newPage()
  const requests = []
  tab.on('request', r => requests.push(new URL(r.url()).pathname))
  await tab.goto('http://127.0.0.1:' + server.address().port)
  const cast = process.argv.slice(2)
  if (!cast.length) cast.push(...Object.keys(JSON.parse(await readFile('art/batch-p12/manifest_p12.json')).characters))
  for (const char of cast) for (const style of ['full','chibi']) {
    const prefix = '/assets/chars/' + char + '/' + style + '_redraw_'
    const lazy = () => requests.filter(p => p.startsWith(prefix+'dance_') || p.startsWith(prefix+'gift_'))
    await tab.evaluate(async ([c,s]) => {
      const a = window.sheet = await window.loadChar(c,s)
      if (a.poses.dance.frames.length !== 8 || a.poses.dance.fps !== 8) throw Error('Base dance')
      for (const pose of ['dance_hop','dance_spin'])
        if (!a.hasLazyPose(pose) || a.poses[pose]) throw Error(pose)
    },[char,style])
    assert.deepEqual(lazy(),[])
    if (style === 'chibi') assert(requests.includes(prefix+'dance.webp'))
    const expected = []
    for (const key of ['dance_hop','dance_spin']) {
      await tab.evaluate(async k => {
        const a = window.sheet
        await Promise.all([a.loadPose(k),a.loadPose(k)])
        await a.loadPose(k)
        if (a.poses[k].frames.length !== 8 || a.poses[k].fps !== 8) throw Error(k)
      },key)
      expected.push(prefix+key+'.webp')
      assert.deepEqual(lazy(),expected)
    }
    await tab.evaluate(([c,s]) => window.unloadChar(c,s),[char,style])
  }
  console.log('Passed',cast.length*2,'atlases and',cast.length*4,'on-demand requests')
} finally {
  await browser.close()
  server.close()
}
