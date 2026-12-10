// Fundo do computador em WebGL, versão económica do EtherFabric (só ondas, sem rato).
// Shader adaptado do componente EtherFabric da React Bits (parte gratuita), https://reactbits.dev
// Nunca corre no telemóvel: o main.tsx só importa este ficheiro com ecrã ≥ 900 px.
// Poupança: metade da resolução, 30 fps, grão fixo em CSS, pára sem foco e com Reduzir movimento.

const VERTEX = `#version 300 es
const vec2 c[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() { gl_Position = vec4(c[gl_VertexID], 0.0, 1.0); }`

const FRAGMENT = `#version 300 es
precision mediump float;
out vec4 outColor;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uC0, uC1, uC2, uC3;

vec2 warp(vec2 p, float t) {
  float a = 1.35;
  for (int i = 0; i < 6; i++) {
    float ph = float(i) * 1.618;
    p.x += a * sin(p.y * 1.25 + t * 0.16 + ph * 2.39);
    p.y += a * cos(p.x * 1.85 + t * 0.12 + ph * 1.73);
    a *= 0.52;
  }
  return p;
}
float band(float lo, float hi, float x) { float c = (lo + hi) * 0.5, w = (hi - lo) * 0.5; return smoothstep(c - w, c + w + 1e-4, x); }

void main() {
  vec2 st = gl_FragCoord.xy / uRes - 0.5;
  st.x *= uRes.x / uRes.y;
  float ca = cos(0.436), sa = sin(0.436); // 25°
  st = mat2(ca, sa, -sa, ca) * st * (2.2 / 1.15);
  vec2 wp = warp(st, uTime);
  float m1 = sin((wp.x * 1.55 + wp.y * 0.95) * 0.9) * 0.5 + 0.5;
  float m2 = sin((wp.x * 0.85 - wp.y * 1.35) * 0.9 + uTime * 0.08) * 0.5 + 0.5;
  float p = mix(m1, m2, 0.12);
  vec3 col = uC0;
  col = mix(col, uC1, band(0.08, 0.52, p));
  col = mix(col, uC2, band(0.6, 0.86, p));
  col = mix(col, uC3, band(0.84, 0.97, p));
  float sh = pow(sin(wp.x * 0.22 + wp.y * 0.12 - uTime * 0.4) * 0.5 + 0.5, 8.0) * 0.8;
  float low = 1.0 - smoothstep(0.5, 0.66, p);
  col += uC2 * 0.22 * sh * low + uC3 * 0.38 * sh * (1.0 - low);
  outColor = vec4(col, 1.0);
}`

const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] }
const COLORS = ['#161316', '#4f1416', '#BF0000', '#DDDDDD'] // fundo escuro, bordô escuro (#840505 com #242024), vermelho, reflexo
const SCALE = 0.5 // desenha a metade da resolução; o tecido é desfocado, não se nota
const FRAME = 1000 / 30

export function startFabric(host: HTMLElement) {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' })
  if (!gl) return // sem WebGL fica o fundo em CSS
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
  const prog = gl.createProgram()!
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAGMENT))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
  gl.useProgram(prog)
  gl.bindVertexArray(gl.createVertexArray())
  const u = (n: string) => gl.getUniformLocation(prog, n)
  ;['uC0', 'uC1', 'uC2', 'uC3'].forEach((n, i) => gl.uniform3fv(u(n), rgb(COLORS[i])))
  const uRes = u('uRes'), uTime = u('uTime')

  host.prepend(canvas)
  host.classList.add('gl')
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  let raf = 0, last = 0, time = 12 // começa já com ondas formadas

  const draw = () => { gl.uniform1f(uTime, time); gl.drawArrays(gl.TRIANGLES, 0, 3) }
  const resize = () => {
    canvas.width = Math.max(1, Math.round(innerWidth * SCALE))
    canvas.height = Math.max(1, Math.round(innerHeight * SCALE))
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(uRes, canvas.width, canvas.height)
    draw()
  }
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    if (now - last < FRAME) return
    time += Math.min(0.1, (now - (last || now)) / 1000) * 0.5
    last = now
    draw()
  }
  const play = () => { if (!raf && !still && document.hasFocus() && !document.hidden) { last = 0; raf = requestAnimationFrame(loop) } }
  const pause = () => { cancelAnimationFrame(raf); raf = 0 }

  addEventListener('resize', resize)
  addEventListener('focus', play)
  addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()))
  resize()
  play()
}
