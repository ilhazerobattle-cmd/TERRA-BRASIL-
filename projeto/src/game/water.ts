import * as THREE from 'three';

/**
 * Água VIVA estilo GTA V, leve pro Moto G9 (17/12): turquesa
 * transparente no raso (fundo de areia aparece), azul fundo longe,
 * normal procedural animado, reflexo do céu no fresnel, brilho do
 * sol em caminho de luz, espuminha de crista. Sem textura pesada,
 * sem reflexo caro. uSunDir/uSkyColor/uSunColor são atualizados
 * pela engine conforme a hora (pôr do sol dourado na água).
 */
export interface WaterMaterial extends THREE.ShaderMaterial {
  userData: {
    time: { value: number };
    sunDir: { value: THREE.Vector3 };
    skyColor: { value: THREE.Color };
    sunColor: { value: THREE.Color };
  };
}

export function makeWaterMaterial(deep = '#0b5e84', shallow = '#2fbfae'): WaterMaterial {
  const time = { value: 0 };
  const sunDir = { value: new THREE.Vector3(0.45, 0.75, 0.35).normalize() };
  const skyColor = { value: new THREE.Color('#7ec8ee') };
  const sunColor = { value: new THREE.Color('#fff2d8') };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: time,
      uDeep: { value: new THREE.Color(deep) },
      uShallow: { value: new THREE.Color(shallow) },
      uSunDir: sunDir,
      uSkyColor: skyColor,
      uSunColor: sunColor,
      uOpacity: { value: 0.86 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        // Ondas suaves na superfície (baratas, 3 senos)
        wp.y += sin(wp.x * 0.32 + uTime * 1.5) * 0.055
              + cos(wp.z * 0.40 + uTime * 1.2) * 0.055
              + sin((wp.x + wp.z) * 0.16 - uTime * 0.8) * 0.04;
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uSunDir;
      uniform vec3 uSkyColor;
      uniform vec3 uSunColor;
      uniform float uOpacity;
      varying vec3 vWorld;

      float waveH(vec2 p, float t) {
        return sin(p.x * 0.9 + t * 1.7) * 0.5 + cos(p.y * 1.15 + t * 1.3) * 0.5
             + sin((p.x + p.y) * 0.55 - t * 0.9) * 0.6
             + sin(p.x * 2.6 - t * 2.4) * 0.18 + cos(p.y * 3.1 + t * 2.0) * 0.18
             + sin(p.x * 5.2 + t * 3.1) * 0.07 + cos(p.y * 6.1 - t * 2.7) * 0.07;
      }
      vec3 waterNormal(vec2 p, float t) {
        float e = 0.35;
        float h = waveH(p, t);
        float hx = waveH(p + vec2(e, 0.0), t);
        float hz = waveH(p + vec2(0.0, e), t);
        return normalize(vec3(-(hx - h) / e * 0.20, 1.0, -(hz - h) / e * 0.20));
      }

      void main() {
        vec3 n = waterNormal(vWorld.xz, uTime);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 2.4);
        // Turquesa no raso/perto, azul fundo longe; céu reflete no rasante
        vec3 col = mix(uShallow, uDeep, 0.38 + fresnel * 0.42);
        col = mix(col, uSkyColor, fresnel * 0.38);
        // Caminho de luz do sol (specular largo + brilho forte)
        vec3 halfDir = normalize(viewDir + uSunDir);
        float ndh = max(dot(n, halfDir), 0.0);
        col += uSunColor * (pow(ndh, 42.0) * 0.28 + pow(ndh, 160.0) * 1.15);
        // Espuminha de crista onde a ondulação aperta
        float crest = smoothstep(0.78, 1.05, sin(vWorld.x * 0.9 + uTime * 1.7) * cos(vWorld.z * 1.15 + uTime * 1.3));
        col = mix(col, vec3(1.0), crest * 0.16);
        float alpha = uOpacity - fresnel * 0.10;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }) as WaterMaterial;
  mat.userData.time = time;
  mat.userData.sunDir = sunDir;
  mat.userData.skyColor = skyColor;
  mat.userData.sunColor = sunColor;
  return mat;
}
