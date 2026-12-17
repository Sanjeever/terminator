import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEG,
  RAD,
  solarAltitude,
  type MoonPosition,
  type SunPosition,
} from '../lib/astro';
import {
  clampLat,
  compileProgram,
  createAtlasTexture,
  getUniforms,
  projectPoint,
  setColor,
  shortestLonDelta,
  type UniformMap,
} from '../lib/globeRenderer';
import { formatClock, coordString } from '../lib/format';
import { rgbCss, type Palette } from '../lib/palette';
import { cityDisplayName } from '../data/cityNames';
import type { Dictionary } from '../i18n';
import type { Atlas, City, Locale, ResolvedTheme } from '../types';

interface GlobeProps {
  atlas: Atlas;
  cities: City[];
  city: City;
  focusNonce: number;
  viewTime: Date;
  sun: SunPosition;
  moon: MoonPosition;
  locale: Locale;
  theme: ResolvedTheme;
  palette: Palette;
  reducedMotion: boolean;
  t: Dictionary;
  ariaLabel: string;
  onSelectCity: (id: string) => void;
}

interface Dims {
  w: number;
  h: number;
  dpr: number;
  dprOv: number;
  R: number;
  cx: number;
  cy: number;
}

interface ViewState {
  lon: number;
  lat: number;
  targetLon: number;
  targetLat: number;
  anim: null | { start: number; dur: number; fromLon: number; fromLat: number; toLon: number; toLat: number };
  inertia: null | { vLon: number; vLat: number; last: number };
}

interface DragState {
  pointerId: number;
  lastX: number;
  lastY: number;
  lastT: number;
  moved: number;
  vLon: number;
  vLat: number;
}

interface GlState {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  uniforms: UniformMap;
  texture: WebGLTexture;
  vao: WebGLVertexArrayObject;
}

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const normLon = (lon: number): number => ((((lon + 180) % 360) + 360) % 360) - 180;
const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function Globe(props: GlobeProps) {
  const { atlas, city, t, ariaLabel, reducedMotion, onSelectCity } = props;

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ovCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRef = useRef<GlState | null>(null);
  const dimsRef = useRef<Dims>({ w: 0, h: 0, dpr: 1, dprOv: 1, R: 100, cx: 0, cy: 0 });
  const viewRef = useRef<ViewState>({
    lon: city.lon,
    lat: clampLat(city.lat),
    targetLon: city.lon,
    targetLat: clampLat(city.lat),
    anim: null,
    inertia: null,
  });
  const propsRef = useRef(props);
  propsRef.current = props;
  const hoverRef = useRef<City | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const rafRef = useRef<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hinted, setHinted] = useState(false);

  const drawOverlay = useCallback((): void => {
    const canvas = ovCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w, h, dprOv, R, cx, cy } = dimsRef.current;
    if (w <= 0 || h <= 0) return;
    const p = propsRef.current;
    const { palette, locale, sun, moon, viewTime, city: selected, cities, t: tt } = p;
    const view = viewRef.current;
    const hovered = hoverRef.current;

    ctx.setTransform(dprOv, 0, 0, dprOv, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = 'round';

    const project = (lat: number, lon: number) => {
      const q = projectPoint(lat, lon, view.lon, view.lat);
      return { x: cx + q.x * R, y: cy - q.y * R, z: q.z };
    };

    const drawCityLabel = (c: City, sx: number, sy: number, strong: boolean): void => {
      const name = cityDisplayName(c.name, locale);
      const time = formatClock(viewTime, c.tz);
      ctx.font = `600 13px "Geist Variable", "PingFang SC", "Microsoft YaHei", sans-serif`;
      const nameW = ctx.measureText(name).width;
      ctx.font = `500 11px "Geist Mono Variable", ui-monospace, monospace`;
      const timeW = ctx.measureText(time).width;
      const boxW = Math.ceil(Math.max(nameW, timeW) + 22);
      const boxH = 44;
      let bx = sx + 15;
      if (bx + boxW > w - 8) bx = sx - 15 - boxW;
      bx = clamp(bx, 8, Math.max(8, w - boxW - 8));
      const by = clamp(sy - boxH / 2, 8, Math.max(8, h - boxH - 8));

      ctx.save();
      ctx.shadowColor = palette.isDark ? 'rgba(0,0,0,0.45)' : 'rgba(40,30,15,0.18)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 4;
      roundRect(ctx, bx, by, boxW, boxH, 5);
      ctx.fillStyle = rgbCss(palette.bg, 0.9);
      ctx.fill();
      ctx.restore();

      roundRect(ctx, bx + 0.5, by + 0.5, boxW - 1, boxH - 1, 4.5);
      ctx.strokeStyle = strong ? rgbCss(palette.accent, 0.55) : palette.line;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.font = `600 13px "Geist Variable", "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillStyle = palette.inkCss;
      ctx.fillText(name, bx + 11, by + 19);
      ctx.font = `500 11px "Geist Mono Variable", ui-monospace, monospace`;
      ctx.fillStyle = rgbCss(palette.ink, 0.68);
      ctx.fillText(time, bx + 11, by + 34);
    };

    // Cities appear as lights only on the night side, as seen from orbit.
    for (const c of cities) {
      if (c.id === selected.id || c.id === hovered?.id) continue;
      const q = project(c.lat, c.lon);
      if (q.z <= 0.002) continue;
      const edge = smoothstep(0, 0.09, q.z);
      const alt = solarAltitude(c.lat, c.lon, sun);
      const night = smoothstep(0.6, -6, alt);
      const x = q.x;
      const y = q.y;
      if (night > 0.03) {
        ctx.fillStyle = rgbCss(palette.dotNight, 0.12 * night * edge);
        ctx.beginPath();
        ctx.arc(x, y, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgbCss(palette.dotNight, (0.45 + 0.4 * night) * edge);
        ctx.beginPath();
        ctx.arc(x, y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const haloLabel = (text: string, x: number, y: number, onNight: boolean): void => {
      const ink = !onNight && !palette.isDark ? rgbCss(palette.ink, 0.95) : 'rgba(244,240,232,0.95)';
      const halo = !onNight && !palette.isDark ? rgbCss(palette.bg, 0.92) : 'rgba(4,8,12,0.86)';
      ctx.font = `600 11px "Geist Variable", "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = halo;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = ink;
      ctx.fillText(text, x, y);
    };

    // Sun overhead marker.
    const sunQ = project(sun.subsolarLat, sun.subsolarLon);
    if (sunQ.z > 0.06) {
      const a = smoothstep(0.06, 0.2, sunQ.z);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = palette.accentCss;
      ctx.fillStyle = palette.accentCss;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(sunQ.x, sunQ.y, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(sunQ.x + Math.cos(ang) * 8.2, sunQ.y + Math.sin(ang) * 8.2);
        ctx.lineTo(sunQ.x + Math.cos(ang) * 10.8, sunQ.y + Math.sin(ang) * 10.8);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(sunQ.x, sunQ.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      haloLabel(tt.sunLabel, sunQ.x + 14, sunQ.y + 1, false);
    }

    // Moon overhead marker.
    const moonQ = project(moon.sublunarLat, moon.sublunarLon);
    if (moonQ.z > 0.06) {
      const a = smoothstep(0.06, 0.2, moonQ.z);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = palette.coolCss;
      ctx.fillStyle = palette.coolCss;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([2.5, 3]);
      ctx.beginPath();
      ctx.arc(moonQ.x, moonQ.y, 6.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(moonQ.x, moonQ.y, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const moonOnNight = solarAltitude(moon.sublunarLat, moon.sublunarLon, sun) < -0.8;
      haloLabel(tt.moonLabel, moonQ.x + 11, moonQ.y - 10, moonOnNight);
    }

    // Hovered place (if any) under the selected one.
    if (hovered && hovered.id !== selected.id) {
      const q = project(hovered.lat, hovered.lon);
      if (q.z > 0.02) {
        ctx.strokeStyle = palette.coolCss;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 6.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = palette.inkCss;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
        drawCityLabel(hovered, q.x, q.y, false);
      }
    }

    // Selected place.
    const selQ = project(selected.lat, selected.lon);
    if (selQ.z > 0.02) {
      const a = smoothstep(0.02, 0.1, selQ.z);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = rgbCss(palette.accent, 0.16);
      ctx.beginPath();
      ctx.arc(selQ.x, selQ.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.accentCss;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(selQ.x, selQ.y, 7.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = palette.accentCss;
      ctx.beginPath();
      ctx.arc(selQ.x, selQ.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawCityLabel(selected, selQ.x, selQ.y, true);
    }
  }, []);

  const renderScene = useCallback((): void => {
    const state = glRef.current;
    const canvas = glCanvasRef.current;
    const { w, h, dpr, R, cx, cy } = dimsRef.current;
    if (!state || !canvas || w <= 0 || h <= 0) return;
    const p = propsRef.current;
    const view = viewRef.current;
    const { gl, program, uniforms } = state;
    const wrap = wrapRef.current;
    if (wrap) {
      wrap.dataset.lon = view.lon.toFixed(2);
      wrap.dataset.lat = view.lat.toFixed(2);
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.bindVertexArray(state.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, state.texture);
    if (uniforms.uMap) gl.uniform1i(uniforms.uMap, 0);

    if (uniforms.uRes) gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
    if (uniforms.uCenter) gl.uniform2f(uniforms.uCenter, cx * dpr, (h - cy) * dpr);
    if (uniforms.uRadius) gl.uniform1f(uniforms.uRadius, R * dpr);
    if (uniforms.uDpr) gl.uniform1f(uniforms.uDpr, dpr);
    if (uniforms.uLon0) gl.uniform1f(uniforms.uLon0, view.lon * DEG);
    if (uniforms.uLat0) gl.uniform1f(uniforms.uLat0, view.lat * DEG);
    const sunV = projectPoint(p.sun.subsolarLat, p.sun.subsolarLon, view.lon, view.lat);
    if (uniforms.uSun) gl.uniform3f(uniforms.uSun, sunV.x, sunV.y, sunV.z);
    if (uniforms.uStars) gl.uniform1f(uniforms.uStars, p.palette.isDark ? 1 : 0);

    const pal = p.palette;
    setColor(gl, uniforms.uBg, pal.bg);
    setColor(gl, uniforms.uOceanDay, pal.oceanDay);
    setColor(gl, uniforms.uLandDay, pal.landDay);
    setColor(gl, uniforms.uOceanNight, pal.oceanNight);
    setColor(gl, uniforms.uLandNight, pal.landNight);
    setColor(gl, uniforms.uCoastDay, pal.coastDay);
    setColor(gl, uniforms.uCoastNight, pal.coastNight);
    setColor(gl, uniforms.uGridDay, pal.gridDay);
    setColor(gl, uniforms.uGridNight, pal.gridNight);
    setColor(gl, uniforms.uSpecialDay, pal.specialDay);
    setColor(gl, uniforms.uSpecialNight, pal.specialNight);
    setColor(gl, uniforms.uSpec, pal.spec);
    setColor(gl, uniforms.uDusk, pal.dusk);
    setColor(gl, uniforms.uRose, pal.rose);
    setColor(gl, uniforms.uSky, pal.sky);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawOverlay();
  }, [drawOverlay]);

  const ensureLoop = useCallback((): void => {
    if (rafRef.current !== null) return;
    const tick = (now: number): void => {
      rafRef.current = null;
      const v = viewRef.current;
      let active = false;
      if (v.anim) {
        const tNorm = clamp((now - v.anim.start) / v.anim.dur, 0, 1);
        const e = easeInOutCubic(tNorm);
        v.lon = normLon(v.anim.fromLon + (v.anim.toLon - v.anim.fromLon) * e);
        v.lat = v.anim.fromLat + (v.anim.toLat - v.anim.fromLat) * e;
        v.targetLon = v.lon;
        v.targetLat = v.lat;
        if (tNorm >= 1) {
          v.lon = normLon(v.anim.toLon);
          v.lat = v.anim.toLat;
          v.anim = null;
        } else {
          active = true;
        }
      } else if (v.inertia) {
        const dt = clamp(now - v.inertia.last, 0, 40);
        v.inertia.last = now;
        v.lon = normLon(v.lon + v.inertia.vLon * dt);
        const nextLat = clampLat(v.lat + v.inertia.vLat * dt);
        if (nextLat === 78 || nextLat === -78) v.inertia.vLat = 0;
        v.lat = nextLat;
        v.targetLon = v.lon;
        v.targetLat = v.lat;
        const decay = Math.exp(-dt / 240);
        v.inertia.vLon *= decay;
        v.inertia.vLat *= decay;
        if (Math.hypot(v.inertia.vLon, v.inertia.vLat) < 0.00006) v.inertia = null;
        else active = true;
      }
      renderScene();
      if (active) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [renderScene]);

  const resize = useCallback((): void => {
    const wrap = wrapRef.current;
    const glCanvas = glCanvasRef.current;
    const ovCanvas = ovCanvasRef.current;
    if (!wrap || !glCanvas || !ovCanvas) return;
    const rect = wrap.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const device = window.devicePixelRatio || 1;
    const dpr = Math.min(clamp(1500 / Math.max(w, h), 1, 2.5), device, 2);
    const dprOv = Math.min(device, 2.5);
    const gw = Math.max(1, Math.round(w * dpr));
    const gh = Math.max(1, Math.round(h * dpr));
    if (glCanvas.width !== gw || glCanvas.height !== gh) {
      glCanvas.width = gw;
      glCanvas.height = gh;
    }
    const ow = Math.max(1, Math.round(w * dprOv));
    const oh = Math.max(1, Math.round(h * dprOv));
    if (ovCanvas.width !== ow || ovCanvas.height !== oh) {
      ovCanvas.width = ow;
      ovCanvas.height = oh;
    }
    const R = Math.max(56, Math.min(w, h) / 2 - clamp(Math.min(w, h) * 0.045, 16, 30));
    dimsRef.current = { w, h, dpr, dprOv, R, cx: w / 2, cy: h / 2 };
    renderScene();
  }, [renderScene]);

  // Initialise WebGL once.
  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      setFailed(true);
      return;
    }
    try {
      const program = compileProgram(gl);
      const uniforms = getUniforms(gl, program);
      const vao = gl.createVertexArray();
      if (!vao) throw new Error('Unable to create vertex array');
      gl.bindVertexArray(vao);
      const texture = createAtlasTexture(gl, atlas);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 1);
      glRef.current = { gl, program, uniforms, texture, vao };
      resize();
    } catch (err) {
      console.error(err);
      setFailed(true);
    }
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      const state = glRef.current;
      glRef.current = null;
      if (state) {
        const { gl: g } = state;
        g.deleteTexture(state.texture);
        g.deleteVertexArray(state.vao);
        g.deleteProgram(state.program);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resize observing.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(() => resize());
    observer.observe(wrap);
    const onResize = (): void => resize();
    window.addEventListener('resize', onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [resize]);

  const flyTo = useCallback(
    (lon: number, lat: number, instant: boolean): void => {
      const v = viewRef.current;
      v.inertia = null;
      const toLon = normLon(lon);
      const toLat = clampLat(lat);
      if (instant || !glRef.current) {
        v.lon = toLon;
        v.lat = toLat;
        v.targetLon = toLon;
        v.targetLat = toLat;
        v.anim = null;
        renderScene();
        return;
      }
      const delta = shortestLonDelta(v.lon, toLon);
      v.anim = { start: performance.now(), dur: 950, fromLon: v.lon, fromLat: v.lat, toLon: v.lon + delta, toLat };
      ensureLoop();
    },
    [ensureLoop, renderScene],
  );

  // Re-centre when the chosen place or focus request changes.
  useEffect(() => {
    flyTo(city.lon, city.lat, reducedMotion);
  }, [city.id, city.lon, city.lat, props.focusNonce, reducedMotion, flyTo]);

  // Redraw whenever live data, palette or language changes.
  useEffect(() => {
    renderScene();
  }, [props.viewTime, props.sun, props.moon, props.palette, props.locale, props.theme, renderScene]);

  const findCityNear = (clientX: number, clientY: number): City | null => {
    const canvas = ovCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const { R, cx, cy } = dimsRef.current;
    const view = viewRef.current;
    const cities = propsRef.current.cities;
    let best: City | null = null;
    let bestDist = 15;
    for (const c of cities) {
      const q = projectPoint(c.lat, c.lon, view.lon, view.lat);
      if (q.z <= 0.03) continue;
      const d = Math.hypot(cx + q.x * R - x, cy - q.y * R - y);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  };

  const setHover = (c: City | null): void => {
    const canvas = ovCanvasRef.current;
    const prev = hoverRef.current;
    if (prev?.id === c?.id) {
      if (canvas) canvas.style.cursor = dragRef.current ? 'grabbing' : c ? 'pointer' : 'grab';
      return;
    }
    hoverRef.current = c;
    if (canvas) canvas.style.cursor = dragRef.current ? 'grabbing' : c ? 'pointer' : 'grab';
    drawOverlay();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);
    const v = viewRef.current;
    v.anim = null;
    v.inertia = null;
    dragRef.current = {
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: performance.now(),
      moved: 0,
      vLon: 0,
      vLat: 0,
    };
    setDragging(true);
    setHinted(true);
    canvas.style.cursor = 'grabbing';
    hoverRef.current = null;
    drawOverlay();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const d = dragRef.current;
    if (d && d.pointerId === e.pointerId) {
      const now = performance.now();
      const dt = Math.max(1, now - d.lastT);
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      d.moved += Math.hypot(dx, dy);
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      d.lastT = now;
      const k = RAD / dimsRef.current.R;
      const dLon = -dx * k;
      const dLat = dy * k * 0.9;
      const v = viewRef.current;
      v.lon = normLon(v.lon + dLon);
      v.lat = clampLat(v.lat + dLat);
      v.targetLon = v.lon;
      v.targetLat = v.lat;
      d.vLon = 0.7 * d.vLon + 0.3 * (dLon / dt);
      d.vLat = 0.7 * d.vLat + 0.3 * (dLat / dt);
      renderScene();
      return;
    }
    setHover(findCityNear(e.clientX, e.clientY));
  };

  const endDrag = (e: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean): void => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // capture may already be gone
    }
    dragRef.current = null;
    setDragging(false);
    if (!cancelled) {
      if (d.moved < 6) {
        const hit = findCityNear(e.clientX, e.clientY);
        if (hit) onSelectCity(hit.id);
      } else {
        const fresh = performance.now() - d.lastT < 90;
        const speed = Math.hypot(d.vLon, d.vLat);
        if (fresh && speed > 0.0002 && !propsRef.current.reducedMotion) {
          const v = viewRef.current;
          v.inertia = { vLon: d.vLon, vLat: d.vLat, last: performance.now() };
          hoverRef.current = null;
          if (ovCanvasRef.current) ovCanvasRef.current.style.cursor = 'grab';
          ensureLoop();
          return;
        }
      }
    }
    setHover(cancelled ? null : findCityNear(e.clientX, e.clientY));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>): void => {
    const v = viewRef.current;
    let handled = true;
    v.anim = null;
    v.inertia = null;
    if (e.key === 'ArrowLeft') v.lon = normLon(v.lon - 10);
    else if (e.key === 'ArrowRight') v.lon = normLon(v.lon + 10);
    else if (e.key === 'ArrowUp') v.lat = clampLat(v.lat + 6);
    else if (e.key === 'ArrowDown') v.lat = clampLat(v.lat - 6);
    else if (e.key === 'Home') {
      flyTo(propsRef.current.city.lon, propsRef.current.city.lat, propsRef.current.reducedMotion);
      e.preventDefault();
      return;
    } else handled = false;
    if (!handled) return;
    e.preventDefault();
    setHinted(true);
    v.targetLon = v.lon;
    v.targetLat = v.lat;
    renderScene();
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>): void => {
    e.preventDefault();
    flyTo(propsRef.current.city.lon, propsRef.current.city.lat, propsRef.current.reducedMotion);
  };

  return (
    <div
      ref={wrapRef}
      className={`globe${dragging ? ' globe--dragging' : ''}`}
      data-city={city.id}
      data-sun-lat={props.sun.subsolarLat.toFixed(3)}
      data-sun-lon={props.sun.subsolarLon.toFixed(3)}
    >
      {failed ? (
        <div className="globe__fallback" role="alert">
          <h2>{t.webglTitle}</h2>
          <p>{t.webglBody}</p>
        </div>
      ) : (
        <>
          <canvas ref={glCanvasRef} className="globe__gl" aria-hidden="true" />
          <canvas
            ref={ovCanvasRef}
            className="globe__overlay"
            tabIndex={0}
            role="application"
            aria-label={ariaLabel}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => endDrag(e, false)}
            onPointerCancel={(e) => endDrag(e, true)}
            onPointerLeave={() => {
              if (!dragRef.current) setHover(null);
            }}
            onKeyDown={handleKeyDown}
            onDoubleClick={handleDoubleClick}
          />
        </>
      )}
      {!failed && (
        <div className={`globe__hint${hinted ? ' globe__hint--quiet' : ''}`} aria-hidden="true">
          <span className="globe__hint-mark" />
          {t.dragHint}
        </div>
      )}
      <span className="sr-only" aria-hidden="true">
        {coordString(city.lat, city.lon, props.locale)}
      </span>
    </div>
  );
}
