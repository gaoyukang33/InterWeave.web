/* G1 Motion Room · Three.js r147. Geometry and motion remain independent. */
'use strict';
(async function () {
  const $ = id => document.getElementById(id);
  const viewer = $('viewer'), wrap = $('canvas-wrap');
  let renderer, model, manifest, mode = 'all', playing = true, looping = true, roomVisible = true;
  let frame = 0, total = 2174, speed = 1, last = performance.now(), ready = false, hasLooped = false, highQuality = true;
  let dirty = true, poseDirty = true, lastUiFrame = -Infinity;
  let qualityMode='auto',adaptiveLevel=0;
  let composer, ambientOcclusion;
  const robots = new Map(), cache = new Map(), staticMeshes = [];
  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
  const camera = new THREE.PerspectiveCamera(30,1,0.12,80);
  camera.up.set(0, 0, 1);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color().setRGB(0.44,0.45,0.46);
  const format = f => {
    const s = f / 30;
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  };
  function fail(error) {
    console.error(error);
    $('loading').style.display = 'none';
    $('error').hidden = false;
    $('error').textContent = 'The scene could not be loaded: ' + error.message + '. Start the page through the bundled start.py and use a modern browser with WebGL.';
    viewer.dataset.ready = 'error';
  }
  try {
    renderer = new THREE.WebGLRenderer({antialias:true, alpha:false, powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio,1.25),1.75));
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.VSMShadowMap;
    renderer.shadowMap.autoUpdate=false;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1;
    wrap.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-label','Interactive G1 3D scene. Drag to orbit.');
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.085;
    controls.minDistance = 0.5; controls.maxDistance = 40;
    controls.minZoom=0.45;controls.maxZoom=5;
    controls.maxPolarAngle = Math.PI * 0.49;
    // Match the source video's neutral sky and three broad light directions.
    const sky=new THREE.HemisphereLight(0xffffff,0xffffff,0.60);
    sky.color.setRGB(.91,.94,1);sky.groundColor.setRGB(.53,.52,.49);sky.position.set(0,0,10);scene.add(sky);
    const key=new THREE.DirectionalLight(0xffffff,1.05);key.color.setRGB(1,.97,.92);
    key.position.set(-5,-1,12);key.target.position.set(-4.5,2.7,0);
    key.castShadow=true;key.shadow.mapSize.set(2048,2048);
    Object.assign(key.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:0.5,far:30});
    key.shadow.bias=-0.0002;key.shadow.normalBias=0.018;key.shadow.radius=24;key.shadow.blurSamples=12;
    scene.add(key,key.target);
    const fill=new THREE.DirectionalLight(0xffffff,.38);fill.color.setRGB(.92,.96,1);
    fill.position.set(-10,3,9);fill.target.position.set(-4.5,2.7,0);scene.add(fill,fill.target);
    const rim=new THREE.DirectionalLight(0xffffff,.28);rim.color.setRGB(1,.98,.94);
    rim.position.set(0,8,10);rim.target.position.set(-4.5,2.7,0);scene.add(rim,rim.target);
    const pmrem=new THREE.PMREMGenerator(renderer), studio=new THREE.RoomEnvironment();
    studio.rotation.x=Math.PI/2;
    scene.environment=pmrem.fromScene(studio,0.04).texture;studio.dispose();pmrem.dispose();
    const response = await fetch('manifest.json',{cache:'no-store'}); if (!response.ok) throw new Error('Motion manifest not found');
    manifest = await response.json();
    const sceneBytesReady=ungzip(manifest.scene);sceneBytesReady.catch(()=>{});
    const bakedLightMap=await new THREE.TextureLoader().loadAsync(manifest.staticLighting.file);
    bakedLightMap.encoding=THREE.sRGBEncoding;bakedLightMap.flipY=false;
    bakedLightMap.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());bakedLightMap.needsUpdate=true;
    // Keep HDR light values until the single AgX display transform at output.
    const hdrType=renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float')?THREE.HalfFloatType:THREE.UnsignedByteType;
    composer=new THREE.EffectComposer(renderer,new THREE.WebGLRenderTarget(1,1,{type:hdrType}));
    const displayLutReady=new THREE.TextureLoader().loadAsync(manifest.colorLut).then(texture=>{
      texture.encoding=THREE.LinearEncoding;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;
      finish.uniforms.displayLut.value=texture;
    });
    displayLutReady.catch(()=>{});
    viewer.dataset.hdr=String(hdrType===THREE.HalfFloatType);
    const beautyPass=new THREE.RenderPass(scene,camera);beautyPass.enabled=false;composer.addPass(beautyPass);
    if (THREE.SSAOPass) {
      ambientOcclusion=new THREE.SSAOPass(scene,camera,wrap.clientWidth,wrap.clientHeight);
      ambientOcclusion.ssaoMaterial.defines.PERSPECTIVE_CAMERA=1;
      ambientOcclusion.depthRenderMaterial.defines.PERSPECTIVE_CAMERA=1;
      ambientOcclusion.beautyRenderTarget.texture.type=hdrType;
      ambientOcclusion.beautyRenderTarget.depthTexture=new THREE.DepthTexture(wrap.clientWidth,wrap.clientHeight,THREE.UnsignedIntType);
      ambientOcclusion.normalMaterial.side=THREE.DoubleSide;
      ambientOcclusion.kernelRadius=0.18;
      ambientOcclusion.minDistance=0.0006;ambientOcclusion.maxDistance=0.025;
      ambientOcclusion.beautyRenderTarget.samples=renderer.capabilities.isWebGL2?4:0;
      composer.addPass(ambientOcclusion);
    } else {
      ambientOcclusion=null;
      beautyPass.enabled=true;
    }
    // This LUT is sampled from Blender with the video's exact AgX look,
    // exposure and display encoding. It replaces ACES and ad hoc grading.
    const finish=new THREE.ShaderPass({
      uniforms:{tDiffuse:{value:null},displayLut:{value:null}},
      vertexShader:THREE.GammaCorrectionShader.vertexShader,
      fragmentShader:`uniform sampler2D tDiffuse; uniform sampler2D displayLut; varying vec2 vUv;
        vec3 displayColor(vec3 rgb){
          vec3 p=clamp((log2(max(rgb,vec3(0.0009765625)))+10.0)/16.0,0.0,1.0)*63.0;
          float b0=floor(p.b),b1=min(b0+1.0,63.0);
          vec2 uv0=vec2((b0*64.0+p.r+0.5)/4096.0,(p.g+0.5)/64.0);
          vec2 uv1=vec2((b1*64.0+p.r+0.5)/4096.0,(p.g+0.5)/64.0);
          return mix(texture2D(displayLut,uv0).rgb,texture2D(displayLut,uv1).rgb,fract(p.b));
        }
        void main(){gl_FragColor=vec4(displayColor(texture2D(tDiffuse,vUv).rgb),1.0);}`
    });
    composer.addPass(finish);
    function configureQuality() {
      const useAO=false;
      highQuality=useAO;if(ambientOcclusion)ambientOcclusion.enabled=useAO;beautyPass.enabled=!useAO || !ambientOcclusion;
      const ratio=qualityMode==='high'?Math.min(Math.max(devicePixelRatio,1.5),2):qualityMode==='fast'?Math.min(devicePixelRatio,1):adaptiveLevel?1:Math.min(Math.max(devicePixelRatio,1.25),1.5);
      renderer.setPixelRatio(ratio);composer.setPixelRatio(ratio);
      composer.renderTarget1.samples=renderer.capabilities.isWebGL2?4:0;composer.renderTarget2.samples=renderer.capabilities.isWebGL2?4:0;
      $('quality').querySelector('span').textContent={auto:'Auto',high:'High',fast:'Fast'}[qualityMode];
      $('quality').setAttribute('aria-pressed',String(qualityMode!=='fast'));
      viewer.dataset.quality=qualityMode;viewer.dataset.ao=String(useAO);viewer.dataset.pixelRatio=String(ratio);dirty=true;
    }
    configureQuality();
    function resetView() {
      camera.zoom=1;
      if (mode === 'all') {camera.fov=30;camera.position.set(-16.88925,2.9,18.29368);controls.target.set(-4.5,2.9,0.6);}
      else {
        camera.fov=43;
        const positions = {'02_clothes_stand':[-5.6,6.8,0.85], '03_plastic_box':[-5.8,3.2,0.85], '04_broom':[-4.7,2.65,0.85]};
        const p = positions[mode]; controls.target.set(...p); if(mode==='02_clothes_stand') camera.position.set(p[0]-.24,p[1]+3.84,p[2]+(3.2-p[2])*1.2); else camera.position.set(p[0]-2.2,p[1]-1.8,2.7);
      }
      updateProjection();controls.update();dirty=true;
    }
    resetView();
    function updateProjection(){camera.aspect=wrap.clientWidth/Math.max(1,wrap.clientHeight);camera.updateProjectionMatrix();}
    function resize() {dirty=true;const w=wrap.clientWidth,h=wrap.clientHeight;renderer.setSize(w,h);updateProjection();if(composer)composer.setSize(w,h);}
    const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(wrap); resize();
    controls.addEventListener('change',()=>{dirty=true;});
    async function ungzip(url) {
      const res = await fetch(url); if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      if (!('DecompressionStream' in window)) throw new Error('This browser does not support gzip decompression');
      return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }
    async function loadTrack(info, kind) {
      const spec=info[kind], key=spec.file;
      if (!cache.has(key)) cache.set(key,ungzip(key).then(b=>{
        if(spec.encoding === 'q16-delta-v1') {
          const view=new DataView(b), magic=new TextDecoder().decode(new Uint8Array(b,0,4));
          if(magic!=='G1Q1') throw new Error('Motion data format mismatch');
          const frames=view.getUint32(4,true), stride=view.getUint32(8,true), channels=view.getUint32(12,true);
          const lo=new Float32Array(b,16,stride), indices=new Uint16Array(b,16+stride*4,channels);
          const scaleOffset=16+stride*4+channels*2;
          const scale=new Float32Array(b.slice(scaleOffset,scaleOffset+channels*4));
          const q=new Uint16Array(b,16+stride*4+channels*2+channels*4,frames*channels), data=new Float32Array(frames*stride);
          for(let f=0;f<frames;f++) data.set(lo,f*stride);
          for(let c=0;c<channels;c++){let acc=0;for(let f=0;f<frames;f++){acc=(acc+q[c*frames+f])&65535;data[f*stride+indices[c]]=lo[indices[c]]+acc*scale[c];}}
          return {data,frames,stride,bytes:spec.bytes,...spec};
        }
        if(b.byteLength !== spec.frames*spec.stride*4) throw new Error('Motion data length mismatch');
        return {data:new Float32Array(b),...spec};
      }));
      return cache.get(key);
    }
    const tracks = new Map();
    const initialTracks=Promise.all(manifest.sequences.map(async info=>{
      const montage=await loadTrack(info,'montage'); tracks.set(info.id,{info,montage,native:null});
    }));
    initialTracks.catch(()=>{}); // Await below after model decode; attach rejection handler immediately.
    const draco = new THREE.DRACOLoader(); draco.setDecoderPath('vendor/draco/'); draco.setWorkerLimit(2);
    const loader = new THREE.GLTFLoader(); loader.setDRACOLoader(draco);
    $('load-bar').style.width = '15%';
    const bytes = await sceneBytesReady;
    $('loading-detail').textContent = 'Decoding the room and robots…'; $('load-bar').style.width = '45%';
    const gltf = await loader.parseAsync(bytes, new URL('.',location.href).href);
    model = gltf.scene; scene.add(model);
    const anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());
    function bakedRoomMaterial(source) {
      const uniforms=THREE.UniformsUtils.merge([THREE.ShaderLib.basic.uniforms,THREE.UniformsLib.lights]);
      uniforms.diffuse.value.copy(source.color);uniforms.opacity.value=source.opacity;
      uniforms.alphaTest.value=source.alphaTest;
      uniforms.lightMap.value=bakedLightMap;uniforms.lightMapIntensity.value=1;
      bakedLightMap.updateMatrix();uniforms.uv2Transform.value.copy(bakedLightMap.matrix);
      const defines={USE_LIGHTMAP:'',USE_UV:''};
      if(source.map){source.map.updateMatrix();uniforms.map.value=source.map;uniforms.uvTransform.value.copy(source.map.matrix);defines.USE_MAP='';}
      const material=new THREE.ShaderMaterial({
        name:'Reference room · source albedo × reference baked lighting',uniforms,defines,
        vertexShader:THREE.ShaderLib.basic.vertexShader,fragmentShader:THREE.ShaderLib.basic.fragmentShader,
        lights:true,transparent:source.transparent,opacity:source.opacity,alphaTest:source.alphaTest,side:THREE.DoubleSide
      });
      material.map=source.map;material.lightMap=bakedLightMap;
      material.onBeforeCompile=shader=>{
        shader.uniforms.shadowStrength={value:0.38};
        shader.vertexShader=shader.vertexShader.replace('#include <envmap_pars_vertex>',`#include <envmap_pars_vertex>
          #include <shadowmap_pars_vertex>`);
        shader.vertexShader=shader.vertexShader.replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )','#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING ) || defined ( USE_SHADOWMAP )');
        shader.vertexShader=shader.vertexShader.replace('#include <envmap_vertex>',`#include <envmap_vertex>
          #include <shadowmap_vertex>`);
        shader.fragmentShader=shader.fragmentShader.replace('#include <envmap_pars_fragment>',`#include <envmap_pars_fragment>
          #include <packing>
          #include <lights_pars_begin>
          #include <shadowmap_pars_fragment>
          #include <shadowmask_pars_fragment>
          uniform float shadowStrength;`);
        shader.fragmentShader=shader.fragmentShader.replace('lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI','lightMapTexel.rgb * lightMapTexel.a * 8.0 * lightMapIntensity');
        shader.fragmentShader=shader.fragmentShader.replace('#include <output_fragment>',`outgoingLight*=mix(1.0,getShadowMask(),shadowStrength);
          #include <output_fragment>`);
      };
      material.lights=true;material.customProgramCacheKey=()=> 'baked-combined-reference-v1';return material;
    }
    const finishedMaterials=new Set();
    model.traverse(node=>{
      if(!node.isMesh)return;
      let bakedOwner=node;while(bakedOwner && !bakedOwner.userData.baked_radiance)bakedOwner=bakedOwner.parent;
      if(bakedOwner) {
        if(!node.geometry.attributes.uv2)throw new Error('The static room is missing its lightmap UVs');
        node.material=bakedRoomMaterial(Array.isArray(node.material)?node.material[0]:node.material);
        node.castShadow=false;node.receiveShadow=true;return;
      }
      let bakedRoom=node;while(bakedRoom && !bakedRoom.userData.baked_occlusion)bakedRoom=bakedRoom.parent;
      node.castShadow=!bakedRoom && !node.name.includes('摄影棚地面');
      node.receiveShadow=!(node.userData.role==='prop' && node.userData.motion_id===5);
      const materials=Array.isArray(node.material)?node.material:[node.material];
      for(const material of materials){
        if('envMapIntensity' in material)material.envMapIntensity=0.25;
        // Preserve source textures, normal maps, roughness and saturation.
        // Baked occlusion belongs to indirect light, never the base color or
        // direct lighting. Keep its contact shading in every quality mode.
        let owner=node;while(owner && !owner.userData.sequence)owner=owner.parent;
        if(!owner && bakedRoom && !finishedMaterials.has(material)) {
          finishedMaterials.add(material);
          material.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','');
            shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
              #ifdef USE_COLOR
                reflectedLight.indirectDiffuse *= mix(vec3(1.0),vColor.rgb,0.85);
                reflectedLight.indirectSpecular *= mix(vec3(1.0),vColor.rgb,0.5);
              #endif`);
          };
          material.customProgramCacheKey=()=> 'video-room-indirect-ao-v1';
        }
        for(const property of ['map','normalMap','roughnessMap','metalnessMap','aoMap']){
          if(material[property]){material[property].anisotropy=anisotropy;material[property].needsUpdate=true;}
        }
      }
    });
    model.traverse(node => {
      if (!node.userData.sequence) return;
      const materials = new Map(), bodies = new Map(); let prop;
      node.traverse(child => {
        if (child.userData.mujoco_body_id) bodies.set(child.userData.mujoco_body_id,child);
        if (child.userData.role === 'prop') prop = child;
        if (child.isMesh) {
          // Restore the approved silver/gray palette while retaining the
          // current soft highlights and matte surface response.
          let owner=child;while(owner!==node && !owner.userData.role) owner=owner.parent;
          const isRobotLink=owner.userData.role==='robot_link';
          const clone = m => {
            if (!materials.has(m)) {
              const material=m.clone();
              if(isRobotLink && material.color) {
                const dark=m.name.includes('深色关节'), hand=m.name.includes('浅色外壳.001');
                material.color.setRGB(...(dark?[0.060,0.068,0.080]:hand?[0.50,0.52,0.54]:[0.44,0.46,0.49]));
                material.metalness=dark?0.03:hand?0.08:0.06;
                material.roughness=dark?0.66:hand?0.60:0.63;
                material.envMapIntensity=dark?0.22:0.30;
                if('clearcoat' in material)material.clearcoat=0;
              } else if(owner.userData.role==='prop' && material.color) {
                const surfaces={
                  1:{color:'#688276',metalness:0.28,roughness:0.42,environment:0.32},
                  5:{color:'#4d758d',metalness:0.0,roughness:0.46,environment:0.35},
                  9:{color:'#ac895e',metalness:0.0,roughness:0.70,environment:0.22}
                };
                const surface=surfaces[owner.userData.motion_id];
                if(surface) {
                  material.color.set(surface.color).convertSRGBToLinear();
                  material.metalness=surface.metalness;
                  material.roughness=surface.roughness;
                  material.envMapIntensity=surface.environment;
                }
              }
              materials.set(m,material);
            }
            return materials.get(m);
          };
          child.material = Array.isArray(child.material) ? child.material.map(clone) : clone(child.material);
          // The source broom is a single mesh. Color its head and wooden
          // handle in rest coordinates, so the finish stays fixed during motion.
          if(owner.userData.role==='prop' && owner.userData.motion_id===9) {
            const geometry=child.geometry,position=geometry.attributes.position;
            geometry.computeBoundingBox();
            const z0=geometry.boundingBox.min.z,height=geometry.boundingBox.max.z-z0;
            const head=new THREE.Color('#65675a').convertSRGBToLinear();
            const handle=new THREE.Color('#ac895e').convertSRGBToLinear();
            const colors=new Float32Array(position.count*3),color=new THREE.Color();
            for(let v=0;v<position.count;v++) {
              const blend=THREE.MathUtils.smoothstep((position.getZ(v)-z0)/height,0.09,0.17);
              color.copy(head).lerp(handle,blend);color.toArray(colors,v*3);
            }
            geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
            const broomMaterials=Array.isArray(child.material)?child.material:[child.material];
            for(const material of broomMaterials){material.color.setRGB(1,1,1);material.vertexColors=true;material.needsUpdate=true;}
          }
          child.frustumCulled = true;
        }
      });
      if (bodies.size !== 73 || !prop) throw new Error('Robot hierarchy or object is incomplete');
      robots.set(node.userData.sequence,{root:node,bodies,prop,materials:[...materials.values()]});
    });
    if (robots.size !== 3) throw new Error('The three robot motions were not fully imported');
    viewer.dataset.robotPalette='approved-silver-gray-v3';
    viewer.dataset.propPalette='sage-slate-natural-wood-v2';
    viewer.dataset.renderStyle='reference-cycles-combined-atlas';
    viewer.dataset.staticLighting='texture-atlas-rgbm8';
    viewer.dataset.colorManagement='AgX Medium High Contrast / exposure -0.05';
    model.traverse(node => {if (!node.isMesh) return; let p=node; while(p && !p.userData.sequence) p=p.parent; if(!p) staticMeshes.push(node);});
    await Promise.all([initialTracks,displayLutReady]);
    $('load-bar').style.width='95%';
    function transform(node, data, offset0, offset1, t) {
      node.position.set(THREE.MathUtils.lerp(data[offset0],data[offset1],t),THREE.MathUtils.lerp(data[offset0+1],data[offset1+1],t),THREE.MathUtils.lerp(data[offset0+2],data[offset1+2],t));
      q0.set(data[offset0+4],data[offset0+5],data[offset0+6],data[offset0+3]);
      q1.set(data[offset1+4],data[offset1+5],data[offset1+6],data[offset1+3]);
      node.quaternion.copy(q0).slerp(q1,t).normalize();
    }
    function applyFrame() {
      poseDirty=true; dirty=true;
      for(const [id,robot] of robots) {
        if(mode !== 'all' && mode !== id) {robot.root.visible=false;continue;}
        const track=tracks.get(id)[mode==='all'?'montage':'native'];
        const f=Math.min(frame,track.frames-1), a=Math.floor(f), b=Math.min(a+1,track.frames-1), t=f-a;
        const o=a*track.stride, n=b*track.stride, d=track.data;
        const opacity=THREE.MathUtils.lerp(d[o+518],d[n+518],t);
        const endFade=looping?Math.min(1,(total-1-frame)/4.5):1;
        const startFade=hasLooped?Math.min(1,frame/7.5):1;
        const fade=Math.max(0,Math.min(endFade,startFade));
        const smoothFade=fade*fade*(3-2*fade);
        const visibleOpacity=opacity*smoothFade;
        robot.root.visible=visibleOpacity>0.003;
        for(const [body,node] of robot.bodies) transform(node,d,o+(body-1)*7,n+(body-1)*7,t);
        transform(robot.prop,d,o+511,n+511,t);
        for(const m of robot.materials) {
          const transparent=visibleOpacity<0.999;
          if(m.transparent!==transparent) {m.transparent=transparent;m.needsUpdate=true;}
          m.opacity=visibleOpacity; m.depthWrite=!transparent;
        }
      }
      if(Math.abs(frame-lastUiFrame)>=2 || frame<lastUiFrame) { $('timeline').value=Math.floor(frame);$('time').textContent=format(frame);lastUiFrame=frame; }
      viewer.dataset.frame=frame.toFixed(2);viewer.dataset.motion=mode;
    }
    function setPlaying(value) {playing=value;$('play').textContent=playing?'❚❚':'▶';$('play').setAttribute('aria-label',playing?'Pause':'Play');viewer.dataset.playing=String(playing);last=performance.now();}
    let modeRequest=0;
    async function setMode(value) {
      const request=++modeRequest;
      if(value!=='all' && !tracks.get(value).native) {
        $('scene-detail').textContent='Loading motion…';
        try {tracks.get(value).native=await loadTrack(tracks.get(value).info,'native');}
        catch(error){if(request===modeRequest) $('scene-detail').textContent='Motion failed to load. Click to retry.';cache.delete(tracks.get(value).info.native.file);console.warn(error);return;}
      }
      if(request!==modeRequest)return;
      mode=value; frame=0;hasLooped=false;lastUiFrame=-Infinity;
      total=mode==='all'?manifest.montage_frames:tracks.get(mode).native.frames;
      $('timeline').max=total-1;$('duration').textContent=format(total);
      const info=manifest.sequences.find(s=>s.id===mode);
      $('scene-title').textContent=info?info.title:'All three motions';
      $('scene-detail').textContent=info?'Native motion · 30 FPS':'Full scene timeline';
      document.querySelectorAll('[data-motion]').forEach(button=>{const active=button.dataset.motion===mode;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
      resetView();applyFrame();setPlaying(true);
    }
    $('play').onclick=()=>setPlaying(!playing);
    $('timeline').oninput=event=>{frame=Number(event.target.value);hasLooped=false;lastUiFrame=-Infinity;applyFrame();};
    $('speed').onchange=event=>{speed=Number(event.target.value);};
    $('loop').onclick=()=>{looping=!looping;$('loop').classList.toggle('enabled',looping);$('loop').setAttribute('aria-pressed',String(looping));};
    $('room').onclick=()=>{dirty=true;poseDirty=true;roomVisible=!roomVisible;staticMeshes.forEach(mesh=>mesh.visible=roomVisible);$('room').setAttribute('aria-pressed',String(roomVisible));$('room').querySelector('span').textContent=roomVisible?'On':'Off';};
    $('quality').onclick=()=>{
      qualityMode={auto:'high',high:'fast',fast:'auto'}[qualityMode];adaptiveLevel=0;configureQuality();resize();
    };
    $('reset').onclick=resetView;
    $('fullscreen').onclick=async()=>{try {if(document.fullscreenElement) await document.exitFullscreen();else await viewer.requestFullscreen();}catch(e){console.warn(e.message);}};
    document.querySelectorAll('[data-motion]').forEach(button=>button.onclick=()=>setMode(button.dataset.motion));
    document.addEventListener('keydown',event=>{if(event.code==='Space' && !['INPUT','SELECT','BUTTON'].includes(document.activeElement.tagName)){event.preventDefault();setPlaying(!playing);}});
    renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();fail(new Error('WebGL context lost. Please reload the page.'));});
    const visible={value:true};new IntersectionObserver(entries=>{visible.value=entries[0].isIntersecting;last=performance.now();}).observe(viewer);
    viewer.dataset.robotCount=robots.size;viewer.dataset.bodyCount=[...robots.values()].reduce((s,r)=>s+r.bodies.size,0);
    viewer.dataset.ready='true';viewer.dataset.readyMs=performance.now().toFixed(0);ready=true;
    $('loading').style.display='none';
    const requestedMotion=new URLSearchParams(location.search).get('motion');
    await setMode(tracks.has(requestedMotion)?requestedMotion:'all');
    let renderedAt=0,shadowAt=-Infinity,renderCount=0,fpsStart=performance.now(),windowFrames=0,windowStart=0;
    function animate(now) {
      requestAnimationFrame(animate);
      const dt=(now-last)/1000;last=now;
      if(!visible.value || document.hidden)return;
      if(playing && now-renderedAt<1000/30-1) {last-=dt*1000;return;}
      renderedAt=now;
      if(playing) {
        frame+=dt*30*speed;
        if(frame>=total) {if(looping) {frame%=total;hasLooped=true;}else {frame=total-1;setPlaying(false);}}
        applyFrame();
      }
      controls.update();
      if(poseDirty && (now-shadowAt>=1000/(qualityMode==='high'?30:15) || !playing)) {renderer.shadowMap.needsUpdate=true;poseDirty=false;shadowAt=now;}
      if(dirty) {
        if (ambientOcclusion) {
          ambientOcclusion.ssaoMaterial.uniforms.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
          ambientOcclusion.ssaoMaterial.uniforms.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
        }
        composer.render();dirty=false;renderCount++;viewer.dataset.renderCount=String(renderCount);
        if(now-fpsStart>=2000){viewer.dataset.renderFps=(renderCount*1000/(now-fpsStart)).toFixed(1);}
        if(playing){if(!windowStart)windowStart=now;windowFrames++;if(now-windowStart>2500){
          const fps=windowFrames*1000/(now-windowStart);viewer.dataset.recentFps=fps.toFixed(1);
          if(qualityMode==='auto' && fps<22 && adaptiveLevel<2){adaptiveLevel++;configureQuality();resize();}
          windowStart=now;windowFrames=0;
        }}else {windowStart=0;windowFrames=0;}
      }
    }
    requestAnimationFrame(animate);
  } catch(error) {fail(error);}
})();
