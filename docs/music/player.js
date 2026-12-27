// The band plays round after round. Each one has new ornaments, and the last gong rings into the next.
const ROUND = 32
export function player(button, words) {
  let context, worker, next = 0, timer
  const render = () => new Promise((done, failed) => {
    worker.onmessage = e => done(e.data); worker.onerror = failed
    worker.postMessage(1 + Math.floor(Math.random() * 1e9))
  })
  const stop = () => {
    clearTimeout(timer); context?.close(); worker?.terminate(); context = worker = null
    button.textContent = words.play; button.setAttribute('aria-pressed', 'false')
  }
  async function round(mine) {
    const [left, right] = await render()
    if (mine !== context) return
    const buffer = mine.createBuffer(2, left.length, 48000), source = mine.createBufferSource()
    buffer.copyToChannel(left, 0); buffer.copyToChannel(right, 1)
    source.buffer = buffer; source.connect(mine.destination)
    next = Math.max(next, mine.currentTime + .06); source.start(next); next += ROUND
    button.textContent = words.stop
    timer = setTimeout(() => round(mine).catch(stop), (next - mine.currentTime - 6) * 1000)
  }
  button.addEventListener('click', () => {
    if (context) return stop()
    context = new AudioContext(); worker = new Worker(new URL('worker.js', import.meta.url)); next = 0
    button.textContent = words.wait; button.setAttribute('aria-pressed', 'true')
    document.querySelectorAll('video[controls]').forEach(v => v.pause())
    round(context).catch(() => { stop(); button.textContent = words.failed })
  })
  document.querySelectorAll('video[controls]').forEach(v => v.addEventListener('play', () => { if (context && !v.muted) stop() }))
}
