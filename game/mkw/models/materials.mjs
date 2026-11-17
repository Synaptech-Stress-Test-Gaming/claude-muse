/* game/mkw/models/materials.mjs: the material library. Every model part names one of these; colour comes from vertex colours.
   Stylised PBR: roughness / metalness per kind; emissive for lights, boost pads and item effects. The renderer builds one
   THREE.MeshStandardMaterial per entry (render/convert.mjs) and shares it, so CSM shadows patch each material once. */
export const MATERIALS = {
  skin: { roughness: 0.62, metalness: 0 }, cloth: { roughness: 0.85, metalness: 0 }, plastic: { roughness: 0.38, metalness: 0 },
  paint: { roughness: 0.32, metalness: 0.05 }, metal: { roughness: 0.3, metalness: 0.85 }, chrome: { roughness: 0.12, metalness: 1 },
  rubber: { roughness: 0.9, metalness: 0 }, eye: { roughness: 0.15, metalness: 0 }, hair: { roughness: 0.7, metalness: 0 },
  shell: { roughness: 0.3, metalness: 0.05 }, wood: { roughness: 0.8, metalness: 0 }, stone: { roughness: 0.95, metalness: 0 },
  glow: { roughness: 0.5, metalness: 0, emissive: 1.6 }, glass: { roughness: 0.05, metalness: 0, transparent: 0.45 }, gold: { roughness: 0.25, metalness: 1 },
  road: { roughness: 0.92, metalness: 0, map: "asphalt" }, grass: { roughness: 1, metalness: 0, map: "grass" }, sand: { roughness: 1, metalness: 0, map: "sand" },
  snow: { roughness: 0.75, metalness: 0, map: "snow" }, ice: { roughness: 0.08, metalness: 0.1, transparent: 0.85 }, water: { roughness: 0.05, metalness: 0.2, transparent: 0.82 },
  leaf: { roughness: 0.9, metalness: 0, map: "leaf" }, brick: { roughness: 0.9, metalness: 0, map: "brick" }, concrete: { roughness: 0.95, metalness: 0, map: "concrete" }
};
