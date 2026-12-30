// The glass on Home: green water, as high as the share of the month's money that is left. Drawn in 3D with WebGL.
// The surface is a height field that follows the wave equation, so ripples travel, bounce off the glass and die out.
import { h, toast } from './dom.js';

/* ---------- waves ---------- */
export const N = 32; // cells along each side of the square around the glass
const DX = 2 / (N - 1), STEP = 1 / 120, SPEED = 2.1; // glass radii, seconds, radii per second
const at = (i) => -1 + i * DX;

/** The surface of round water, at rest. `rest()` is its mean height, which never changes: water is not lost in a wave. */
export function makeWaves() {
  const high = new Float32Array(N * N), speed = new Float32Array(N * N), push = new Float32Array(N * N);
  const cells = [], home = new Int32Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (Math.hypot(at(x), at(z)) <= 1) cells.push(z * N + x);
  const wet = new Set(cells);
  // A cell outside the glass takes the value of the wall next to it.
  for (let i = 0; i < N * N; i++) {
    if (wet.has(i)) { home[i] = i; continue; }
    const x = at(i % N), z = at(Math.floor(i / N));
    home[i] = cells.reduce((best, c) => { const d = Math.hypot(at(c % N) - x, at(Math.floor(c / N)) - z); return d < best[1] ? [c, d] : best; }, [0, 9])[0];
  }
  const near = cells.map((i) => [i - 1, i + 1, i - N, i + N].map((j, side) => (((side < 2 && Math.floor(j / N) !== Math.floor(i / N)) || !wet.has(j)) ? i : j))); // a wall sends the wave back
  const curve = (list, k, i) => (list[near[k][0]] + list[near[k][1]] + list[near[k][2]] + list[near[k][3]] - 4 * list[i]) / (DX * DX);
  return {
    high, home, cells,
    /** One step of STEP seconds; the glass is pushed sideways with `ax`, `az`. */
    step(ax = 0, az = 0) {
      cells.forEach((i, k) => { push[i] = SPEED * SPEED * curve(high, k, i) + 0.012 * curve(speed, k, i) - 0.7 * speed[i] + ax * at(i % N) + az * at(Math.floor(i / N)); });
      let mean = 0;
      for (const i of cells) { speed[i] += push[i] * STEP; high[i] += speed[i] * STEP; mean += high[i]; }
      mean /= cells.length;
      for (const i of cells) high[i] = Math.max(-0.4, Math.min(0.4, high[i] - mean));
    },
    /** Something hits the water at x, z. */
    drop(x, z, force, size = 0.22) {
      for (const i of cells) speed[i] -= force * Math.exp(-((at(i % N) - x) ** 2 + (at(Math.floor(i / N)) - z) ** 2) / (size * size));
    },
  };
}

/* ---------- tilt ---------- */
/** The whole surface leaning, as in a glass held at an angle: it swings past where gravity wants it and settles there. */
export function makeLean() {
  const lean = { x: 0, z: 0, vx: 0, vz: 0, toX: 0, toZ: 0 };
  /** One step; returns how hard the swing pushes the water, which makes waves of it. `most` is the steepest the glass has room for. */
  lean.step = (most) => {
    const want = (v) => Math.max(-most, Math.min(most, v)), ax = 38 * (want(lean.toX) - lean.x) - 2.6 * lean.vx, az = 38 * (want(lean.toZ) - lean.z) - 2.6 * lean.vz;
    lean.vx += ax * STEP; lean.vz += az * STEP;
    lean.x = want(lean.x + lean.vx * STEP); lean.z = want(lean.z + lean.vz * STEP);
    return [ax, az];
  };
  return lean;
}
/** Which way is down for the glass, from the phone's own axes: x to its right, z out of its screen. */
let usualZ = null;
export function leanFor({ x, y, z }, usual = z) {
  const g = Math.hypot(x, y, z) || 1;
  // Right edge down: the water goes right. Forward and back counts from how the phone is usually held.
  return [Math.tan(Math.max(-0.9, Math.min(0.9, Math.asin(Math.max(-1, Math.min(1, x / g)))))), ((z - usual) / g) * 0.8];
}

/* ---------- picture ---------- */
const TALL = 2.3, AIM = 0.98, ZOOM = 6.5; // the glass, in radii; the height the eye looks at, and how near it looks
const VERTEX = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
// Each point of the picture is a ray: it bends where it enters the water, loses red and blue on its way, and comes out at
// the light behind the glass or on the shelf below it.
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size; uniform float level, time; uniform sampler2D waves; out vec4 color;
const float TALL = ${TALL.toFixed(2)}, IN = .94, N = ${N}., FOOT = .13;
const vec3 SUN = vec3(-.50, .76, .42);
// x: height, yz: slope, w: curve
vec4 wave(vec2 p) { return texture(waves, ((p / IN + 1.) * .5 * (N - 1.) + .5) / N); }
float above(vec3 p) { return p.y - level - wave(p.xz).x; }
// Ripples too fine for the grid.
vec2 fine(vec2 p) {
  float a = dot(p, vec2(8., 5.)) + time * 2.9, b = dot(p, vec2(-6., 9.)) + time * 2.3, c = dot(p, vec2(15., -8.)) + time * 4.1;
  return .045 * (vec2(.85, .53) * cos(a) + vec2(-.55, .83) * cos(b) + .6 * vec2(.88, -.47) * cos(c));
}
// The net of light that waves throw on what is below them.
float net(vec2 p) {
  p *= 3.4; float t = time * .8, v = 0.;
  for (int i = 0; i < 3; i++) { p += vec2(sin(p.y * 1.3 + t), cos(p.x * 1.2 - t * .8)) * .75; v += abs(sin(p.x + p.y * .6 + t * .5)); }
  return pow(1. - v / 3., 2.2) * 2.6;
}
void put(vec3 c, float a) { a = clamp(a, 0., 1.); color = vec4(mix(color.rgb, c, a), a + color.a * (1. - a)); }
// Where the ray meets an upright cylinder; z is how close it comes to the axis.
vec3 tube(vec3 o, vec3 d, float r) {
  float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), c = dot(o.xz, o.xz), k = b * b - a * (c - r * r), s = sqrt(max(k, 0.));
  return vec3((-b - s) / a, (-b + s) / a, sqrt(max(c - b * b / a, 0.)));
}
// What is around the glass: a bright room with a window at the left, and the shelf.
vec3 room(vec3 o, vec3 d) {
  if (d.y < -.02) {
    vec3 q = o - d * (o.y / d.y);
    if (q.z > -3.2) return mix(vec3(.94, 1., .97), vec3(.62, .78, .74), smoothstep(-.6, -3.2, q.z));
  }
  return mix(vec3(.50, .70, .68), vec3(.86, .97, .94), smoothstep(-.35, .55, d.y)) + vec3(.45) * smoothstep(.22, .06, abs(d.x + .42)) + vec3(.12) * smoothstep(.16, .04, abs(d.x - .50));
}
void main() {
  vec2 uv = (gl_FragCoord.xy * 2. - size) / size.y;
  vec3 o = vec3(0., 3.5, 10.), f = normalize(vec3(0., ${AIM.toFixed(2)}, 0.) - o), r = normalize(cross(f, vec3(0., 1., 0.))), d = normalize(uv.x * r + uv.y * cross(r, f) + ${ZOOM.toFixed(2)} * f);
  float px = 3.1 / size.y;
  color = vec4(0.);
  vec3 wall = tube(o, d, 1.), hole = tube(o, d, IN);
  float cover = smoothstep(1., 1. - px * 1.5, wall.z);
  float top = (TALL - o.y) / d.y, base = (FOOT - o.y) / d.y, ground = -o.y / d.y;
  float rimR = length((o + d * top).xz), baseR = length((o + d * base).xz);

  // On the shelf: the shadow of the glass, darkest where it stands, and in it the light that came through the water.
  vec2 g = (o + d * ground).xz, away = -SUN.xz / SUN.y;
  float along = clamp(dot(g, away) / dot(away, away), 0., 1.35), off = length(g - away * along);
  float shade = smoothstep(1.12, .72, off) * smoothstep(1.7, .1, along) * smoothstep(-1.62, -1.25, g.y);
  put(vec3(.02, .07, .12), shade * .34);
  put(vec3(.02, .07, .12), smoothstep(1.30, .98, length(g)) * .42);
  float lit = smoothstep(1., .35, off) * smoothstep(level + .15, level * .35, along * SUN.y * 1.5) * smoothstep(-1.62, -1.25, g.y) * smoothstep(.1, .5, level);
  put(vec3(.30, 1., .55), lit * (.26 + .50 * net(g)));

  // The back of the glass.
  vec3 back = o + d * wall.y;
  float inBack = smoothstep(-px, px, back.y) * smoothstep(px, -px, back.y - TALL) * cover;
  put(vec3(1.), inBack * (.035 + .16 * pow(wall.z, 12.)));

  // Its thick foot, which gathers light at the edge.
  vec3 low = o + d * wall.x;
  float inFoot = cover * smoothstep(-px, px, low.y) * max(smoothstep(FOOT + px, FOOT - px, low.y), smoothstep(IN + px, IN - px, baseR) * step(low.y, FOOT + 1.));
  put(mix(vec3(.55, .82, .74), vec3(.93, 1., .97), smoothstep(.55, .98, wall.z) * .7 + .3 * smoothstep(0., FOOT, low.y)), inFoot * (level > FOOT ? .62 : .30));

  // The water, from where the ray enters it.
  float t0 = max(hole.x, top), t1 = min(hole.y, base);
  if (hole.z < IN && t0 < t1 && level > FOOT + .01) {
    float hit = -1.; bool side = false;
    vec3 p = o + d * t0;
    float was = above(p);
    if (was < 0.) { hit = t0; side = true; }
    else {
      float dt = (t1 - t0) / 28., t = t0;
      for (int i = 0; i < 28; i++) {
        float now = above(o + d * (t + dt));
        if (now < 0.) { hit = t + dt * was / (was - now); break; }
        was = now; t += dt;
      }
    }
    if (hit >= 0.) {
      p = o + d * hit;
      vec4 w = wave(p.xz);
      vec2 slope = w.yz * 1.3 + fine(p.xz) * smoothstep(FOOT, .8, level);
      vec3 n = side ? normalize(vec3(p.x, 0., p.z)) : normalize(vec3(-slope.x, 1., -slope.y));
      vec3 in_ = refract(d, n, .75);
      vec3 out_ = tube(p + in_ * .001, in_, IN);
      float far = max(out_.y, 0.), fall = in_.y < 0. ? (FOOT - p.y) / in_.y : 99.;
      vec3 light;
      if (fall < far) { // on the bottom, under the net of light
        far = fall;
        vec3 q = p + in_ * far;
        light = vec3(.80, .95, .90) * (.72 + .55 * net(q.xz * .8 + wave(q.xz).yz * .6)) * (1. - .25 * smoothstep(.55, IN, length(q.xz)));
      } else { // through the back
        vec3 q = p + in_ * far, m = -normalize(vec3(q.x, 0., q.z)), z = refract(in_, m, 1.333);
        if (dot(z, z) < .01) z = reflect(in_, m);
        light = room(q, z);
      }
      vec3 body = light * exp(-vec3(1.45, .15, .82) * far) + vec3(.02, .46, .25) * (1. - exp(-far * .55)) * .55;
      float face = max(0., dot(n, -d)), mirror = .03 + .97 * pow(1. - face, 5.);
      vec3 m = reflect(d, n);
      if (side) {
        body += vec3(.10, .30, .18) * net(vec2(atan(p.x, p.z) * 1.2, p.y * 1.1)) * smoothstep(1.4, 0., level - p.y) * .55; // light from the surface playing on the inside
        body = mix(body, vec3(.88, 1., .94), smoothstep(.05, .012, abs(-above(p) - .03)) * .60); // where the water climbs the glass
        body *= 1. - .30 * smoothstep(.16, .07, abs(-above(p) - .13)) * .6;
      } else {
        body = mix(body, vec3(.80, .97, .92) * (.62 + .5 * smoothstep(-.2, .8, m.y - m.x * .5)), min(.85, mirror * 1.25 + .06));
        body += vec3(1.) * pow(max(0., dot(m, SUN)), 90.) * 1.3;
        body = mix(body, vec3(.90, 1., .95), smoothstep(IN - .055, IN - .005, length(p.xz)) * .45);
      }
      // A few bubbles on their way up.
      for (int i = 0; i < 7; i++) {
        float k = float(i), run = fract(time * (.10 + .03 * fract(k * .37)) + k * .618), y = FOOT + run * (level - FOOT);
        float a = k * 2.4 + sin(time * 1.3 + k) * .15, s = (.018 + .014 * fract(k * .71)) * (.6 + .4 * run);
        vec3 c = vec3(sin(a) * .62, y, cos(a) * .45 + .25), v = c - o;
        float away_ = length(v - d * dot(v, d));
        body += vec3(.75, 1., .85) * (smoothstep(s, s * .75, away_) * smoothstep(s * .25, s, away_) * .75) * step(hit, dot(v, d)) * smoothstep(0., .06, run) * smoothstep(1., .96, run);
      }
      put(body, smoothstep(IN, IN - px * 1.5, hole.z) * .97);
    }
  }

  // The front of the glass: bright at its edges, with the window mirrored in it.
  vec3 front = o + d * wall.x, n = normalize(vec3(front.x, 0., front.z));
  float inFront = smoothstep(-px, px, front.y) * smoothstep(px, -px, front.y - TALL) * cover;
  float turn = atan(n.x, n.z), fade = smoothstep(.16, .55, front.y) * smoothstep(TALL - .08, TALL - .5, front.y);
  put(vec3(1.), inFront * (.02 + .55 * smoothstep(.90, 1., wall.z) * smoothstep(1., .985, wall.z) + .16 * pow(wall.z, 10.)));
  put(vec3(1.), inFront * fade * (.46 * smoothstep(.12, .05, abs(turn + .92)) + .20 * smoothstep(.045, .01, abs(turn + .68)) + .16 * smoothstep(.07, .02, abs(turn - 1.05))));
  float soft = fwidth(rimR) * .8, rim = smoothstep(1. + soft, 1. - soft, rimR) * smoothstep(IN - soft, IN + soft, rimR);
  put(vec3(1.), rim * (.42 + .45 * smoothstep(-.2, .9, dot(normalize((o + d * top).xz), normalize(SUN.xz)))));
}`;

function painter(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(program), gl.getAttachedShaders(program).map((s) => gl.getShaderInfoLog(s)).join()); return null; }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
  const size = gl.getUniformLocation(program, 'size'), height = gl.getUniformLocation(program, 'level'), clock = gl.getUniformLocation(program, 'time'), texels = new Float32Array(N * N * 4);
  let flat = new Float32Array(N * N), next = new Float32Array(N * N);
  const edge = (n) => Math.max(0, Math.min(N - 1, n));
  return (level, { high, home }, lean, time) => {
    const calm = Math.min(1, level / 0.35), get = (x, z) => flat[edge(z) * N + edge(x)]; // shallow water has no room for waves
    for (let i = 0; i < N * N; i++) flat[i] = high[home[i]] * calm + lean.x * at(i % N) + lean.z * at(Math.floor(i / N));
    // Rounded off, or the square cells would show as steps along the glass.
    for (let round = 0; round < 3; round++) {
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) next[z * N + x] = (4 * get(x, z) + 2 * (get(x - 1, z) + get(x + 1, z) + get(x, z - 1) + get(x, z + 1)) + get(x - 1, z - 1) + get(x + 1, z - 1) + get(x - 1, z + 1) + get(x + 1, z + 1)) / 16;
      [flat, next] = [next, flat];
    }
    for (let z = 0, k = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const c = get(x, z), l = get(x - 1, z), r = get(x + 1, z), u = get(x, z - 1), d = get(x, z + 1);
      texels[k++] = c; texels[k++] = (r - l) / (2 * DX); texels[k++] = (d - u) / (2 * DX); texels[k++] = (l + r + u + d - 4 * c) / (DX * DX);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, N, N, 0, gl.RGBA, gl.FLOAT, texels);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, canvas.width, canvas.height);
    gl.uniform1f(height, level);
    gl.uniform1f(clock, time % 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/* ---------- the one glass ---------- */
// The screen is built anew after every change; the glass and its water are kept, so the level moves on from where it was.
let glass = null;
const FULL = TALL * 0.9, FLOOR = 0.13; // how high the water stands when all of the money is left, and none
const heightOf = (share) => FLOOR + (FULL - FLOOR) * Math.max(0, Math.min(1, share));

function make() {
  const canvas = h('canvas', { class: 'water', role: 'img' }), still = matchMedia('(prefers-reduced-motion: reduce)');
  const waves = makeWaves(), lean = makeLean();
  let paint = null, level = heightOf(1), falling = 0, target = level, last = 0, owed = 0, time = 0, frame = 0, seen = true, skip = false;
  const start = () => { if (!frame && canvas.isConnected && seen && !document.hidden) { last = 0; frame = requestAnimationFrame(tick); } };
  function show() {
    const box = canvas.clientWidth, dense = Math.min(3, devicePixelRatio || 1);
    if (!box) return;
    const wide = Math.round(box * dense), tall = Math.round(canvas.clientHeight * dense);
    if (canvas.width !== wide || canvas.height !== tall) { canvas.width = wide; canvas.height = tall; }
    paint ||= painter(canvas);
    paint?.(level, waves, lean, time);
  }
  function tick(now) {
    frame = 0;
    if (!canvas.isConnected || !seen || document.hidden) return;
    if (still.matches) { level = target; show(); return; }
    const busy = Math.abs(target - level) > 0.004 || Math.abs(lean.vx) + Math.abs(lean.vz) > 0.02;
    owed = Math.min(0.05, owed + (last ? (now - last) / 1000 : STEP));
    last = now;
    for (; owed >= STEP; owed -= STEP) {
      time += STEP;
      // The level is pulled to where it belongs. While it moves the water is stirred, and it is never quite still.
      falling += ((target - level) * 7 - falling * 4.6) * STEP;
      level += falling * STEP;
      const stir = Math.min(1.6, Math.abs(falling) * 2.4);
      const [ax, az] = lean.step(Math.max(0, Math.min(0.7, TALL - level - 0.05, level - FLOOR)));
      waves.step(ax * 0.35 + 0.16 * Math.sin(time * 3.6) + stir * 1.25 * Math.sin(time * 4.1), az * 0.35 + 0.12 * Math.cos(time * 2.9) + stir * 0.9 * Math.cos(time * 3.7));
      if (Math.random() < STEP * (0.35 + stir * 7)) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 0.7; waves.drop(Math.cos(a) * r, Math.sin(a) * r, 0.5 + stir * 0.9); }
    }
    skip = !skip && !busy; // 30 pictures a second are enough for calm water
    if (!skip) show();
    frame = requestAnimationFrame(tick);
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); paint = null; });
  canvas.addEventListener('webglcontextrestored', start);
  canvas.addEventListener('pointerdown', (e) => {
    const box = canvas.getBoundingClientRect();
    waves.drop(((e.clientX - box.left) / box.width - 0.5) * 1.5, 0.15, 3.2, 0.26);
    start();
  });
  // iPhone tells which way gravity pulls, other phones which way they are held up against it.
  const Motion = window.DeviceMotionEvent, sign = Motion?.requestPermission ? 1 : -1;
  const onMotion = ({ accelerationIncludingGravity: a }) => {
    if (a?.x == null) return;
    const down = { x: a.x * sign, y: a.y * sign, z: a.z * sign };
    usualZ = usualZ == null ? down.z : usualZ + (down.z - usualZ) * 0.01;
    [lean.toX, lean.toZ] = leanFor(down, usualZ);
  };
  const listen = () => { removeEventListener('devicemotion', onMotion); addEventListener('devicemotion', onMotion); };
  if (Motion && !Motion.requestPermission) listen();
  // Without a tap iPhone shows no question: it answers at once when it still remembers a yes, and refuses otherwise.
  Motion?.requestPermission?.().then((answer) => { if (answer === 'granted') listen(); }, () => {});
  // iPhone gives the sensor only to someone who taps and agrees.
  canvas.addEventListener('click', async () => {
    if (!Motion?.requestPermission) return;
    const before = canvas.dataset.tilt, answer = await Motion.requestPermission().catch(() => 'denied');
    canvas.dataset.tilt = answer;
    if (answer === 'granted') { listen(); if (!before) toast('Tilt your phone and the water moves with it'); }
    else if (!before) toast('Without motion access the water cannot follow your phone. Close the app fully and tap the glass again to allow it.');
  });
  document.addEventListener('visibilitychange', start);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; start(); }).observe(canvas);
  return {
    canvas,
    set(share) { target = heightOf(share); canvas.setAttribute('aria-label', `${Math.round(Math.max(0, share) * 100)}% of the money that came in is left`); queueMicrotask(start); },
  };
}

/** The glass, with `share` (0 to 1) of the money left in it. It starts full and drains to that, and moves on from there. */
export function water(share) {
  glass ||= make();
  glass.set(share);
  return glass.canvas;
}
