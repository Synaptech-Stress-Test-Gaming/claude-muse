/* game/mkw/render/post.mjs: per-viewport post-processing. ACES tone mapping always; bloom (boosts, stars, glowing items) on High / Medium.
   Each viewport has its own composer sized to its rectangle; the renderer's viewport + scissor place the result on the shared canvas. */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
export function makeComposer(renderer, scene, camera, w, h, preset) {
  if (!preset.bloom) return null;
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), { type: THREE.HalfFloatType }));
  c.setPixelRatio(1); c.setSize(Math.max(2, w), Math.max(2, h));
  c.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.55, 0.45, 0.92); c.addPass(bloom);
  c.addPass(new OutputPass());
  c.bloom = bloom;
  return c;
}
