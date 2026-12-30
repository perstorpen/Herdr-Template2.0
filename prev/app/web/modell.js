// The 3D viewer. Loaded only when a model is shown, as three.js is large.
import * as THREE from './vendor/three/three.module.js';
import { OrbitControls } from './vendor/three/controls/OrbitControls.js';
import { GLTFLoader } from './vendor/three/loaders/GLTFLoader.js';
import { STLLoader } from './vendor/three/loaders/STLLoader.js';
import { OBJLoader } from './vendor/three/loaders/OBJLoader.js';
import { andelse } from './ren.js';

const lugnt = matchMedia('(prefers-reduced-motion: reduce)'), ljust = matchMedia('(prefers-color-scheme: light)');
const tal = (n) => n.toLocaleString('sv-SE', { maximumSignificantDigits: 3 });

async function las(url, namn) {
  const slut = andelse(namn);
  const material = () => new THREE.MeshStandardMaterial({ color: 0xaebbd0, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide });
  if (slut === 'stl') {
    const g = await new STLLoader().loadAsync(url);
    const m = material();
    if (g.hasColors) { m.vertexColors = true; m.color.set(0xffffff); }
    const o = new THREE.Mesh(g, m);
    o.rotation.x = -Math.PI / 2; // STL files from CAD and printing have Z up
    return { objekt: o, klipp: [], zUpp: true };
  }
  if (slut === 'obj') {
    const o = await new OBJLoader().loadAsync(url);
    o.traverse((x) => { if (x.isMesh) { const farg = !!x.geometry.attributes.color; x.material = material(); if (farg) { x.material.vertexColors = true; x.material.color.set(0xffffff); } } });
    return { objekt: o, klipp: [] };
  }
  const g = await new GLTFLoader().loadAsync(url);
  return { objekt: g.scene, klipp: g.animations };
}

const kasta = (o) => o.traverse((x) => {
  x.geometry?.dispose();
  for (const m of [x.material].flat().filter(Boolean)) { for (const t of Object.values(m)) if (t?.isTexture) t.dispose(); m.dispose(); }
});

export function modellvy(host) {
  let ritare;
  try { ritare = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { throw Object.assign(e, { webgl: true }); }
  ritare.setPixelRatio(Math.min(devicePixelRatio, 2));
  ritare.toneMapping = THREE.NeutralToneMapping;
  const duk = ritare.domElement;
  duk.className = 'modell';
  duk.setAttribute('role', 'img');
  duk.setAttribute('aria-label', '3D-modell. Dra för att vrida, rulla för att zooma, dra med höger knapp för att flytta.');
  host.append(duk);
  const scen = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(40, 1, 0.01, 1000);
  scen.add(new THREE.HemisphereLight(0xffffff, 0x55607a, 1.9));
  const sol = new THREE.DirectionalLight(0xffffff, 2.2), fyll = new THREE.DirectionalLight(0xbcd0ff, 0.7);
  sol.position.set(3, 5, 4);
  fyll.position.set(-4, 2, -3);
  kamera.add(sol, fyll); // the light follows the eye, so no side is ever black
  scen.add(kamera);
  const styr = new OrbitControls(kamera, duk);
  let modell = null, rutnat = null, visaRutnat = true, blandare = null, bild = 0, forra = 0, stangd = false, varv = 0, radie = 1, mitt = new THREE.Vector3();

  const rita = () => {
    if (bild || stangd) return;
    bild = requestAnimationFrame((t) => {
      bild = 0;
      if (blandare) { blandare.update(Math.min(0.1, (t - (forra || t)) / 1000)); forra = t; }
      ritare.render(scen, kamera);
      if (blandare) rita();
    });
  };
  styr.addEventListener('change', rita);
  const vakt = new ResizeObserver(() => {
    const b = host.clientWidth, h = host.clientHeight;
    if (!b || !h) return;
    ritare.setSize(b, h, false);
    kamera.aspect = b / h;
    kamera.updateProjectionMatrix();
    rita();
  });
  vakt.observe(host);

  function hem() {
    const halva = THREE.MathUtils.degToRad(kamera.fov / 2), smal = Math.atan(Math.tan(halva) * Math.min(1, kamera.aspect || 1));
    kamera.position.copy(mitt).addScaledVector(new THREE.Vector3(1, 0.7, 1.35).normalize(), radie / Math.sin(smal) * 1.02);
    styr.target.copy(mitt);
    styr.update();
    rita();
  }
  function nyttRutnat({ min }) {
    if (rutnat) { scen.remove(rutnat); rutnat.geometry.dispose(); rutnat.material.dispose(); }
    // Squares of 1, 10, 100 …, so that they can be used to judge size.
    const ruta = 10 ** Math.round(Math.log10(radie / 5)), antal = Math.max(10, Math.ceil(radie * 3 / ruta / 2) * 2), l = ljust.matches;
    rutnat = new THREE.GridHelper(ruta * antal, antal, l ? 0x7f90b0 : 0x4a628f, l ? 0xc3cddd : 0x24324f);
    rutnat.position.set(Math.round(mitt.x / ruta) * ruta, min.y - radie * 0.002, Math.round(mitt.z / ruta) * ruta);
    rutnat.visible = visaRutnat;
    scen.add(rutnat);
  }

  let lada = null;
  const nyFarg = () => { if (lada) { nyttRutnat(lada); rita(); } };
  ljust.addEventListener('change', nyFarg);

  return {
    hem,
    rutnat(pa) { visaRutnat = pa; if (rutnat) rutnat.visible = pa; rita(); },
    /** Gives the size as text, or null when a later load has taken over. The camera stays where it is when a model was there. */
    async ladda({ url, namn }) {
      const mitt_ = ++varv, ny = await las(url, namn);
      if (stangd || mitt_ !== varv) { kasta(ny.objekt); return null; }
      ny.objekt.updateMatrixWorld(true);
      const nyLada = new THREE.Box3().setFromObject(ny.objekt);
      if (nyLada.isEmpty()) throw new Error('Tom modell');
      lada = nyLada;
      if (modell) { scen.remove(modell); kasta(modell); }
      const forsta = !modell, forraRadie = radie;
      modell = ny.objekt;
      scen.add(modell);
      radie = lada.getBoundingSphere(new THREE.Sphere()).radius || 1;
      mitt = lada.getCenter(new THREE.Vector3());
      kamera.near = radie / 200;
      kamera.far = radie * 200;
      kamera.updateProjectionMatrix();
      styr.minDistance = radie / 50;
      styr.maxDistance = radie * 40;
      nyttRutnat(lada);
      blandare = null;
      if (ny.klipp.length && !lugnt.matches) { blandare = new THREE.AnimationMixer(modell); for (const k of ny.klipp) blandare.clipAction(k).play(); }
      if (forsta || radie > forraRadie * 3 || radie < forraRadie / 3) hem(); else rita();
      const m = lada.getSize(new THREE.Vector3());
      return (ny.zUpp ? [m.x, m.z, m.y] : [m.x, m.y, m.z]).map(tal).join(' × ');
    },
    stang() {
      stangd = true;
      cancelAnimationFrame(bild);
      vakt.disconnect();
      styr.dispose();
      ljust.removeEventListener('change', nyFarg);
      if (modell) kasta(modell);
      ritare.dispose();
      ritare.forceContextLoss();
    },
  };
}
