// Water that went over the rim of the glass on Home. It falls beside the glass, spreads on the shelf, runs over the shelf's
// edge, trickles down the front of the card and drips off. Each bit of water is a particle; they are drawn as one liquid.
import { h } from './dom.js';

const MOST = 260, BIT = 0.0016; // particles at once, and how much water each one is (mean depth in the glass)
const FRONT = 1.3, BACK = -1.45; // the shelf's edges, in glass radii

/**
 * The movement. `eye(x, y, z)` tells where a point of the scene is on the canvas, in pixels: { x, y, near }.
 * `size()` gives { left, right, edge, foot, end }: the card's sides, its top edge, its bottom, and where the picture ends; the shelf's
 * sides start `inset` further in and come closer by `slant` for each pixel to the back.
 */
export function makeSpill(eye, size, rnd = Math.random) {
  let owed = 0;
  const spill = {
    bits: [],
    /** `gone`: what went over the rim, as makeBody's step gives it. `gx`, `gz`, `gy`: the pull to the side, to the front and down. */
    step(gone, gx, gz, gy, rim, dt) {
      const { bits } = spill, box = size();
      owed = Math.min(0.03, owed + gone.much);
      while (owed > BIT && bits.length < MOST) {
        owed -= BIT;
        const a = Math.atan2(gone.z, gone.x) + (rnd() - 0.5) * 0.22, v = 0.35 + rnd() * 0.2;
        bits.push({ on: 'air', x: Math.cos(a) * 1.01, y: rim - rnd() * 0.05, z: Math.sin(a) * 1.01, vx: Math.cos(a) * v, vy: -rnd() * 0.3, vz: Math.sin(a) * v, r: 0.045 + rnd() * 0.03, age: 0, hop: rnd() < 0.22 });
      }
      const flat = bits.filter((b) => b.on === 'table'), wall = bits.filter((b) => b.on === 'card');
      // On the shelf the bits push each other apart, which spreads the puddle, and hold on to each other, which keeps it in one piece.
      for (let i = 0; i < flat.length; i++) for (let k = i + 1; k < flat.length; k++) {
        const a = flat[i], b = flat[k], dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
        if (d2 > 0.09 || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), f = (d < 0.15 ? (1 - d / 0.15) * 16 : -(1 - Math.abs(d - 0.22) / 0.08) * (d < 0.3 ? 1.1 : 0)) * dt / d;
        a.vx -= dx * f; a.vz -= dz * f; b.vx += dx * f; b.vz += dz * f;
      }
      // Trickles join: a bit on the card is drawn to the ones just below it and beside it.
      for (const a of wall) for (const b of wall) {
        const dx = b.x - a.x, dy = b.y - a.y;
        if (a !== b && Math.abs(dx) < 9 && dy > -2 && dy < 22) a.vx += Math.sign(dx) * Math.min(Math.abs(dx), 4) * 9 * dt;
      }
      for (const b of bits) {
        b.age += dt;
        if (b.on === 'air') {
          b.vx += gx * 0.8 * dt; b.vy -= Math.max(0.5, gy) * 16 * dt;
          b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
          if (b.y > 0) continue;
          if (b.hop) { b.hop = false; b.y = 0.01; b.vy = 1.3 + rnd() * 1.5; b.vx += (rnd() - 0.5) * 2.4; b.vz += (rnd() - 0.5) * 1.6; b.r *= 0.55; continue; }
          const a = rnd() * 6.28, v = rnd() * 0.9;
          Object.assign(b, { on: 'table', y: 0, vx: b.vx * 0.6 + Math.cos(a) * v, vz: b.vz * 0.6 + Math.sin(a) * v, age: 0, grip: 0.75 + rnd() * 0.5 });
        } else if (b.on === 'table') {
          b.vx += (gx * 1.3 - b.vx * 3 * b.grip) * dt; b.vz += (1.2 + gz * 3 - b.vz * 3 * b.grip) * dt; // the shelf slopes a little to the front
          b.x += b.vx * dt; b.z = Math.max(BACK, b.z + b.vz * dt);
          const far = Math.hypot(b.x, b.z);
          if (far < 1.06) { b.x *= 1.06 / far; b.z *= 1.06 / far; } // round the foot of the glass
          const p = eye(b.x, 0, b.z);
          const inset = box.inset + Math.max(0, box.edge - p.y) * box.slant, side = p.x < box.left + inset || p.x > box.right - inset;
          if (b.z >= FRONT || side) {
            Object.assign(b, { on: side ? 'drip' : 'card', x: side ? Math.max(box.left - 3, Math.min(box.right + 3, p.x)) : p.x, y: Math.min(p.y, box.edge), vx: 0, vy: side ? 40 : 12, r: b.r * p.near, age: 0, stay: 0.1 + rnd() * 0.35 });
          }
        } else if (b.on === 'card') {
          // Big drops run, small ones stick; none runs quite straight.
          const pull = b.r > 2.1 ? 1 : 0.35;
          b.vy += (520 * pull * Math.max(0.4, gy) - b.vy * 5) * dt;
          b.vx += (gx * 160 * pull + Math.sin(b.y * 0.11 + b.r * 40) * 60 - b.vx * 7) * dt;
          b.x = Math.max(box.left + 3, Math.min(box.right - 3, b.x + b.vx * dt)); b.y += b.vy * dt;
          if (b.y > box.foot - 2) { b.y = box.foot - 2; b.vy = 0; b.vx = 0; b.stay -= dt; b.r = Math.min(3.6, b.r + dt * 1.6); if (b.stay < 0) b.on = 'drip'; } // it hangs, swells and lets go
        } else {
          b.vy += 1500 * dt; b.vx = 0; b.y += b.vy * dt;
          if (b.y > box.end + 20) b.r = 0;
        }
        if ((b.on === 'table' && b.age > 4) || (b.on === 'card' && b.age > 6)) b.r -= b.r * 0.9 * dt; // it dries
      }
      spill.bits = bits.filter((b) => b.r > (b.on === 'table' || b.on === 'air' ? 0.016 : 0.7));
    },
  };
  return spill;
}

/* ---------- picture ---------- */
// First every particle is a soft spot; where spots add up there is water. What touched the shelf or the card stays wet for a while.
const SPOT = [`#version 300 es
in vec4 at; in vec3 how; uniform vec2 size; out vec2 turn; out vec2 stretch; flat out float air;
void main() {
  float wide = max(at.z, at.w); gl_Position = vec4(at.x / size.x * 2. - 1., 1. - at.y / size.y * 2., 0., 1.); gl_PointSize = wide * 2.;
  turn = how.xy; stretch = vec2(wide / at.z, wide / at.w); air = how.z;
}`, `#version 300 es
precision highp float; in vec2 turn; in vec2 stretch; flat in float air; out vec4 color;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.; q = vec2(dot(q, turn), dot(q, vec2(-turn.y, turn.x))) * stretch;
  float a = max(0., 1. - dot(q, q)); color = vec4(a * a * mix(vec2(.62, 0.), vec2(0., .62), air), 0., 0.);
}`];
const PLAIN = `#version 300 es
in vec2 at; out vec2 uv; void main() { uv = at * .5 + .5; gl_Position = vec4(at, 0., 1.); }`;
const WET = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D before, now; uniform float keep; out vec4 color;
void main() { color = vec4(max(texture(before, uv).r * keep, min(1.2, texture(now, uv).r)), 0., 0., 1.); }`;
const LIQUID = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D before, now; uniform vec2 texel; out vec4 color;
float thick(vec2 p) { return texture(before, p).r + texture(now, p).g; }
float soft(vec2 p) { vec2 t = texel * .6; return .25 * (thick(p + t) + thick(p - t) + thick(p + vec2(t.x, -t.y)) + thick(p + vec2(-t.x, t.y))); }
void main() {
  float t = soft(uv), cover = smoothstep(.27, .33, t);
  float shade = smoothstep(.22, .42, texture(before, uv + texel * vec2(-1.2, 2.2)).r) * (1. - cover) * .20;
  vec2 g = vec2(soft(uv + vec2(texel.x, 0.)) - soft(uv - vec2(texel.x, 0.)), soft(uv + vec2(0., texel.y)) - soft(uv - vec2(0., texel.y)));
  float deep = smoothstep(.27, 1.05, t), airy = clamp(texture(now, uv).g / max(t, .01) * 1.6, 0., 1.);
  vec3 n = normalize(vec3(-g * mix(9., 3., deep), 1.));
  float rim = 1. - n.z; // how steep the surface is here
  // Light comes from the upper left, goes in, and gathers at the far side: dark where it enters, bright where it leaves.
  float leaves = clamp(dot(n.xy, normalize(vec2(.5, -.75))), -1., 1.);
  vec3 c = mix(vec3(.10, .90, .45), vec3(.0, .64, .30), deep * .55 + rim * .35);
  c = mix(c, vec3(.72, 1., .80), max(0., leaves) * .75);
  c = mix(c, vec3(.0, .34, .20), max(0., -leaves) * .55);
  c = mix(c, vec3(.25, 1., .56), airy * smoothstep(.35, .0, rim) * .55); // a stream is lit right through
  float a = mix(mix(.28, .62, deep) + .30 * rim, .90, airy);
  float spark = smoothstep(.93, .985, dot(n, normalize(vec3(-.46, .52, .72)))) + .35 * smoothstep(.97, .995, dot(n, normalize(vec3(.40, .10, .91)))) * rim * 3.;
  a = clamp(a + spark, 0., 1.) * cover;
  c = mix(c, vec3(1.), clamp(spark, 0., 1.) * .95);
  color = vec4(c * a, a + shade * (1. - a));
}`;

/** Draws on `canvas`; null without WebGL2. */
export function spillPainter(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const fine = gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float');
  const build = (vertex, fragment, names) => {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); }
    names.forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error(gl.getAttachedShaders(program).map((s) => gl.getShaderInfoLog(s)).join()); return null; }
    return program;
  };
  const spots = build(...SPOT, ['at', 'how']), wet = build(PLAIN, WET, ['at']), liquid = build(PLAIN, LIQUID, ['at']);
  if (!spots || !wet || !liquid) return null;
  const at = (program, name) => gl.getUniformLocation(program, name);
  const spotData = gl.createBuffer(), corner = gl.createBuffer(), data = new Float32Array(MOST * 7);
  gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  let wide = 0, tall = 0, now = null, film = null, next = null;
  const layer = () => {
    const texture = gl.createTexture(), frame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, fine ? gl.RGBA16F : gl.RGBA8, wide, tall, 0, gl.RGBA, fine ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { texture, frame };
  };
  const drop = (l) => { if (l) { gl.deleteTexture(l.texture); gl.deleteFramebuffer(l.frame); } };
  const whole = (program, target, textures) => {
    gl.useProgram(program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, target ? wide : canvas.width, target ? tall : canvas.height);
    textures.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.texture); gl.uniform1i(at(program, i ? 'now' : 'before'), i); });
    gl.bindBuffer(gl.ARRAY_BUFFER, corner);
    gl.disableVertexAttribArray(1); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return (bits, eye, w, tallPx, seconds) => {
    if (w !== wide || tallPx !== tall) { wide = w; tall = tallPx; [now, film, next].forEach(drop); [now, film, next] = [layer(), layer(), layer()]; }
    bits.forEach((b, i) => {
      let x = b.x, y = b.y, long, short, dx = 1, dy = 0, air = 0;
      if (b.on === 'air') {
        const p = eye(b.x, b.y, b.z), q = eye(b.x + b.vx * 0.05, b.y + b.vy * 0.05, b.z + b.vz * 0.05), away = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        [x, y, dx, dy, air] = [p.x, p.y, (q.x - p.x) / away, (q.y - p.y) / away, 1];
        short = b.r * p.near * 2; long = short + away * 0.9;
      } else if (b.on === 'table') {
        const p = eye(b.x, 0, b.z);
        [x, y] = [p.x, p.y]; long = b.r * p.near * 3.6; short = long * 0.40; // seen flat, from a little above
      } else { short = b.r * 1.75; long = short * (1.05 + Math.min(1.6, Math.abs(b.vy) / 90)); [dx, dy] = [0, 1]; if (b.on === 'drip' && b.vy > 30) air = 1; }
      data.set([x, y, long, short, dx, dy, air], i * 7);
    });
    gl.useProgram(spots);
    gl.bindFramebuffer(gl.FRAMEBUFFER, now.frame); gl.viewport(0, 0, wide, tall); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (bits.length) {
      gl.uniform2f(at(spots, 'size'), wide, tall);
      gl.bindBuffer(gl.ARRAY_BUFFER, spotData); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, bits.length * 7), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, bits.length); gl.disable(gl.BLEND);
    }
    gl.useProgram(wet); gl.uniform1f(at(wet, 'keep'), Math.exp(-seconds / 0.75));
    whole(wet, next.frame, [film, now]);
    [film, next] = [next, film];
    gl.useProgram(liquid); gl.uniform2f(at(liquid, 'texel'), 1 / wide, 1 / tall);
    whole(liquid, null, [film, now]);
  };
}
export const spillCanvas = () => h('canvas', { class: 'spill', 'aria-hidden': 'true' });
