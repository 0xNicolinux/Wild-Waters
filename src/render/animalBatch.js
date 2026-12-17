import * as THREE from 'three';

// The shadow pass uses the same articulated pieces as the colour pass.
const depth = new THREE.ShaderMaterial({
  vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
  fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }',
  side: THREE.DoubleSide,
});

/** Submit each part of a species once, sampling an independent transform per animal. */
export function animalBatch(scene, name, root, capacity, casts = false) {
  const group = new THREE.Group(), parts = new Map(), sprites = [];
  group.name = name;
  root.traverse(source => {
    if (source.isSprite) {
      sprites.push({ source, copies: [] });
      return;
    }
    if (!source.isMesh) return;
    const mat = source.material;
    // Repeated eyes, legs, feathers and fur patches use the same geometry.
    // Keep transparent, emissive and textured surfaces on their own materials.
    const tint = mat.isMeshStandardMaterial && !mat.map && !mat.transparent &&
      !mat.vertexColors && mat.emissive.getHex() === 0 && !mat.emissiveMap;
    const key = source.geometry.uuid + (tint ? [mat.roughness, mat.metalness, mat.side].join('/') : mat.uuid);
    if (!parts.has(key)) parts.set(key, { sources: [], tint });
    parts.get(key).sources.push(source);
  });
  for (const part of parts.values()) {
    const { sources, tint } = part, first = sources[0];
    const material = tint ? first.material.clone() : first.material;
    if (tint) material.color.set(0xffffff);
    const mesh = new THREE.InstancedMesh(first.geometry, material, capacity * sources.length);
    if (tint) {
      for (let i = 0; i < capacity * sources.length; i++) mesh.setColorAt(i, sources[i % sources.length].material.color);
    }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    if (casts) mesh.userData.shadow = depth;
    part.mesh = mesh;
    group.add(mesh);
  }
  let count = 0;
  return {
    begin() { count = 0; },
    add() {
      if (count >= capacity) throw new RangeError(name + ' instance capacity exceeded');
      root.updateMatrixWorld(true);
      for (const { sources, mesh } of parts.values()) {
        const base = count * sources.length;
        for (let i = 0; i < sources.length; i++) mesh.setMatrixAt(base + i, sources[i].matrixWorld);
      }
      for (const { source, copies } of sprites) {
        if (!copies[count]) {
          const copy = source.clone();
          copy.material = source.material.clone();
          group.add(copy);
          copies.push(copy);
        }
        const copy = copies[count];
        source.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
        copy.material.opacity = source.material.opacity;
        copy.visible = true;
      }
      count++;
    },
    end() {
      if (!count) { group.removeFromParent(); return; }
      if (!group.parent) scene.add(group);
      for (const { mesh, sources } of parts.values()) {
        mesh.count = count * sources.length;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
      for (const { copies } of sprites) for (let i = count; i < copies.length; i++) copies[i].visible = false;
    },
  };
}

/** Cull whole animals outside the camera, without changing their geometry. */
export function animalView() {
  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4(), sphere = new THREE.Sphere();
  return {
    begin(camera) {
      if (camera) {
        camera.updateMatrixWorld();
        frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
      }
    },
    sees(x, y, z, radius) {
      sphere.center.set(x, y, z);
      sphere.radius = radius;
      return frustum.intersectsSphere(sphere);
    },
  };
}
