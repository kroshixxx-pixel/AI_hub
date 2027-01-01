import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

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
let winter=true, cameraMode=0, speed=0, distance=0, steer=0, throttle=0, braking=false;
const car=new THREE.Group();scene.add(car);
const placeholder=new THREE.Group();car.add(placeholder);
const body=new THREE.Mesh(new THREE.BoxGeometry(2.05,.68,4.55),mats.car);body.position.y=.72;body.castShadow=true;placeholder.add(body);
const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.65,.66,2.05),mats.glass);cabin.position.set(0,1.28,-.15);placeholder.add(cabin);
for(const x of [-1.03,1.03])for(const z of [-1.45,1.45]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.39,.39,.24,16),new THREE.MeshStandardMaterial({color:0x111315,roughness:.9}));wheel.rotation.z=Math.PI/2;wheel.position.set(x,.4,z);wheel.castShadow=true;placeholder.add(wheel);}
car.position.set(0,0,5);

function roadCurve(z){return Math.sin(z*.0042)*15+Math.sin(z*.0013)*8;}
function makeTree(x,z,scale=1){const group=new THREE.Group();group.position.set(x,0,z);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16*scale,.24*scale,2.1*scale,7),mats.trunk);trunk.position.y=1.05*scale;trunk.castShadow=true;group.add(trunk);for(let i=0;i<3;i++){const crown=new THREE.Mesh(new THREE.ConeGeometry((1.05-i*.17)*scale,2.3*scale,7),mats.leaf);crown.position.y=(2.3+i*.55)*scale;crown.castShadow=true;group.add(crown);}return group;}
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
function makeRock(x,z,s){const mesh=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),mats.rock);mesh.position.set(x,s*.55,z);mesh.scale.set(1.5,.9,1);mesh.rotation.y=Math.random()*3;mesh.castShadow=true;return mesh;}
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
  },undefined,err=>{
   console.warn('Hellcat load attempt failed:',candidate.url,err);
   tryLoad(index+1);
  });
 };
 tryLoad(0);
}
loadHellcat();

function setSeason(){winter=!winter;scene.background.set(winter?0x9bb4c2:0x8db8d0);scene.fog.color.copy(scene.background);mats.grass.color.set(0x687d4d);mats.snow.color.set(0xe2e8eb);segments.forEach(g=>{g.children.forEach(o=>{if(o.geometry?.type==='PlaneGeometry'||(o.geometry?.type==='BoxGeometry'&&o.position.y<0)){if(o.material===mats.snow||o.material===mats.grass)o.material=winter?mats.snow:mats.grass;}});});document.querySelector('#season').textContent=winter?'☀ Лето':'❄ Зима';}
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
// Four-wheel vehicle dynamics with separate front/rear tire forces.
// Coordinates: local +X is the car's right side, local +Z is forward.
let lateralOffset=0, yawRate=0, steeringAngle=0, bodyRoll=0, bodyPitch=0;
let longitudinalVelocity=0, lateralVelocity=0;
const wheelbase=2.82, frontAxle=1.25, rearAxle=1.57;
const vehicleMass=1900, yawInertia=3150, cgHeight=.56;
const clamp=THREE.MathUtils.clamp;
const damp=THREE.MathUtils.damp;
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function roadHeading(z){
 const dz=.5;
 return Math.atan((roadCurve(z+dz)-roadCurve(z-dz))/(2*dz));
}
function animate(){
 requestAnimationFrame(animate);
 const dt=Math.min(clock.getDelta(),.025);
 const oldSpeed=Math.hypot(longitudinalVelocity,lateralVelocity);
 const forwardSpeed=Math.max(0,longitudinalVelocity);
 const onRoad=Math.abs(car.position.x-roadCurve(car.position.z))<roadWidth*.5;
 // Tire-road friction: cold packed snow is deliberately much less grippy than dry asphalt.
 const mu=(winter?.69:1.08)*(onRoad?1:.48);
 const gravity=9.81;
 const staticFront=vehicleMass*gravity*rearAxle/wheelbase;
 const staticRear=vehicleMass*gravity*frontAxle/wheelbase;
 // Progressive steering rack: quick at parking speeds, calmer at high speed.
 const speedSteerFactor=1-.58*smoothstep(12,65,forwardSpeed);
 const maxRoadWheelAngle=.49*speedSteerFactor;
 const targetSteer=-steer*maxRoadWheelAngle;
 steeringAngle=damp(steeringAngle,targetSteer,steer?5.8:8.5,dt);
 // Rear-drive engine: strong low/mid-range torque, power-limited at speed.
 const powerWatts=475000;
 const engineForce=throttle?Math.min(15800,powerWatts/Math.max(forwardSpeed,8))*throttle:0;
 const aeroAcceleration=.000235*forwardSpeed*forwardSpeed;
 const rollingAcceleration=forwardSpeed>.05?.095:0;
 // Estimate longitudinal acceleration before transferring axle loads.
 let longitudinalAcceleration=engineForce/vehicleMass-aeroAcceleration-rollingAcceleration;
 let brakeAcceleration=0;
 if(braking&&forwardSpeed>.001){
  brakeAcceleration=Math.min(13.2*mu/1.08,forwardSpeed/Math.max(dt,.001));
  longitudinalAcceleration=-brakeAcceleration;
 }
 // Longitudinal load transfer changes the front/rear grip balance.
 const frontLoad=Math.max(vehicleMass*gravity*.12,staticFront-vehicleMass*longitudinalAcceleration*cgHeight/wheelbase);
 const rearLoad=Math.max(vehicleMass*gravity*.12,staticRear+vehicleMass*longitudinalAcceleration*cgHeight/wheelbase);
 const lowSpeed=Math.max(forwardSpeed,2.5);
 // Slip angles at each axle include yaw velocity at the axle centres.
 const frontSlip=Math.atan2(lateralVelocity+frontAxle*yawRate,lowSpeed)-steeringAngle;
 const rearSlip=Math.atan2(lateralVelocity-rearAxle*yawRate,lowSpeed);
 // Cornering stiffness and a saturating tire curve: forces build progressively, then plateau.
 const frontStiffness=82000*(.72+.28*clamp(frontLoad/(staticFront||1),.5,1.5));
 const rearStiffness=90000*(.72+.28*clamp(rearLoad/(staticRear||1),.5,1.5));
 const tireCurve=(slip,stiffness,load)=>{
  const raw=-stiffness*Math.tan(slip);
  const limit=mu*load;
  return limit*Math.tanh(raw/Math.max(limit,1));
 };
 const tireActivity=smoothstep(1,5,forwardSpeed);
 let frontLateralForce=tireCurve(frontSlip,frontStiffness,frontLoad)*tireActivity;
 let rearLateralForce=tireCurve(rearSlip,rearStiffness,rearLoad)*tireActivity;
 // Rear tires share their friction budget between cornering and engine torque.
 const rearLongitudinalForce=Math.min(engineForce,Math.sqrt(Math.max(0,(mu*rearLoad)**2-rearLateralForce**2)));
 const frontLongitudinalForce=0;
 // Combined tire forces create the actual yaw moment; no scripted steering rotation.
 const yawAcceleration=(frontAxle*frontLateralForce-rearAxle*rearLateralForce)/yawInertia;
 yawRate+=yawAcceleration*dt;
 // Small mechanical damping prevents endless oscillation without erasing a genuine slide.
 yawRate*=Math.exp(-.42*dt);
 // Integrate speed with engine, tire braking, drag and rolling resistance.
 if(braking){
  longitudinalVelocity=Math.max(0,forwardSpeed-brakeAcceleration*dt);
 }else{
  longitudinalVelocity=Math.max(0,forwardSpeed+(rearLongitudinalForce/vehicleMass-aeroAcceleration-rollingAcceleration)*dt);
 }
 // Lateral acceleration follows the sum of axle tire forces.
 const lateralAcceleration=(frontLateralForce+rearLateralForce)/vehicleMass-yawRate*longitudinalVelocity;
 lateralVelocity+=lateralAcceleration*dt;
 // At a standstill, tire forces must not make the car creep sideways.
 if(longitudinalVelocity<.25&&!throttle)lateralVelocity*=Math.exp(-5*dt);
 lateralVelocity=clamp(lateralVelocity,-Math.max(2,forwardSpeed*.72),Math.max(2,forwardSpeed*.72));
 // Integrate the vehicle's world heading and convert body-frame velocity to world coordinates.
 let worldHeading=roadHeading(car.position.z)+car.rotation.y;
 worldHeading+=yawRate*dt;
 const worldVx=longitudinalVelocity*Math.sin(worldHeading)+lateralVelocity*Math.cos(worldHeading);
 const worldVz=longitudinalVelocity*Math.cos(worldHeading)-lateralVelocity*Math.sin(worldHeading);
 const nextZ=car.position.z+worldVz*dt;
 const nextX=car.position.x+worldVx*dt;
 car.position.set(nextX,0,nextZ);
 lateralOffset=nextX-roadCurve(nextZ);
 car.rotation.y=worldHeading-roadHeading(nextZ);
 // Chassis weight transfer: body roll/pitch are damped responses to measured acceleration.
 const lateralG=(frontLateralForce+rearLateralForce)/vehicleMass/gravity;
 const targetRoll=clamp(-lateralG*.105,-.115,.115);
 const targetPitch=clamp(-longitudinalAcceleration*.006,-.075,.075);
 bodyRoll=damp(bodyRoll,targetRoll,4.8,dt);
 bodyPitch=damp(bodyPitch,targetPitch,4.2,dt);
 car.rotation.z=bodyRoll;
 car.rotation.x=bodyPitch;
 const currentSpeed=Math.hypot(longitudinalVelocity,lateralVelocity);
 speed=currentSpeed;
 distance+=currentSpeed*dt/1000;
 // Publish live physics telemetry for repeatable browser-side checks.
 window.__vehiclePhysics={
  model:'four-wheel bicycle dynamics',
  speedKmh:currentSpeed*3.6,
  lateralSpeed:lateralVelocity,
  yawRate,
  steeringAngle,
  frontSlip,rearSlip,
  frontLateralForce,rearLateralForce,
  friction:mu,
  surface:onRoad?'road':'offroad'
 };
 while(segments.length&&segments[0].position.z+segmentLength<car.position.z-25){scene.remove(segments.shift());}
 let farZ=segments.length?segments[segments.length-1].position.z+segmentLength:car.position.z;
 while(farZ+segmentLength<car.position.z+segmentLength*12){createSegment(farZ);farZ+=segmentLength;}
 let targetPos,targetLook;
 if(cameraMode===0){targetPos=new THREE.Vector3(car.position.x,car.position.y+4.4,car.position.z-9.5);targetLook=new THREE.Vector3(car.position.x,1.1,car.position.z+12);}
 else if(cameraMode===1){targetPos=new THREE.Vector3(car.position.x,car.position.y+2.7,car.position.z-5.8);targetLook=new THREE.Vector3(car.position.x,1.2,car.position.z+15);}
 else {targetPos=new THREE.Vector3(car.position.x,car.position.y+1.9,car.position.z+1.3);targetLook=new THREE.Vector3(car.position.x,1.5,car.position.z+25);}
 camera.position.lerp(targetPos,1-Math.exp(-4*dt));camera.lookAt(targetLook);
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
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));});