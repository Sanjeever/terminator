import { DEG } from './astro';
import type { RGB } from './palette';
import type { Atlas } from '../types';

export const VERTEX_SHADER = `#version 300 es
precision highp float;
void main() {
  vec2 pos = vec2(float((gl_VertexID & 1) << 2) - 1.0, float((gl_VertexID & 2) << 1) - 1.0);
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uDpr;
uniform float uLon0;
uniform float uLat0;
uniform vec3 uSun;
uniform float uStars;
uniform sampler2D uMap;

uniform vec3 uBg;
uniform vec3 uOceanDay;
uniform vec3 uLandDay;
uniform vec3 uOceanNight;
uniform vec3 uLandNight;
uniform vec3 uCoastDay;
uniform vec3 uCoastNight;
uniform vec3 uGridDay;
uniform vec3 uGridNight;
uniform vec3 uSpecialDay;
uniform vec3 uSpecialNight;
uniform vec3 uSpec;
uniform vec3 uDusk;
uniform vec3 uRose;
uniform vec3 uSky;

out vec4 outColor;

const float PI = 3.141592653589793;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uRadius;
  float r2 = dot(p, p);
  vec3 col;

  if (r2 <= 1.0) {
    float pz = sqrt(1.0 - r2);
    vec3 n = vec3(p, pz);

    // Undo the view tilt and spin so the sphere can be sampled in lat/lon.
    float cy = cos(uLat0);
    float sy = sin(uLat0);
    float yw = p.y * cy + pz * sy;
    float zw = p.y * sy * -1.0 + pz * cy;
    float lat = asin(clamp(yw, -1.0, 1.0));
    float lon = uLon0 + atan(p.x, zw);

    vec2 uv = vec2(lon / (2.0 * PI) + 0.5, lat / PI + 0.5);
    vec3 tex = texture(uMap, uv).rgb;
    float land = smoothstep(0.32, 0.68, tex.r);
    float coast = smoothstep(0.2, 0.62, tex.g);
    float border = smoothstep(0.18, 0.58, tex.b);
    float line = max(coast, border * 0.34);

    float ndl = dot(n, uSun);
    float day = smoothstep(-0.085, 0.12, ndl);

    vec3 dayBase = mix(uOceanDay, uLandDay, land);
    vec3 nightBase = mix(uOceanNight, uLandNight, land);
    float litFalloff = 0.87 + 0.13 * smoothstep(0.0, 0.6, ndl);
    col = mix(nightBase, dayBase * litFalloff, day);
    col = mix(col, mix(uCoastNight, uCoastDay, day), line * 0.74);

    // Graticule and the two tropics / polar circles.
    float latDeg = degrees(lat);
    float lonDeg = degrees(lon);
    float wLat = max(fwidth(latDeg), 1e-4);
    float wLon = max(fwidth(lonDeg), 1e-4);

    float dLatGrid = abs(fract(latDeg / 30.0 + 0.5) - 0.5) * 30.0;
    float gridLat = 1.0 - smoothstep(0.0, wLat * 1.15, dLatGrid);
    float dLonGrid = abs(fract(lonDeg / 30.0 + 0.5) - 0.5) * 30.0;
    float gridLon = 1.0 - smoothstep(0.0, wLon * 1.15, dLonGrid);
    gridLon *= smoothstep(0.03, 0.22, cos(lat));
    float grid = max(gridLat, gridLon);

    float eqLine = 1.0 - smoothstep(0.0, wLat * 1.5, abs(latDeg));
    float turnLine = 1.0 - smoothstep(0.0, wLat * 1.4, min(abs(abs(latDeg) - 23.436), abs(abs(latDeg) - 66.564)));
    float special = max(eqLine, turnLine);

    float gratA = grid * 0.085 + special * 0.40;
    vec3 gratCol = mix(mix(uGridNight, uGridDay, day), mix(uSpecialNight, uSpecialDay, day), special);
    col = mix(col, gratCol, clamp(gratA, 0.0, 0.8));

    // Dusk and dawn scattering along the terminator.
    float band = exp(-pow((ndl + 0.008) / 0.085, 2.0));
    vec3 duskCol = mix(uRose, uDusk, smoothstep(-0.045, 0.055, ndl));
    col += duskCol * band * 0.25 * (0.55 + 0.45 * land);
    col = mix(col, duskCol, band * 0.09);

    // Soft sun glint on water.
    vec3 hv = normalize(uSun + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(n, hv), 0.0), 46.0);
    col += uSpec * spec * (1.0 - land) * day * 0.22;

    // Atmospheric limb.
    float fres = pow(1.0 - pz, 2.8);
    float sunward = smoothstep(-0.35, 0.35, ndl);
    col += uSky * fres * (0.10 + 0.40 * sunward);
    col = mix(col, uSky, fres * 0.10 * day);
    col += uDusk * fres * exp(-pow((ndl - 0.015) / 0.13, 2.0)) * 0.36;
  } else {
    float r = sqrt(r2);
    float d = r - 1.0;
    vec2 dir = p / max(r, 1e-5);
    vec2 sdir = uSun.xy;
    float sl = length(sdir);
    float litDir = sl > 1e-4 ? smoothstep(-0.35, 0.65, dot(dir, sdir / sl)) : 0.35;
    float facing = 0.55 + 0.45 * clamp(uSun.z + 0.5, 0.0, 1.0);
    float halo = (exp(-d * 26.0) * 0.55 + exp(-d * 7.5) * 0.10) * (0.15 + 0.85 * litDir) * facing;

    col = uBg;
    col += uSky * halo * 0.55;
    col += uDusk * exp(-d * 38.0) * litDir * 0.20;

    if (uStars > 0.5) {
      float cellSize = 9.5 * uDpr;
      vec2 g = gl_FragCoord.xy / cellSize;
      vec2 cell = floor(g);
      vec2 f = fract(g) - 0.5;
      float h = hash21(cell);
      vec2 off = (vec2(hash21(cell + 7.1), hash21(cell + 13.7)) - 0.5) * 0.74;
      float size = mix(0.045, 0.085, hash21(cell + 3.3));
      float star = step(0.985, h) * (1.0 - smoothstep(0.0, size, length(f - off)));
      float mag = 0.22 + 0.78 * pow(hash21(cell + 19.7), 2.2);
      vec3 tint = mix(vec3(0.74, 0.84, 1.0), vec3(1.0, 0.92, 0.82), hash21(cell + 2.6));
      col += tint * star * mag * 0.62;
    }

    if (uStars > 0.5) {
      col *= 1.0 - 0.26 * smoothstep(0.62, 1.35, r);
    }
  }

  float grain = hash21(gl_FragCoord.xy * 0.73 + floor(fract(uLon0 * 91.7) * 97.0));
  col += (grain - 0.5) * (1.6 / 255.0);
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export function compileProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const compile = (type: number, source: string): WebGLShader => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Unable to create shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Shader compilation failed: ${info}`);
    }
    return shader;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!program) throw new Error('Unable to create program');
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`Program link failed: ${info}`);
  }
  return program;
}

const UNIFORM_NAMES = [
  'uRes', 'uCenter', 'uRadius', 'uDpr', 'uLon0', 'uLat0', 'uSun', 'uStars', 'uMap',
  'uBg', 'uOceanDay', 'uLandDay', 'uOceanNight', 'uLandNight', 'uCoastDay', 'uCoastNight',
  'uGridDay', 'uGridNight', 'uSpecialDay', 'uSpecialNight', 'uSpec', 'uDusk', 'uRose', 'uSky',
] as const;

export type UniformName = (typeof UNIFORM_NAMES)[number];
export type UniformMap = Record<UniformName, WebGLUniformLocation | null>;

export function getUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): UniformMap {
  const map = {} as UniformMap;
  for (const name of UNIFORM_NAMES) {
    map[name] = gl.getUniformLocation(program, name);
  }
  return map;
}

function buildAtlasCanvas(atlas: Atlas, TW: number, TH: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TW;
  canvas.height = TH;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('2D canvas unavailable');
  const scale = TW / 4096;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, TW, TH);

  const sx = TW / 360;
  const sy = TH / 180;
  const toX = (lon: number, dx: number): number => (lon + 180) * sx + dx;
  const toY = (lat: number): number => (90 - lat) * sy;

  const polygonPath = (polygon: number[][], dx: number): Path2D => {
    const path = new Path2D();
    for (const ring of polygon) {
      path.moveTo(toX(ring[0], dx), toY(ring[1]));
      for (let i = 2; i < ring.length; i += 2) path.lineTo(toX(ring[i], dx), toY(ring[i + 1]));
      path.closePath();
    }
    return path;
  };

  const offsetsFor = (polygon: number[][]): number[] => {
    const ring = polygon[0];
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < ring.length; i += 2) {
      if (ring[i] < minX) minX = ring[i];
      if (ring[i] > maxX) maxX = ring[i];
    }
    const offsets = [0];
    if (minX < -150) offsets.push(TW);
    if (maxX > 150) offsets.push(-TW);
    return offsets;
  };

  // Land fills the red channel.
  ctx.fillStyle = '#ff0000';
  for (const polygon of atlas.land) {
    for (const dx of offsetsFor(polygon)) ctx.fill(polygonPath(polygon, dx), 'evenodd');
  }

  // Lakes cut water back out of the land.
  ctx.fillStyle = '#000';
  for (const polygon of atlas.lakes) {
    for (const dx of offsetsFor(polygon)) ctx.fill(polygonPath(polygon, dx), 'evenodd');
  }

  // Coastlines write the green channel.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgb(255, 165, 0)';
  ctx.lineWidth = Math.max(1.2, 2.5 * scale);
  for (const polygon of atlas.land) {
    for (const dx of offsetsFor(polygon)) {
      const path = polygonPath(polygon, dx);
      ctx.stroke(path);
    }
  }

  // Country borders write the blue channel so they can stay finer than coasts.
  ctx.strokeStyle = 'rgb(255, 0, 168)';
  ctx.lineWidth = Math.max(1, 1.7 * scale);
  ctx.lineCap = 'round';
  for (const line of atlas.borders) {
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < line.length; i += 2) {
      if (line[i] < minX) minX = line[i];
      if (line[i] > maxX) maxX = line[i];
    }
    const offsets = [0];
    if (minX < -150) offsets.push(TW);
    if (maxX > 150) offsets.push(-TW);
    for (const dx of offsets) {
      const path = new Path2D();
      path.moveTo(toX(line[0], dx), toY(line[1]));
      for (let i = 2; i < line.length; i += 2) path.lineTo(toX(line[i], dx), toY(line[i + 1]));
      ctx.stroke(path);
    }
  }

  return canvas;
}

export function createAtlasTexture(gl: WebGL2RenderingContext, atlas: Atlas): WebGLTexture {
  const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  const TW = maxSize >= 4096 ? 4096 : 2048;
  const TH = TW / 2;
  const canvas = buildAtlasCanvas(atlas, TW, TH);
  const texture = gl.createTexture();
  if (!texture) throw new Error('Unable to create texture');
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  return texture;
}

export function setColor(gl: WebGL2RenderingContext, loc: WebGLUniformLocation | null, c: RGB): void {
  if (loc) gl.uniform3f(loc, c[0], c[1], c[2]);
}

export interface Projected {
  x: number;
  y: number;
  z: number;
}

/** Rotate a geographic point into camera space: x right, y up, z toward the viewer. */
export function projectPoint(latDeg: number, lonDeg: number, lon0Deg: number, lat0Deg: number): Projected {
  const lat = latDeg * DEG;
  const dlon = (lonDeg - lon0Deg) * DEG;
  const lat0 = lat0Deg * DEG;
  const cosLat = Math.cos(lat);
  const x = cosLat * Math.sin(dlon);
  const y0 = Math.sin(lat);
  const z0 = cosLat * Math.cos(dlon);
  const cl = Math.cos(lat0);
  const sl = Math.sin(lat0);
  return { x, y: y0 * cl - z0 * sl, z: y0 * sl + z0 * cl };
}

export function clampLat(lat: number): number {
  return Math.max(-78, Math.min(78, lat));
}

export function shortestLonDelta(from: number, to: number): number {
  return ((((to - from + 180) % 360) + 360) % 360) - 180;
}
