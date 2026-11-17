/* game/mkw/render/lighting.mjs: sky dome with procedural clouds, hemisphere ambient, the sun (cascaded shadow maps on High / Medium),
   a rim light for the characters, fog to the horizon. Each viewport re-aims the cascades at its own camera before it renders. */
import * as THREE from "three";
import { CSM } from "three/addons/csm/CSM.js";
import { cloudTexture } from "../models/textures.mjs";
import { setLitHook, allMaterials } from "./convert.mjs";
const SKY = { day: { top: "#2f7fe0", hor: "#bfe3ff", fog: "#cfe8fa" }, snow: { top: "#5a8ed8", hor: "#e8f2fb", fog: "#eef4fa" }, coast: { top: "#2a8ae8", hor: "#cdeeff", fog: "#d8f0fb" } };
export function setupLighting(scene, theme, preset) {
  const pal = SKY[(theme && theme.sky) || "day"] || SKY.day;
  scene.fog = new THREE.Fog(pal.fog, preset.drawDist * 0.45, preset.drawDist);
  // sky dome: vertical gradient + a scrolling cloud layer
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(pal.top) }, hor: { value: new THREE.Color(pal.hor) }, clouds: { value: cloudTexture(THREE) }, t: { value: 0 } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 hor; uniform sampler2D clouds; uniform float t; varying vec3 vP; void main(){ float h = max(vP.y, 0.0);" +
      " vec3 c = mix(hor, top, pow(h, 0.55)); vec2 uv = vP.xz / (vP.y + 0.25) * 0.35 + vec2(t * 0.004, t * 0.002); float a = texture2D(clouds, uv).a * smoothstep(0.02, 0.25, vP.y);" +
      " c = mix(c, vec3(1.0), a * 0.85); gl_FragColor = vec4(c, 1.0); }",
    side: THREE.BackSide, depthWrite: false, fog: false
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);   // scaled inside the camera's far plane each frame
  const hemi = new THREE.HemisphereLight(pal.hor, "#4a6a3a", 1.15); scene.add(hemi);
  const rim = new THREE.DirectionalLight("#ffe9c8", 0.45); rim.position.set(-120, 60, 140); scene.add(rim);
  const L = { sky, skyMat, hemi, rim, csm: null, sun: null, dir: new THREE.Vector3(-0.45, -1, -0.35).normalize(), scene };
  L.apply = function (p) {
    if (L.csm) { L.csm.remove(); L.csm.dispose(); L.csm = null; }
    if (L.sun) { scene.remove(L.sun); scene.remove(L.sun.target); L.sun = null; }
    if (p.cascades > 0) {
      L.csm = new CSM({ maxFar: Math.min(220, p.drawDist * 0.35), cascades: p.cascades, mode: "practical", parent: scene, shadowMapSize: p.shadowMap, lightDirection: L.dir, lightIntensity: 2.3, camera: new THREE.PerspectiveCamera(62, 1.6, 0.3, 1200), lightMargin: 60, lightFar: 400 });
      L.csm.fade = true; setLitHook(m => L.csm.setupMaterial(m));
      for (const m of allMaterials()) if (m.isMeshStandardMaterial) m.needsUpdate = true;
    } else {
      setLitHook(null); L.sun = new THREE.DirectionalLight("#fff4e0", 2.3); L.sun.position.copy(L.dir).multiplyScalar(-200); scene.add(L.sun); scene.add(L.sun.target);
      for (const m of allMaterials()) if (m.isMeshStandardMaterial) { m.onBeforeCompile = () => {}; m.needsUpdate = true; }
    }
    scene.fog.near = p.drawDist * 0.45; scene.fog.far = p.drawDist;
  };
  L.forCamera = function (cam, t) { skyMat.uniforms.t.value = t || 0; sky.position.copy(cam.position); sky.scale.setScalar(cam.far * 0.92);
    if (L.csm) { L.csm.camera = cam; L.csm.updateFrustums(); L.csm.update(); } };
  L.apply(preset);
  return L;
}
/* image-based light for the PBR materials: the sky gradient (no clouds) rendered once into a PMREM environment */
export function skyEnvironment(renderer, scene, theme) {
  const pal = SKY[(theme && theme.sky) || "day"] || SKY.day, envScene = new THREE.Scene();
  const m = new THREE.ShaderMaterial({ uniforms: { top: { value: new THREE.Color(pal.top) }, hor: { value: new THREE.Color(pal.hor) }, gnd: { value: new THREE.Color("#5a7a4a") } }, side: THREE.BackSide,
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 hor; uniform vec3 gnd; varying vec3 vP; void main(){ vec3 c = vP.y > 0.0 ? mix(hor, top, pow(vP.y, 0.6)) : mix(hor, gnd, pow(-vP.y, 0.4)); gl_FragColor = vec4(c * 1.1, 1.0); }" });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m));
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(envScene, 0.02); pm.dispose();
  scene.environment = rt.texture; scene.environmentIntensity = 0.55;
  return rt;
}
