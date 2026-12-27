// Renders one round of the dance per message, away from the page, so that nothing stutters.
let band
onmessage = async ({ data: seed }) => {
  band ??= (await WebAssembly.instantiate(await (await fetch('band.wasm')).arrayBuffer(), {})).instance.exports
  const at = band.dance(seed)
  const all = new Float32Array(band.memory.buffer, at, band.len()), n = all.length / 2
  const left = new Float32Array(n), right = new Float32Array(n)
  for (let i = 0; i < n; i++) { left[i] = all[2 * i]; right[i] = all[2 * i + 1] }
  postMessage([left, right], [left.buffer, right.buffer])
}
