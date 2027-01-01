import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { initTraffic } from './traffic.js?v=traffic-crash-city-v3';

const canvas=document.querySelector('#scene');
// Never let the loading badge depend on WebGL rendering or external model downloads.
const loadingOverlay=document.querySelector('#loading');
const loadingWatchdog=setTimeout(()=>{loadingOverlay.style.display='none';},5000);
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x9bb4c2);
scene.fog=new THREE.Fog(0x9bb4c2,65,260);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,600);
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.05;

scene.add(new THREE.HemisphereLight(0xdcecff,0x59634a,2.0));
const sun=new THREE.DirectionalLight(0xffedcf,2.2);sun.position.set(-35,55,20);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun);

function makeSnowTexture(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#d9e2e7';ctx.fillRect(0,0,512,512);
 const image=ctx.getImageData(0,0,512,512),data=image.data;
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){
  const i=(y*512+x)*4;
  const n=(Math.random()-.5)*23+Math.sin(x*.035+y*.018)*3+Math.sin(y*.052-x*.014)*2;
  data[i]=Math.max(0,Math.min(255,218+n));
  data[i+1]=Math.max(0,Math.min(255,229+n));
  data[i+2]=Math.max(0,Math.min(255,235+n));
  data[i+3]=255;
 }
 ctx.putImageData(image,0,0);
 for(let i=0;i<1050;i++){
  const x=Math.random()*512,y=Math.random()*512,r=.4+Math.random()*2.2;
  ctx.fillStyle=Math.random()>.5?'rgba(255,255,255,.22)':'rgba(111,137,151,.12)';
  ctx.beginPath();ctx.ellipse(x,y,r*1.8,r,Math.random()*Math.PI,0,Math.PI*2);ctx.fill();
 }
 for(let i=0;i<34;i++){
  const x=Math.random()*512,y=Math.random()*512;
  const g=ctx.createRadialGradient(x,y,2,x,y,18+Math.random()*30);
  g.addColorStop(0,'rgba(118,145,158,.12)');g.addColorStop(1,'rgba(118,145,158,0)');
  ctx.fillStyle=g;ctx.fillRect(x-55,y-55,110,110);
 }
 const texture=new THREE.CanvasTexture(canvas);
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.repeat.set(7,4);texture.colorSpace=THREE.SRGBColorSpace;
 texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
 return texture;
}
const snowTexture=makeSnowTexture();
const mats={
 road:new THREE.MeshStandardMaterial({color:0x303438,roughness:.96}),
 line:new THREE.MeshStandardMaterial({color:0xe6e1ca,roughness:.8}),
 grass:new THREE.MeshStandardMaterial({color:0x687d4d,roughness:1}),
 snow:new THREE.MeshStandardMaterial({color:0xffffff,map:snowTexture,roughness:1}),
 trunk:new THREE.MeshStandardMaterial({color:0x51402c}),
 leaf:new THREE.MeshStandardMaterial({color:0x31543a,roughness:1}),
 rock:new THREE.MeshStandardMaterial({color:0x777d7d,roughness:1}),
 car:new THREE.MeshStandardMaterial({color:0x9e1720,metalness:.72,roughness:.28}),
 glass:new THREE.MeshStandardMaterial({color:0x172b32,metalness:.25,roughness:.15})
};
const snowDriftMaterials=[0xdce6eb,0xe8eef1,0xcbd9e0].map(color=>new THREE.MeshStandardMaterial({color,roughness:1}));
const roadWidth=10, segmentLength=34, segments=[];
window.__roadSegments=segments;
let winter=true, cameraMode=0, speed=0, distance=0, steer=0, throttle=0, braking=false;
const car=new THREE.Group();scene.add(car);
const placeholder=new THREE.Group();car.add(placeholder);
const body=new THREE.Mesh(new THREE.BoxGeometry(2.05,.68,4.55),mats.car);body.position.y=.72;body.castShadow=true;placeholder.add(body);
const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.65,.66,2.05),mats.glass);cabin.position.set(0,1.28,-.15);placeholder.add(cabin);
for(const x of [-1.03,1.03])for(const z of [-1.45,1.45]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.39,.39,.24,16),new THREE.MeshStandardMaterial({color:0x111315,roughness:.9}));wheel.rotation.z=Math.PI/2;wheel.position.set(x,.4,z);wheel.castShadow=true;placeholder.add(wheel);}
car.position.set(roadCurve(5)-2.25,0,5);

function roadCurve(z){return Math.sin(z*.0042)*15+Math.sin(z*.0013)*8;}
function makeTree(x,z,scale=1){
 const group=new THREE.Group();group.name='roadsideTree';group.userData.roadsideNature=true;group.position.set(x,0,z);
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.13*scale,.25*scale,2.7*scale,9),mats.trunk);
 trunk.position.y=1.35*scale;trunk.castShadow=true;group.add(trunk);
 const branchMat=mats.trunk;
 for(let i=0;i<4;i++){
  const branch=new THREE.Mesh(new THREE.CylinderGeometry(.035*scale,.085*scale,1.05*scale,6),branchMat);
  branch.position.set((i%2?1:-1)*.42*scale,(1.65+i*.22)*scale,((i%3)-1)*.18*scale);
  branch.rotation.z=(i%2?-.72:.72);branch.rotation.x=(i%3-1)*.24;branch.castShadow=true;group.add(branch);
 }
 // Shared broadleaf crown geometry with softly irregular surfaces; no stacked cone silhouettes.
 const crownGeometry=new THREE.SphereGeometry(1,12,9);
 const pos=crownGeometry.attributes.position;
 for(let i=0;i<pos.count;i++){
  const px=pos.getX(i),py=pos.getY(i),pz=pos.getZ(i);
  const n=1+Math.sin(px*8+pz*5)*.075+Math.cos(py*9-pz*4)*.055;
  pos.setXYZ(i,px*n,py*n,pz*n);
 }
 crownGeometry.computeVertexNormals();
 const clusters=[
  [0,3.15,0,1.02,.98,.96],
  [-.62,2.85,.08,.72,.76,.74],
  [.58,2.92,-.12,.76,.8,.78],
  [.08,3.72,.18,.78,.72,.82],
  [-.28,3.42,-.58,.64,.72,.68],
  [.48,3.38,.48,.66,.7,.7]
 ];
 for(const [cx,cy,cz,sx,sy,sz] of clusters){
  const crown=new THREE.Mesh(crownGeometry,mats.leaf);
  crown.position.set(cx*scale,cy*scale,cz*scale);
  crown.scale.set(sx*scale,sy*scale,sz*scale);
  crown.castShadow=true;crown.receiveShadow=true;group.add(crown);
 }
 return group;
}
let snowBankTemplate=null;
let snowBankInstanceCount=0;
window.__snowbankDebug={status:'loading',source:'snowbank-v2-lod0.glb',meshCount:0,instanceCount:0,error:null};
const snowBankLoader=new GLTFLoader();
// The supplied GLB requires both meshopt geometry decoding and KTX2/Basis texture transcoding.
snowBankLoader.setMeshoptDecoder(MeshoptDecoder);
const snowBankKTX2Loader=new KTX2Loader();
snowBankKTX2Loader.setTranscoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/basis/');
snowBankKTX2Loader.detectSupport(renderer);
snowBankLoader.setKTX2Loader(snowBankKTX2Loader);
snowBankLoader.load('./snowbank-v2-lod0.glb',gltf=>{
 snowBankTemplate=gltf.scene;
 snowBankTemplate.updateMatrixWorld(true);
 let meshCount=0;
 snowBankTemplate.traverse(node=>{if(node.isMesh)meshCount++;});
 if(!meshCount)throw new Error('The imported snowbank GLB contains no mesh objects.');
 window.__snowbankDebug={status:'loaded',source:'snowbank-v2-lod0.glb',meshCount,instanceCount:0,error:null};
 // Segments created before the asynchronous GLB load also receive the real imported model.
 segments.forEach(segment=>{for(const side of [-1,1])addSnowBankModel(segment,segment.position.z,side);});
 console.info('Imported snowbank GLB loaded:',meshCount,'mesh(es); instances:',snowBankInstanceCount);
 },undefined,error=>{
 window.__snowbankDebug={status:'error',source:'snowbank-v2-lod0.glb',meshCount:0,instanceCount:snowBankInstanceCount,error:String(error)};
 console.error('Snowbank GLB failed to load:',error);
});
function addSnowBankModel(group,segmentZ,side){
 if(!snowBankTemplate||!winter)return;
 const bankName='importedSnowBank'+(side<0?'Left':'Right');
 if(group.getObjectByName(bankName))return;
 const bank=new THREE.Group();
 bank.name=bankName;
 // Build a continuous roadside berm from overlapping copies of the supplied GLB.
 // Five evenly spaced centres per 34 m road segment keep the pattern continuous across segment boundaries.
 const bankSpacing=segmentLength/5;
 const bankCount=5;
 for(let i=0;i<bankCount;i++){
  const model=snowBankTemplate.clone(true);
  model.position.set(0,0,0);
  model.rotation.set(0,0,0);
  model.scale.setScalar(1);
  model.updateMatrixWorld(true);
  let bounds=new THREE.Box3().setFromObject(model);
  let size=bounds.getSize(new THREE.Vector3());
  const rotateToRoad=size.x>size.z;
  const targetZ=bankSpacing*(i+0.5);
  // Orient each overlapping section to the local road tangent.
  const roadAngle=Math.atan(roadCurve(segmentZ+targetZ+0.5)-roadCurve(segmentZ+targetZ-0.5));
  model.rotation.y=(rotateToRoad?Math.PI/2:0)+roadAngle;
  model.updateMatrixWorld(true);
  bounds=new THREE.Box3().setFromObject(model);
  size=bounds.getSize(new THREE.Vector3());
  // Preserve the GLB proportions: its 8 m length overlaps the next section by about 1.2 m.
  const scale=8.0/Math.max(size.x,size.z,.001);
  model.scale.setScalar(scale);
  const center=bounds.getCenter(new THREE.Vector3());
  const lateral=side*6.35;
  const targetX=roadCurve(segmentZ+targetZ)-roadCurve(segmentZ)+lateral*Math.cos(roadAngle);
  const alignedZ=targetZ-lateral*Math.sin(roadAngle);
  // Sink the base beneath the roadside snow so the berm joins the terrain.
  model.position.set(targetX-center.x*scale,-bounds.min.y*scale-0.38,alignedZ-center.z*scale);
  model.userData.importedSnowbank=true;
  model.traverse(node=>{
   if(node.isMesh){
    node.castShadow=true;
    node.receiveShadow=true;
    if(node.material){
     const materials=Array.isArray(node.material)?node.material:[node.material];
     materials.forEach(material=>{material.side=THREE.DoubleSide;material.needsUpdate=true;});
    }
   }
  });
  bank.add(model);
 }
 group.add(bank);
 snowBankInstanceCount+=5;
 window.__snowbankDebug.instanceCount=snowBankInstanceCount;
}
function makeSnowClump(x,z,scale=1){
 const geometry=new THREE.SphereGeometry(1,12,9);
 const p=geometry.attributes.position;
 for(let i=0;i<p.count;i++){
  const vx=p.getX(i),vy=p.getY(i),vz=p.getZ(i);
  const noise=1+Math.sin(vx*8+vz*5)*.075+Math.cos(vz*11-vy*4)*.055+(Math.random()-.5)*.045;
  p.setXYZ(i,vx*noise,vy*(1+Math.sin(vx*5+vz*7)*.09),vz*noise);
 }
 geometry.computeVertexNormals();
 const material=snowDriftMaterials[Math.floor(Math.random()*snowDriftMaterials.length)];
 const mesh=new THREE.Mesh(geometry,material);
 mesh.position.set(x,.12,z);
 mesh.scale.set((1.7+Math.random()*1.5)*scale,(.85+Math.random()*.75)*scale,(1.8+Math.random()*1.8)*scale);
 mesh.rotation.y=Math.random()*Math.PI;
 mesh.castShadow=true;mesh.receiveShadow=true;
 return mesh;
}
function makeRock(x,z,s){const mesh=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),mats.rock);mesh.name='roadsideRock';mesh.userData.roadsideNature=true;mesh.position.set(x,s*.55,z);mesh.scale.set(1.5,.9,1);mesh.rotation.y=Math.random()*3;mesh.castShadow=true;return mesh;}
function makeRibbon(group,segmentZ,start,length,width,y,material,lateral=0,steps=Math.max(2,Math.ceil(length/2))){
 const positions=[],uvs=[],indices=[];
 const base=roadCurve(segmentZ);
 for(let i=0;i<=steps;i++){
  const z=start+length*i/steps;
  const center=roadCurve(segmentZ+z)-base+lateral;
  positions.push(center-width/2,y,z,center+width/2,y,z);
  uvs.push(0,z/8,1,z/8);
  if(i<steps){const n=i*2;indices.push(n,n+2,n+1,n+1,n+2,n+3);}
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;group.add(mesh);return mesh;
}
function createSegment(z){
 const group=new THREE.Group();group.position.set(roadCurve(z),0,z);
 makeRibbon(group,z,0,segmentLength,110,-.16,winter?mats.snow:mats.grass,0,18);
 makeRibbon(group,z,0,segmentLength,13.2,-.045,mats.rock,0,18);
 makeRibbon(group,z,0,segmentLength,roadWidth,.015,mats.road,0,18);
 for(const side of [-1,1]){
  makeRibbon(group,z,0,segmentLength,.14,.032,mats.line,side*(roadWidth/2-.28),18);
  for(let i=0;i<4;i++){
   const zz=segmentLength*(i+.3)/4;
   const x=side*(12+Math.random()*15);
   group.add(Math.random()>.25?makeTree(x,zz,0.75+Math.random()*.8):makeRock(x,zz,1+Math.random()*2));
  }
  if(winter){
   // The imported GLB is placed once it has loaded; there is no procedural substitute.
   addSnowBankModel(group,z,side);
  } }
 // Dashed center line follows the same curve as the asphalt.
 for(let zz=1;zz<segmentLength;zz+=12){
  makeRibbon(group,z,zz,5,.11,.027,mats.line,0,3);
 }
 scene.add(group);segments.push(group);
}
for(let i=0;i<12;i++)createSegment(i*segmentLength);
function loadHellcat(){
 const file='Resources/Vehicles/FINAL_MODEL_Hellcat15.fbx';
 const candidates=[
  {url:'./Assets/'+file,base:'./Assets/Resources/Vehicles/'},
  {url:'../Assets/'+file,base:'../Assets/Resources/Vehicles/'}
 ];
 const loading=document.querySelector('#loading');
 const tryLoad=(index)=>{
  if(index>=candidates.length){
   console.error('Hellcat FBX could not be loaded from either expected project location.');
   return;
  }
  const candidate=candidates[index];
  const loader=new FBXLoader();
  loader.setResourcePath(candidate.base+'Textures/');
  loader.load(candidate.url,obj=>{
   const box=new THREE.Box3().setFromObject(obj);
   const size=box.getSize(new THREE.Vector3());
   const center=box.getCenter(new THREE.Vector3());
   const scale=4.7/Math.max(size.x,size.z);
   obj.scale.setScalar(scale);
   obj.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
   obj.traverse(n=>{
    if(n.isMesh){
     n.castShadow=true;
     n.receiveShadow=true;
     if(n.material){
      const materials=Array.isArray(n.material)?n.material:[n.material];
      materials.forEach(m=>{if(m.map)m.map.colorSpace=THREE.SRGBColorSpace;});
     }
    }
   });
   placeholder.visible=false;
   document.querySelector('#loading').textContent='Dodge Challenger Hellcat загружен';
   car.add(obj);
   window.__hellcatModel=obj;
  },undefined,err=>{
   console.warn('Hellcat load attempt failed:',candidate.url,err);
   tryLoad(index+1);
  });
 };
 tryLoad(0);
}
loadHellcat();

function setSeason(){winter=!winter;scene.background.set(winter?0x9bb4c2:0x8db8d0);scene.fog.color.copy(scene.background);mats.grass.color.set(0x687d4d);mats.snow.color.set(0xe2e8eb);segments.forEach(segment=>{segment.children.forEach(o=>{if(o.material===mats.snow||o.material===mats.grass)o.material=winter?mats.snow:mats.grass;});for(const side of [-1,1]){const name='importedSnowBank'+(side<0?'Left':'Right');const existing=segment.getObjectByName(name);if(winter){if(snowBankTemplate&&!existing)addSnowBankModel(segment,segment.position.z,side);}else if(existing){segment.remove(existing);snowBankInstanceCount=Math.max(0,snowBankInstanceCount-5);window.__snowbankDebug.instanceCount=snowBankInstanceCount;}}});document.querySelector('#season').textContent=winter?'☀ Лето':'❄ Зима';}
document.querySelector('#season').addEventListener('click',setSeason);
document.querySelector('#camera').addEventListener('click',()=>{cameraMode=(cameraMode+1)%3;document.querySelector('#camera').textContent=['Камера: сзади','Камера: близко','Камера: капот'][cameraMode];});
function bindHold(id,down,up){const el=document.getElementById(id);const start=e=>{e.preventDefault();down();el.classList.add('pressed');};const end=e=>{e.preventDefault();up();el.classList.remove('pressed');};el.addEventListener('pointerdown',start);['pointerup','pointercancel','pointerleave'].forEach(ev=>el.addEventListener(ev,end));}
bindHold('left',()=>steer=1,()=>{if(steer>0)steer=0;});
bindHold('right',()=>steer=-1,()=>{if(steer<0)steer=0;});
bindHold('gas',()=>throttle=1,()=>throttle=0);
bindHold('brake',()=>braking=true,()=>braking=false);
addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='a')steer=1;if(e.key==='ArrowRight'||e.key==='d')steer=-1;if(e.key==='ArrowUp'||e.key==='w')throttle=1;if(e.key==='ArrowDown'||e.key==='s')braking=true;});
addEventListener('keyup',e=>{if(['ArrowLeft','a','ArrowRight','d'].includes(e.key))steer=0;if(['ArrowUp','w'].includes(e.key))throttle=0;if(['ArrowDown','s'].includes(e.key))braking=false;});

const clock=new THREE.Clock();
let firstFrameRendered=false;
// Highway-focused vehicle dynamics: two axle tire forces, load transfer,
// aerodynamic stability and a speed-sensitive steering rack.
let lateralOffset=0, yawRate=0, steeringAngle=0, bodyRoll=0, bodyPitch=0;
let longitudinalVelocity=0, lateralVelocity=0;
let filteredFrontSlip=0, filteredRearSlip=0;
const wheelbase=2.82;
const frontAxle=1.22;
const rearAxle=wheelbase-frontAxle;
const vehicleMass=1900;
const yawInertia=3250;
const centerOfMassHeight=.52;
const gravity=9.81;
const clamp=THREE.MathUtils.clamp;
const damp=THREE.MathUtils.damp;
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function roadHeading(z){
 const dz=.5;
 return Math.atan((roadCurve(z+dz)-roadCurve(z-dz))/(2*dz));
}
function animate(){
 requestAnimationFrame(animate);
 const frameDt=window.__gamePaused?0:Math.min(clock.getDelta(),.04);
 const steps=Math.max(1,Math.ceil(frameDt/(1/120)));
 const dt=frameDt/steps;
 let longitudinalAcceleration=0;
 let lateralAcceleration=0;
 let surfaceGrip=1;
 for(let step=0;step<steps;step++){
  const vx=longitudinalVelocity;
  const roadOffsetBeforeStep=car.position.x-roadCurve(car.position.z);
  const shoulderBlend=smoothstep(3.65,5.05,Math.abs(roadOffsetBeforeStep));
  // Grip falls progressively on the snowy shoulder instead of switching abruptly.
  surfaceGrip=THREE.MathUtils.lerp(1.04,.43,shoulderBlend);
  const speed=Math.max(vx,.25);

  // A real road-car drag curve: rolling resistance is small and nearly constant;
  // aerodynamic drag rises with speed squared. This allows genuine 60–300 km/h use.
  const driveFade=1-.48*smoothstep(45,83,speed);
  const driveAcceleration=throttle?7.8*driveFade*throttle:0;
  const brakeAcceleration=braking?13.2:0;
  const rollingDrag=.16;
  const aerodynamicDrag=.00055*vx*vx;
  longitudinalAcceleration=driveAcceleration-brakeAcceleration-rollingDrag-aerodynamicDrag;
  longitudinalVelocity=clamp(vx+longitudinalAcceleration*dt,0,83.3);

  // The steering rack progressively reduces road-wheel angle with speed.
  // At highway speeds full digital input cannot demand a low-speed parking lock.
  const maxSteeringAngle=.052+.438*Math.exp(-speed/15.0);
  steeringAngle=damp(steeringAngle,-steer*maxSteeringAngle,steer?8.0:6.2,dt);

  if(speed>1.0){
   const downforce=.13*speed*speed;
   const totalNormalLoad=vehicleMass*gravity+downforce;
   const frontStaticShare=.535;
   const frontLoad=clamp(totalNormalLoad*frontStaticShare
      -vehicleMass*longitudinalAcceleration*centerOfMassHeight/wheelbase
      -downforce*.035,
      totalNormalLoad*.30,totalNormalLoad*.72);
   const rearLoad=Math.max(totalNormalLoad-frontLoad,totalNormalLoad*.28);

   // Longitudinal tire use is split by axle (rear drive, front-biased braking),
   // leaving the correct part of the friction circle available for cornering.
   const frontLongUse=braking?brakeAcceleration*.62:0;
   const rearLongUse=driveAcceleration+(braking?brakeAcceleration*.38:0);
   const frontFriction=Math.sqrt(Math.max(.12,1-Math.pow(frontLongUse/(surfaceGrip*gravity),2)));
   const rearFriction=Math.sqrt(Math.max(.12,1-Math.pow(rearLongUse/(surfaceGrip*gravity),2)));
   const frontLimit=frontLoad*surfaceGrip*frontFriction;
   const rearLimit=rearLoad*surfaceGrip*rearFriction;

   const frontSlip=Math.atan2(lateralVelocity+frontAxle*yawRate,speed)-steeringAngle;
   const rearSlip=Math.atan2(lateralVelocity-rearAxle*yawRate,speed);
   // Tire relaxation length prevents instantaneous force spikes when changing lanes.
   const tireResponse=speed/3.8;
   filteredFrontSlip=damp(filteredFrontSlip,frontSlip,tireResponse,dt);
   filteredRearSlip=damp(filteredRearSlip,rearSlip,tireResponse,dt);
   const frontStiffness=82000*(frontLoad/(vehicleMass*gravity*.535));
   const rearStiffness=93000*(rearLoad/(vehicleMass*gravity*.465));
   let frontForce=-frontLimit*Math.tanh(frontStiffness*filteredFrontSlip/Math.max(frontLimit,1));
   let rearForce=-rearLimit*Math.tanh(rearStiffness*filteredRearSlip/Math.max(rearLimit,1));

   // Mild load sensitivity and yaw damping keep fast lane changes composed,
   // without pinning the car to its heading or manufacturing a drift.
   const loadSensitivity=1-.035*Math.min(Math.abs(lateralAcceleration)/gravity,1.5);
   frontForce*=loadSensitivity;
   rearForce*=loadSensitivity;
   lateralAcceleration=(frontForce+rearForce)/vehicleMass;
   const yawAcceleration=(frontAxle*frontForce-rearAxle*rearForce)/yawInertia
      -yawRate*(.025+.0009*speed);
   lateralVelocity+=(lateralAcceleration-speed*yawRate)*dt;
   yawRate+=yawAcceleration*dt;
   // The road edge behaves like a soft snow berm: it resists leaving the asphalt
   // and damps lateral velocity without steering the car back to lane centre.
   const shoulderExcess=Math.max(0,Math.abs(roadOffsetBeforeStep)-3.72);
   if(shoulderExcess>0){
    const shoulderAcceleration=-Math.sign(roadOffsetBeforeStep)*Math.min(17,shoulderExcess*15)-lateralVelocity*1.8;
    lateralVelocity+=shoulderAcceleration*dt;
    lateralAcceleration+=shoulderAcceleration;
   }
   lateralVelocity=clamp(lateralVelocity,-speed*.085,speed*.085);
   yawRate=clamp(yawRate,-.95,.95);
  }else{
   lateralVelocity=damp(lateralVelocity,0,5.5,dt);
   yawRate=damp(yawRate,0,5.5,dt);
   filteredFrontSlip=damp(filteredFrontSlip,0,8,dt);
   filteredRearSlip=damp(filteredRearSlip,0,8,dt);
   lateralAcceleration=0;
  }

  const oldZ=car.position.z;
  const heading=roadHeading(oldZ)+car.rotation.y;
  car.position.x+=(longitudinalVelocity*Math.sin(heading)+lateralVelocity*Math.cos(heading))*dt;
  car.position.z+=(longitudinalVelocity*Math.cos(heading)-lateralVelocity*Math.sin(heading))*dt;
  // Keep the whole vehicle on the drivable shoulder envelope. The snowbank is
  // scenery, not an invisible runway; crossing its inner edge costs speed.
  const roadOffsetAfterStep=car.position.x-roadCurve(car.position.z);
  const safeCenterOffset=3.95;
  if(Math.abs(roadOffsetAfterStep)>safeCenterOffset){
   car.position.x=roadCurve(car.position.z)+Math.sign(roadOffsetAfterStep)*safeCenterOffset;
   lateralVelocity*=.18;
   yawRate*=.72;
   longitudinalVelocity*=.985;
  }
  const newRoadHeading=roadHeading(car.position.z);
  car.rotation.y+=yawRate*dt-(newRoadHeading-roadHeading(oldZ));
 }
 lateralOffset=car.position.x-roadCurve(car.position.z);
 bodyRoll=damp(bodyRoll,clamp(-lateralAcceleration*.0045,-.035,.035),5.2,frameDt);
 bodyPitch=damp(bodyPitch,clamp(-longitudinalAcceleration*.0025,-.025,.030),5.8,frameDt);
 car.rotation.z=bodyRoll;
 car.rotation.x=bodyPitch;
 const currentSpeed=longitudinalVelocity;
 speed=currentSpeed;
 distance+=currentSpeed*frameDt/1000;
 window.__vehiclePhysics={
  model:'highway two-axle tire dynamics + aero downforce',
  speedKmh:currentSpeed*3.6,
  lateralSpeed:lateralVelocity,
  yawRate,
  steeringAngle,
  lateralAcceleration,
  frontSlip:filteredFrontSlip,
  rearSlip:filteredRearSlip,
  friction:surfaceGrip,
  roadOffset:lateralOffset,
  roadHalfWidth:roadWidth*.5,
  surface:Math.abs(lateralOffset)<roadWidth*.5?'road':'offroad'
 };
 while(segments.length&&segments[0].position.z+segmentLength<car.position.z-25){scene.remove(segments.shift());}
 let farZ=segments.length?segments[segments.length-1].position.z+segmentLength:car.position.z;
 while(farZ+segmentLength<car.position.z+segmentLength*12){createSegment(farZ);farZ+=segmentLength;}
 const worldHeading=roadHeading(car.position.z)+car.rotation.y;
 const forwardX=Math.sin(worldHeading),forwardZ=Math.cos(worldHeading);
 let targetPos,targetLook;
 if(cameraMode===0){
  const followDistance=9.8+Math.min(currentSpeed*.035,2.2);
  targetPos=new THREE.Vector3(car.position.x-forwardX*followDistance,Math.max(3.6,car.position.y+4.5),car.position.z-forwardZ*followDistance);
  targetLook=new THREE.Vector3(car.position.x+forwardX*(13+currentSpeed*.08),1.05,car.position.z+forwardZ*(13+currentSpeed*.08));
 }else if(cameraMode===1){
  targetPos=new THREE.Vector3(car.position.x-forwardX*5.8,Math.max(2.5,car.position.y+2.8),car.position.z-forwardZ*5.8);
  targetLook=new THREE.Vector3(car.position.x+forwardX*15,1.15,car.position.z+forwardZ*15);
 }else{
  targetPos=new THREE.Vector3(car.position.x+forwardX*1.35,Math.max(1.65,car.position.y+1.9),car.position.z+forwardZ*1.35);
  targetLook=new THREE.Vector3(car.position.x+forwardX*28,1.35,car.position.z+forwardZ*28);
 }
 const cameraFollowRate=currentSpeed>35?12:8.5;
 camera.position.lerp(targetPos,1-Math.exp(-cameraFollowRate*frameDt));
 // Prevent a low camera from clipping through the asphalt at the edge of a crest.
 camera.position.y=Math.max(camera.position.y,1.25);
 camera.lookAt(targetLook);
 window.__cameraDebug={x:camera.position.x,y:camera.position.y,z:camera.position.z,heading:worldHeading,mode:cameraMode};
 document.querySelector('#speed').textContent=Math.round(currentSpeed*3.6);document.querySelector('#distance').textContent=distance.toFixed(1)+' km';
 renderer.render(scene,camera);
 if(snowBankTemplate){
  camera.updateMatrixWorld(true);
  const viewProjection=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const frustum=new THREE.Frustum().setFromProjectionMatrix(viewProjection);
  let visibleModelCount=0,sampleBounds=null;
  for(const segment of segments){
   for(const side of [-1,1]){
    const bank=segment.getObjectByName('importedSnowBank'+(side<0?'Left':'Right'));
    if(!bank)continue;
    bank.traverse(node=>{
     if(node.userData.importedSnowbank){
      const bounds=new THREE.Box3().setFromObject(node);
      if(frustum.intersectsBox(bounds))visibleModelCount++;
      if(!sampleBounds){const size=bounds.getSize(new THREE.Vector3());sampleBounds={min:bounds.min.toArray(),max:bounds.max.toArray(),size:size.toArray()};}
     }
    });
   }
  }
  window.__snowbankDebug.visibleModelCount=visibleModelCount;
  window.__snowbankDebug.sampleBounds=sampleBounds;
 }
 if(!firstFrameRendered){
  firstFrameRendered=true;
  const loading=document.querySelector('#loading');
  loading.textContent='Трасса готова';
  clearTimeout(loadingWatchdog);
  setTimeout(()=>{loading.style.display='none';},650);
 }
}
animate();
initTraffic({scene,player:car,getSpeed:()=>longitudinalVelocity,roadCurve,roadWidth,onImpact:(impact)=>{longitudinalVelocity*=Math.max(.12,1-impact/100);yawRate+=Math.sign(Math.random()-.5)*Math.min(.7,impact/120);}});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));});