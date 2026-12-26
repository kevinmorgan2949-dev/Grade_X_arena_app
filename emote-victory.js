// GRADE X Victory Cinematic — lazy-loaded only when a match ends.
export async function playVictoryCinematic({ container, assetUrl, onComplete } = {}) {
  const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js");
  const { GLTFLoader } = await import("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js");
  const { FontLoader } = await import("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/FontLoader.js");
  const { TextGeometry } = await import("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/geometries/TextGeometry.js");

  return new Promise(async (resolve) => {
    let renderer, raf = 0, mixer = null, disposed = false, model = null;
    const finish = () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
      if (container) container.replaceChildren();
      onComplete?.();
      resolve();
    };
    const width = () => Math.max(1, container.clientWidth || innerWidth);
    const height = () => Math.max(1, container.clientHeight || innerHeight);
    try {
      container.replaceChildren();
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x05020d);
      scene.fog = new THREE.FogExp2(0x09031b, 0.045);
      const camera = new THREE.PerspectiveCamera(36, width()/height(), 0.1, 100);
      camera.position.set(0, 2.1, 8.5);
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
      renderer.setSize(width(), height());
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;
      container.appendChild(renderer.domElement);

      scene.add(new THREE.HemisphereLight(0xb9a0ff, 0x12051f, 2.2));
      const key = new THREE.DirectionalLight(0xffffff, 3.2); key.position.set(3, 6, 5); scene.add(key);
      const purple = new THREE.PointLight(0x8a2cff, 90, 18); purple.position.set(-3, 1, 1); scene.add(purple);
      const rim = new THREE.PointLight(0xd7c4ff, 75, 18); rim.position.set(3, 3, -3); scene.add(rim);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(4.5, 64), new THREE.MeshStandardMaterial({ color:0x130725, metalness:.65, roughness:.38 }));
      floor.rotation.x = -Math.PI/2; floor.position.y = -1.55; scene.add(floor);

      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(assetUrl);
      model = gltf.scene;
      model.scale.setScalar(1.45);
      model.position.set(0, -1.55, 0);
      scene.add(model);
      if (gltf.animations?.length) {
        mixer = new THREE.AnimationMixer(model);
        const action = mixer.clipAction(gltf.animations[0]);
        action.reset(); action.play();
      }

      // Thick 3D rope: an actual tube mesh, pulled taut during the sequence.
      const ropePoints = [new THREE.Vector3(-2.8, .2, .25), new THREE.Vector3(-1.7, .05, .1), new THREE.Vector3(-.4, .12, .05), new THREE.Vector3(1.15, .12, 0), new THREE.Vector3(2.6, .12, 0)];
      const ropeCurve = new THREE.CatmullRomCurve3(ropePoints);
      const rope = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 48, .055, 10, false),
        new THREE.MeshStandardMaterial({ color:0x4a3b5c, metalness:.72, roughness:.3 }));
      rope.position.y = -.25; scene.add(rope);

      // Extruded 3D text, not a DOM overlay.
      const fontData = await fetch("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/fonts/helvetiker_bold.typeface.json").then(r => {
        if (!r.ok) throw new Error("3D font unavailable"); return r.json();
      });
      const font = new FontLoader().parse(fontData);
      const textGeo = new TextGeometry("LOSERS", { font, size: .86, height: .24, curveSegments: 10, bevelEnabled: true, bevelThickness: .045, bevelSize: .025, bevelSegments: 4 });
      textGeo.computeBoundingBox();
      const textWidth = textGeo.boundingBox.max.x - textGeo.boundingBox.min.x;
      const text = new THREE.Mesh(textGeo, new THREE.MeshStandardMaterial({
        color:0xb78aff, metalness:.88, roughness:.2, emissive:0x4b087e, emissiveIntensity:1.3
      }));
      text.position.set(-textWidth/2, .35, -3.2);
      text.rotation.x = -.05;
      scene.add(text);

      const crackGroup = new THREE.Group(); scene.add(crackGroup);
      const crackMat = new THREE.LineBasicMaterial({ color:0xd8baff, transparent:true, opacity:0 });
      for (let i=0;i<18;i++) {
        const angle = Math.PI*2*i/18;
        const len = 1.3 + (i%4)*.45;
        const pts = [new THREE.Vector3(0,0,0), new THREE.Vector3(Math.cos(angle)*.45,Math.sin(angle)*.45,0), new THREE.Vector3(Math.cos(angle+.08)*len,Math.sin(angle+.08)*len,0)];
        crackGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), crackMat.clone()));
      }
      crackGroup.position.set(0,.3,1.2);

      const particles = new THREE.Group(); scene.add(particles);
      const particleMat = new THREE.MeshStandardMaterial({ color:0x9b4dff, emissive:0x5a13a8, metalness:.5, roughness:.25 });
      for(let i=0;i<65;i++){
        const p = new THREE.Mesh(new THREE.IcosahedronGeometry(.025+Math.random()*.045,0),particleMat);
        p.userData.velocity = new THREE.Vector3((Math.random()-.5)*.11,Math.random()*.12-.025,(Math.random()-.5)*.08);
        p.position.set((Math.random()-.5)*.5,(Math.random()-.5)*.5,Math.random()*.5);
        particles.add(p);
      }

      const start = performance.now();
      const onResize = () => { camera.aspect=width()/height(); camera.updateProjectionMatrix(); renderer.setSize(width(),height()); };
      addEventListener("resize",onResize);
      const draw = (now) => {
        if(disposed) return;
        const t=(now-start)/1000;
        const dt=Math.min(.05,1/60);
        if(mixer) mixer.update(dt);
        model.rotation.y = Math.sin(t*.55)*.12;
        // Tighten the rope, then launch the 3D word through the camera.
        rope.scale.x = t<2.2 ? 1 + t*.025 : 1.055;
        const impact = Math.max(0,Math.min(1,(t-2.8)/.7));
        text.position.z = -3.2 + impact*4.2;
        text.scale.setScalar(.72 + impact*1.45);
        text.rotation.y = Math.sin(t*3)*.08;
        if(t>3.45) crackGroup.children.forEach(line=>line.material.opacity=Math.min(.95,(t-3.45)*1.6));
        particles.children.forEach(p=>{ if(t>3.2){p.position.add(p.userData.velocity);p.userData.velocity.y-=.002;} });
        const shake=t>3.35&&t<4.1 ? (Math.random()-.5)*.10 : 0;
        camera.position.x=shake; camera.position.y=2.1+shake;
        purple.intensity = t>3.2 ? 140 : 90;
        renderer.render(scene,camera);
        if(t>7.8){removeEventListener("resize",onResize);finish();return;}
        raf=requestAnimationFrame(draw);
      };
      raf=requestAnimationFrame(draw);
    } catch (error) {
      console.error("GRADE X victory cinematic:",error);
      finish();
    }
  });
}
