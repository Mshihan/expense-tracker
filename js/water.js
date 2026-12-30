// The glass on Home: green water, as high as the share of the month's money that is left. Drawn in 3D with WebGL.
// The body of the water flows (makeBody); on top of it run ripples that follow the wave equation (makeWaves).
import { h, toast } from './dom.js';

/* ---------- waves ---------- */
export const N = 32; // cells along each side of the square around the glass
const DX = 2 / (N - 1), STEP = 1 / 120, SPEED = 1.5; // glass radii, seconds, radii per second
const at = (i) => -1 + i * DX;

/** Ripples on round water: heights around a mean of nothing, since water is not lost in a wave. */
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
  // Its mirror image inside the glass, to carry the slope of the surface on beyond the wall.
  const back = home.map((c, i) => { const m = 2 * c - i; return wet.has(m) ? m : c; });
  const near = cells.map((i) => [i - 1, i + 1, i - N, i + N].map((j, side) => (((side < 2 && Math.floor(j / N) !== Math.floor(i / N)) || !wet.has(j)) ? i : j))); // a wall sends the wave back
  const curve = (list, k, i) => (list[near[k][0]] + list[near[k][1]] + list[near[k][2]] + list[near[k][3]] - 4 * list[i]) / (DX * DX);
  return {
    high, home, back, cells,
    /** One step of STEP seconds; the glass is pushed sideways with `ax`, `az`. */
    step(ax = 0, az = 0) {
      cells.forEach((i, k) => { push[i] = SPEED * SPEED * curve(high, k, i) + 0.012 * curve(speed, k, i) - 1.1 * speed[i] + ax * at(i % N) + az * at(Math.floor(i / N)); });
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

/* ---------- the body of water ---------- */
const TALL = 2.3, FOOT = 0.13; // the glass and the thickness of its bottom, in radii
const PULL = 30, reach = (d) => Math.tanh(1.84 * d) / 1.84; // gravity; in deep water only the upper part takes part in a wave

/** Water as columns that push each other sideways: it runs to the lower side, leaves the bottom dry, swings back, and goes over the rim.
 *  No water is made or lost but by `fill` and over the rim. */
export function makeBody(cells) {
  const deep = new Float32Array(N * N), out = new Float32Array(N * N), wet = new Set(cells), faces = [];
  for (const i of cells) for (const [j, side] of [[i + 1, 0], [i + N, 1]]) if (wet.has(j) && (side || j % N)) faces.push([i, j, side]);
  const speed = new Float32Array(faces.length), flow = new Float32Array(faces.length);
  const edge = cells.filter((i) => [i - 1, i + 1, i - N, i + N].some((j) => !wet.has(j)));
  const body = {
    deep, stirred: 0,
    mean: () => cells.reduce((t, i) => t + deep[i], 0) / cells.length,
    /** Brings the mean depth to `want`. */
    fill(want) {
      const have = body.mean();
      if (want < have) for (const i of cells) deep[i] *= Math.max(0, want) / have; else for (const i of cells) deep[i] += want - have;
    },
    /** One step; `gx`, `gz` pull to the side and `gy` down, as shares of gravity. Returns what went over the rim: how much (mean depth), and towards where. */
    step(gx, gz, gy, open = true) {
      out.fill(0);
      let moving = 0;
      faces.forEach(([i, j, side], k) => {
        const v = Math.max(-3.4, Math.min(3.4, speed[k] + STEP * (PULL * (gy * (deep[i] - deep[j]) / DX + (side ? gz : gx)) - 0.9 * speed[k])));
        const from = v > 0 ? i : j;
        speed[k] = deep[from] > 0.002 ? v : 0;
        flow[k] = speed[k] * reach(deep[from]) * STEP / DX;
        out[from] += Math.abs(flow[k]);
        moving += Math.abs(flow[k]);
      });
      faces.forEach(([i, j], k) => { // no column gives more than it has
        const from = flow[k] > 0 ? i : j, q = flow[k] * (out[from] > deep[from] ? deep[from] / out[from] : 1);
        out[from] > deep[from] && (flow[k] = q);
      });
      faces.forEach(([i, j], k) => { deep[i] -= flow[k]; deep[j] += flow[k]; });
      body.stirred += (moving / faces.length * 60 - body.stirred) * 0.03;
      const gone = { much: 0, x: 0, z: 0 };
      if (open) for (const i of edge) {
        const q = Math.max(0, FOOT + deep[i] - TALL) * 0.05;
        deep[i] -= q; gone.much += q / cells.length; gone.x += q * at(i % N); gone.z += q * at(Math.floor(i / N));
      }
      return gone;
    },
  };
  return body;
}
/** The pull to the side and towards the reader, from the phone's own axes: x to its right, z out of its screen. A shove counts too. */
export const pullOf = ({ x, z }, usualZ = z) => [Math.max(-1.6, Math.min(1.6, x / 9.8)), Math.max(-0.6, Math.min(0.6, (z - usualZ) / 9.8 * 0.8))];
/** What is left of the downward pull when the glass is held at an angle. Never quite nothing, or the water would float. */
export const downOf = (gx) => Math.max(0.16, Math.sqrt(Math.max(0, 1 - gx * gx)));

/* ---------- picture ---------- */
const AIM = 0.98, ZOOM = 6.5; // the height the eye looks at, and how near it looks
const VERTEX = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
// Each point of the picture is a ray: it bends where it enters the water, loses red and blue on its way, and comes out at
// the light behind the glass or on the shelf below it.
const MOST = 40; // drops in the air at once
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size; uniform float level, time, stirred; uniform vec4 drops[${MOST}]; uniform float fat[${MOST}]; uniform int falling; uniform vec3 pools[2]; uniform sampler2D waves; out vec4 color;
const float TALL = ${TALL.toFixed(2)}, IN = .94, N = ${N}., FOOT = ${FOOT.toFixed(2)};
const vec3 SUN = vec3(-.50, .76, .42);
// x: height, yz: slope, w: curve
vec4 wave(vec2 p) { return texture(waves, ((p / IN + 1.) * .5 * (N - 1.) + .5) / N); }
// Softer between the cells, for the slope: the eye sees every kink in a mirror.
vec4 smoothly(vec2 p) { float e = IN / (N - 1.) * 1.1; return .25 * (wave(p + vec2(e, e)) + wave(p + vec2(-e, e)) + wave(p + vec2(e, -e)) + wave(p + vec2(-e, -e))); }
// What the water mirrors: a dim room with a tall window at the left and a lamp at the right. Waves break these into streaks.
vec3 mirrored(vec3 m) {
  float a = atan(m.x, -m.z), up = m.y;
  vec3 c = mix(vec3(.02, .26, .20), vec3(.10, .46, .36), smoothstep(.1, .9, up));
  c += vec3(.95, 1., .97) * smoothstep(-.62, -.50, a) * smoothstep(-.12, -.22, a) * smoothstep(.12, .20, up) * smoothstep(.95, .70, up) * (1. - .75 * smoothstep(.05, .02, abs(a + .36)));
  return c + vec3(.75, 1., .88) * smoothstep(.16, .06, length(vec2(a - .42, (up - .40) * .8)));
}
float above(vec3 p) { return p.y - level - wave(p.xz).x; }
// Ripples too fine for the grid.
vec2 fine(vec2 p) {
  float a = dot(p, vec2(8., 5.)) + time * 2.9, b = dot(p, vec2(-6., 9.)) + time * 2.3, c = dot(p, vec2(15., -8.)) + time * 4.1;
  return .045 * (.40 + .60 * stirred) * (vec2(.85, .53) * cos(a) + vec2(-.55, .83) * cos(b) + .6 * vec2(.88, -.47) * cos(c));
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
  float down = max(-d.y, .001), z = o.z + d.z * o.y / down; // where it meets the shelf
  vec3 shelf = mix(vec3(.90, .98, .94), vec3(.58, .76, .70), smoothstep(-.8, -3.2, z));
  vec3 wall = mix(vec3(.44, .66, .62), vec3(.80, .94, .90), smoothstep(-.35, .55, d.y)) + vec3(.40) * smoothstep(.26, .02, abs(d.x + .42)) + vec3(.12) * smoothstep(.20, .02, abs(d.x - .50));
  return mix(wall, shelf, smoothstep(-3.6, -2.2, z) * smoothstep(.0, .05, -d.y));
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

  // What was spilled lies on the shelf.
  for (int i = 0; i < 2; i++) if (pools[i].z > .02) {
    vec2 q = g - pools[i].xy; float a = atan(q.y, q.x), k = float(i) * 2.;
    float far = length(q * vec2(1., 1.1)) / (pools[i].z * (1. + .13 * sin(a * 3. + 1. + k) + .07 * sin(a * 5. + k)));
    put(vec3(.02, .10, .10), smoothstep(1.12, .95, far) * .22);
    put(mix(vec3(.10, .70, .40), vec3(.62, 1., .80), smoothstep(.70, .97, far) * .8), smoothstep(1., .94, far) * .72);
    put(vec3(1.), smoothstep(.16, .05, length(q / pools[i].z * vec2(.7, 1.6) + vec2(.25, .40))) * .75);
  }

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
  if (hole.z < IN && t0 < t1 && level > FOOT + .004) {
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
      vec4 w = side ? wave(p.xz) : smoothly(p.xz);
      vec2 slope = w.yz + fine(p.xz) * smoothstep(FOOT, .8, level);
      vec3 n = side ? normalize(vec3(p.x, 0., p.z)) : normalize(vec3(-slope.x, 1., -slope.y));
      vec3 in_ = refract(d, n, .75);
      vec3 out_ = tube(p + in_ * .001, in_, IN);
      float far = max(out_.y, 0.), fall = in_.y < 0. ? (FOOT - p.y) / in_.y : 99.;
      vec3 light;
      if (fall < far) { // on the bottom, under the net of light
        far = fall;
        vec3 q = p + in_ * far;
        light = vec3(.80, .95, .90) * (.86 + (.16 + .34 * stirred) * net(q.xz * .8 + wave(q.xz).yz * .6)) * (1. - .25 * smoothstep(.55, IN, length(q.xz)));
      } else { // through the back
        vec3 q = p + in_ * far, m = -normalize(vec3(q.x, 0., q.z)), z = refract(in_, m, 1.333);
        if (dot(z, z) < .01) z = reflect(in_, m);
        light = room(q, z);
      }
      float under = 0.; // only the part of the way that is under water colours the light
      for (int i = 0; i < 7; i++) under += step(above(p + in_ * far * (float(i) + .5) / 7.), 0.) / 7.;
      far *= max(under, .06);
      vec3 body = light * exp(-vec3(1.35, .24, .80) * far) + vec3(.02, .42, .24) * (1. - exp(-far * .55)) * .38;
      float face = max(0., dot(n, -d)), mirror = .02 + .98 * pow(1. - face, 5.);
      vec3 m = reflect(d, n);
      if (side) {
        body += vec3(.10, .30, .18) * net(vec2(atan(p.x, p.z) * 1.2, p.y * 1.1)) * smoothstep(1.4, 0., level - p.y) * .55; // light from the surface playing on the inside
        body = mix(body, vec3(.88, 1., .94), smoothstep(.022, .004, abs(-above(p) - .012)) * .50); // where the water climbs the glass
      } else {
        body = mix(body, mirrored(m), clamp(mirror * 1.15, 0., .9));
        body += vec3(.9, 1., .95) * pow(max(0., dot(m, SUN)), 160.) * 1.6;
        body += vec3(.05, .30, .16) * clamp(-w.w * .10, 0., .8); // light gathers in the crests
        body = mix(body, vec3(.85, 1., .93), smoothstep(IN - .022, IN - .004, length(p.xz)) * .30);
      }
      // A few bubbles on their way up.
      for (int i = 0; i < 7; i++) {
        float k = float(i), run = fract(time * (.10 + .03 * fract(k * .37)) + k * .618), y = FOOT + run * (level - FOOT);
        float a = k * 2.4 + sin(time * 1.3 + k) * .15, s = (.018 + .014 * fract(k * .71)) * (.6 + .4 * run);
        vec3 c = vec3(sin(a) * .62, y, cos(a) * .45 + .25), v = c - o;
        float away_ = length(v - d * dot(v, d));
        body += vec3(.75, 1., .85) * (smoothstep(s, s * .75, away_) * smoothstep(s * .25, s, away_) * .75) * step(hit, dot(v, d)) * smoothstep(0., .06, run) * smoothstep(1., .96, run) * smoothstep(.15, .6, stirred) * step(above(c), -.03);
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

  // Water in the air, its drops flowing into one another.
  float s = 9.;
  for (int i = 0; i < falling; i++) {
    vec2 a = uv - drops[i].xy, b = drops[i].zw; float t = clamp(dot(a, b) / max(dot(b, b), 1e-5), 0., 1.);
    float q = length(a - b * t) - fat[i] * (1. - .30 * t), k = clamp(.5 + .5 * (s - q) / .05, 0., 1.);
    s = mix(s, q, k) - .05 * k * (1. - k);
  }
  vec2 slant = vec2(dFdx(s), dFdy(s)) * size.y * .5;
  float thick = clamp(-s / .05, 0., 1.);
  vec3 m = normalize(vec3(slant * (1. - thick), .35 + thick));
  put(mix(vec3(.55, 1., .74), vec3(.06, .78, .38), thick) + vec3(1.) * pow(max(0., dot(m, normalize(vec3(-.5, .6, .62)))), 24.), smoothstep(2. / size.y, -2. / size.y, s) * .88);
}`;

/** Where a point of the scene is in the picture: the same eye as in the shader. */
const EYE = [3.5, 10], away = Math.hypot(EYE[0] - AIM, EYE[1]), aimY = (AIM - EYE[0]) / away, aimZ = -EYE[1] / away;
function onScreen(x, y, z) {
  const dy = y - EYE[0], dz = z - EYE[1], near = ZOOM / (dy * aimY + dz * aimZ);
  return { x: x * near, y: (dz * aimY - dy * aimZ) * near, near };
}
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
  const size = gl.getUniformLocation(program, 'size'), height = gl.getUniformLocation(program, 'level'), clock = gl.getUniformLocation(program, 'time'), [wild, dropsAt, fatAt, count, poolsAt] = ['stirred', 'drops', 'fat', 'falling', 'pools'].map((n) => gl.getUniformLocation(program, n)), texels = new Float32Array(N * N * 4);
  let flat = new Float32Array(N * N), next = new Float32Array(N * N);
  const edge = (n) => Math.max(0, Math.min(N - 1, n));
  return (level, { high, home, back }, body, spill, time) => {
    const get = (x, z) => flat[edge(z) * N + edge(x)];
    // Shallow water has no room for ripples, and a dry spot lies just under the bottom of the glass, out of sight.
    const top = (i) => { const d = body.deep[i]; return FOOT + d + high[i] * Math.min(1, d / 0.35) - 0.04 * Math.max(0, 1 - d / 0.03) - level; };
    for (let i = 0; i < N * N; i++) flat[i] = home[i] === i ? top(i) : 2 * top(home[i]) - top(back[i]); // beyond the glass the slope goes on
    // Rounded off, or the square cells would show as steps along the glass.
    for (let round = 0; round < 2; round++) {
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
    gl.uniform1f(wild, Math.min(1, body.stirred * 1.6));
    const seen = spill.drops.map((d) => ({ ...onScreen(d.x, d.y, d.z), tail: onScreen(d.x - d.vx * 0.06, d.y - d.vy * 0.06, d.z), r: d.r }));
    gl.uniform1i(count, seen.length);
    if (seen.length) { gl.uniform4fv(dropsAt, seen.flatMap((d) => [d.x, d.y, d.tail.x - d.x, d.tail.y - d.y])); gl.uniform1fv(fatAt, seen.map((d) => d.r * d.near)); }
    gl.uniform3fv(poolsAt, spill.pools.flatMap((q) => [q.x, q.z, q.size]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/* ---------- what goes over the rim ---------- */
/** Drops in the air and the two puddles they make, left and right of the glass. */
export function makeSpill() {
  let owed = 0;
  const spill = {
    drops: [], pools: [{ x: -1.4, z: 0.2, size: 0, dry: 0 }, { x: 1.4, z: 0.2, size: 0, dry: 0 }],
    /** `gone` as makeBody's step gives it. */
    step(gone, gx, gy) {
      owed = Math.min(0.05, owed + gone.much);
      while (owed > 0.0022 && spill.drops.length < MOST) {
        owed -= 0.0022;
        const a = Math.atan2(gone.z, gone.x) + (Math.random() - 0.5) * 0.35, v = 0.25 + Math.random() * 0.35;
        spill.drops.push({ x: Math.cos(a), y: TALL - Math.random() * 0.06, z: Math.sin(a), vx: Math.cos(a) * v, vy: 0, vz: Math.sin(a) * v, r: 0.05 + Math.random() * 0.035 });
      }
      for (const d of spill.drops) {
        d.vx += gx * 0.8 * STEP; d.vy -= Math.max(0.45, gy) * 15 * STEP;
        d.x += d.vx * STEP; d.y += d.vy * STEP; d.z += d.vz * STEP;
        if (d.y > d.r * 0.5) continue;
        const pool = spill.pools[d.x > 0 ? 1 : 0];
        d.gone = true;
        if (Math.abs(d.x) > 1.9) continue; // beyond the shelf
        pool.size = Math.min(0.42, Math.hypot(pool.size, d.r * 1.1));
        pool.x += (Math.sign(d.x) * Math.max(1.25, Math.min(1.42, Math.abs(d.x))) - pool.x) * 0.1; pool.z += (Math.min(0.6, d.z) - pool.z) * 0.1; pool.dry = 2.5;
        if (d.r > 0.04 && Math.random() < 0.5) spill.drops.push({ x: d.x, y: 0.06, z: d.z, vx: (Math.random() - 0.5) * 2, vy: 1.4 + Math.random() * 1.4, vz: 0, r: d.r * 0.4 });
      }
      spill.drops = spill.drops.filter((d) => !d.gone).slice(0, MOST);
      for (const q of spill.pools) { q.dry -= STEP; if (q.dry < 0) q.size = Math.max(0, q.size - 0.09 * STEP); }
    },
  };
  return spill;
}

/* ---------- the one glass ---------- */
// The screen is built anew after every change; the glass and its water are kept, so the level moves on from where it was.
let glass = null;
const FULL = TALL * 0.9, FLOOR = FOOT, SPARE = 0.3; // how high the water stands when all of the money is left, and none
const heightOf = (share) => FLOOR + (FULL - FLOOR) * Math.max(0, Math.min(1, share));

let usualZ = null; // how far the phone is usually held back
function make() {
  const canvas = h('canvas', { class: 'water', role: 'img' }), still = matchMedia('(prefers-reduced-motion: reduce)');
  const waves = makeWaves(), body = makeBody(waves.cells), spill = makeSpill(), pull = { x: 0, z: 0, toX: 0, toZ: 0, tilt: 0 };
  body.fill(heightOf(1) - FOOT);
  let paint = null, level = heightOf(1), falling = 0, target = level, last = 0, owed = 0, time = 0, spare = SPARE, frame = 0, seen = true, skip = false;
  const start = () => { if (!frame && canvas.isConnected && seen && !document.hidden) { last = 0; frame = requestAnimationFrame(tick); } };
  function show() {
    const box = canvas.clientWidth, dense = Math.min(3, devicePixelRatio || 1);
    if (!box) return;
    const wide = Math.round(box * dense), tall = Math.round(canvas.clientHeight * dense);
    if (canvas.width !== wide || canvas.height !== tall) { canvas.width = wide; canvas.height = tall; }
    paint ||= painter(canvas);
    paint?.(FOOT + body.mean(), waves, body, spill, time);
  }
  function tick(now) {
    frame = 0;
    if (!canvas.isConnected || !seen || document.hidden) return;
    if (still.matches) { level = target; show(); return; }
    const busy = Math.abs(target - level) > 0.004 || body.stirred > 0.05 || spill.drops.length > 0;
    owed = Math.min(0.05, owed + (last ? (now - last) / 1000 : STEP));
    last = now;
    for (; owed >= STEP; owed -= STEP) {
      time += STEP;
      // The level is pulled to where it belongs. While it moves the water is stirred, and it is never quite still.
      falling += ((target - level) * 7 - falling * 4.6) * STEP;
      level += falling * STEP;
      const stir = Math.min(1.6, Math.abs(falling) * 2.4);
      pull.x += (pull.toX - pull.x) * 0.25; pull.z += (pull.toZ - pull.z) * 0.25; pull.tilt += (pull.toX - pull.tilt) * 0.06;
      const down = downOf(pull.tilt);
      // Some of it runs over, not all: each time the glass is held straight there is water to spill again. Not while it drains at the start.
      const gone = body.step(pull.x + 0.008 * Math.sin(time * 2.1) + stir * 0.10 * Math.sin(time * 5.2), pull.z + 0.006 * Math.cos(time * 1.7) + stir * 0.07 * Math.cos(time * 4.6), down, time > 2.5 && spare > 0);
      spill.step(gone, pull.x, down);
      spare = gone.much > 1e-6 ? spare - gone.much : Math.abs(pull.tilt) < 0.3 ? Math.min(SPARE, spare + 0.4 * STEP) : spare;
      // The money is still there, so the level stays: what is spilled is only for the eye.
      body.fill(level - FOOT);
      waves.step();
      if (Math.random() < STEP * (0.3 + Math.min(12, stir * 5 + body.stirred * 8))) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 0.8; waves.drop(Math.cos(a) * r, Math.sin(a) * r, 0.2 + Math.min(0.9, stir * 0.6 + body.stirred), 0.16); }
    }
    skip = !skip && !busy; // 30 pictures a second are enough for calm water
    if (!skip) show();
    frame = requestAnimationFrame(tick);
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); paint = null; });
  canvas.addEventListener('webglcontextrestored', start);
  canvas.addEventListener('pointerdown', (e) => {
    const box = canvas.getBoundingClientRect();
    waves.drop(((e.clientX - box.left) / box.width - 0.5) * 1.5, 0.15, 2.6, 0.22);
    start();
  });
  // iPhone tells which way gravity pulls, other phones which way they are held up against it.
  const Motion = window.DeviceMotionEvent, sign = CSS.supports('-webkit-touch-callout', 'none') ? 1 : -1; // only iPhone and iPad know that rule
  const onMotion = ({ accelerationIncludingGravity: a }) => {
    if (a?.x == null) return;
    const down = { x: a.x * sign, z: a.z * sign };
    usualZ = usualZ == null ? down.z : usualZ + (down.z - usualZ) * 0.01;
    [pull.toX, pull.toZ] = pullOf(down, usualZ);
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
