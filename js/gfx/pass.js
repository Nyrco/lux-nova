import * as THREE from 'three';
// Passe plein écran : un grand triangle, un shader.
const geo = new THREE.BufferGeometry();
geo.setAttribute(
  'position',
  new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
);
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export class Pass {
  constructor(fragmentShader, uniforms = {}, opts = {}) {
    this.material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
precision highp float;
in vec3 position;
out vec2 vUv;
void main() {
  vUv = position.xy*.5+.5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`,
      ...opts,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.scene.matrixWorldAutoUpdate = false;
  }

  get u() {
    return this.material.uniforms;
  }

  render(renderer, target = null, layer = 0) {
    renderer.setRenderTarget(target, layer);
    renderer.render(this.scene, cam);
  }
}
export const rt = (largeur, hauteur, options = {}) =>
  new THREE.WebGLRenderTarget(largeur, hauteur, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
    ...options,
  });
