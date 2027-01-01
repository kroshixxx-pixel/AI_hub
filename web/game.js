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
bindHold('handbrake',()=>handbrake=true,()=>handbrake=false);
addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='a')steer=1;if(e.key==='ArrowRight'||e.key==='d')steer=-1;if(e.key==='ArrowUp'||e.key==='w')throttle=1;if(e.key==='ArrowDown'||e.key==='s')braking=true;if(e.code==='Space')handbrake=true;});
addEventListener('keyup',e=>{if(['ArrowLeft','a','ArrowRight','d'].includes(e.key))steer=0;if(['ArrowUp','w'].includes(e.key))throttle=0;if(['ArrowDown','s'].includes(e.key))braking=false;if(e.code==='Space')handbrake=false;});

const clock=new THREE.Clock();
let firstFrameRendered=false;
// Vehicle dynamics: individual front/rear axle forces, nonlinear tire response,
// RWD drivetrain, automatic gearbox, load transfer and combined tire grip.
let lateralOffset=0, yawRate=0, steeringAngle=0, bodyRoll=0, bodyPitch=0;
let longitudinalVelocity=0, lateralVelocity=0;
let engineRPM=950, currentGear=1, shiftTimer=0, handbrake=false;
const wheelbase=2.82, frontAxle=1.25, rearAxle=1.57;
const vehicleMass=1900, yawInertia=3150, cgHeight=.56;
const wheelRadius=.365, finalDrive=3.09, drivetrainEfficiency=.86;
const gearRatios=[3.59,2.19,1.41,1.00,.83,.69,.58];
const clamp=THREE.MathUtils.clamp;
const damp=THREE.MathUtils.damp;
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function roadHeading(z){
 const dz=.5;
 return Math.atan((roadCurve(z+dz)-roadCurve(z-dz))/(2*dz));
}
function engineTorque(rpm){
 const x=clamp(rpm,900,6500);
 // Broad supercharged V8 torque plateau, tapering towards the rev limiter.
 return 650+225*Math.exp(-(((x-3900)/1750)**2))-Math.max(0,x-5400)*.12;
}
function tireForce(slip,stiffness,load,mu){
 // Smooth Pacejka-style curve: linear near centre, progressively saturating at the limit.
 const peak=Math.max(1,mu*load);
 const B=stiffness/(1.30*peak);
 const x=B*slip;
 const shaped=Math.sin(1.30*Math.atan(x-.08*(x-Math.atan(x))));
 return -peak*shaped;
}
function limitCombined(fx,fy,load,mu){
 const limit=Math.max(1,mu*load);
 const magnitude=Math.hypot(fx,fy);
 if(magnitude>limit){const scale=limit/magnitude;return [fx*scale,fy*scale];}
 return [fx,fy];
}
function animate(){
 requestAnimationFrame(animate);
 const frameDt=Math.min(clock.getDelta(),.04);
 const steps=Math.max(1,Math.ceil(frameDt/(1/120)));
 const dt=frameDt/steps;
 let longitudinalAcceleration=0, frontLateralForce=0, rearLateralForce=0;
 let frontSlip=0,rearSlip=0,mu=1,onRoad=true;
 for(let step=0;step<steps;step++){
  const forwardSpeed=Math.max(0,longitudinalVelocity);
  onRoad=Math.abs(car.position.x-roadCurve(car.position.z))<roadWidth*.5;
  // Winter road is grippy enough for fast driving, while snow shoulders are much looser.
  mu=(winter?.91:1.12)*(onRoad?1:.48);
  const gravity=9.81;
  const staticFront=vehicleMass*gravity*rearAxle/wheelbase;
  const staticRear=vehicleMass*gravity*frontAxle/wheelbase;
  const speedSteerFactor=1-.53*smoothstep(18,72,forwardSpeed);
  const maxRoadWheelAngle=.535*speedSteerFactor;
  steeringAngle=damp(steeringAngle,-steer*maxRoadWheelAngle,steer?7.5:10,dt);
  // Automatic 7-speed gearbox with a short torque interruption on upshifts.
  const ratio=gearRatios[currentGear-1];
  const wheelRPM=forwardSpeed/wheelRadius*60/(2*Math.PI);
  const coupledRPM=wheelRPM*ratio*finalDrive;
  engineRPM=damp(engineRPM,Math.max(900,coupledRPM),4.5,dt);
  shiftTimer=Math.max(0,shiftTimer-dt);
  if(shiftTimer===0&&engineRPM>6250&&currentGear<gearRatios.length){
   currentGear++;shiftTimer=.19;engineRPM=4700;
  }else if(shiftTimer===0&&engineRPM<2350&&currentGear>1&&throttle<.2){
   currentGear--;shiftTimer=.14;engineRPM= Math.max(1800,coupledRPM);
  }
  const activeRatio=gearRatios[currentGear-1];
  const torque=engineTorque(engineRPM);
  const wheelForce=torque*activeRatio*finalDrive*drivetrainEfficiency/wheelRadius;
  const powerLimit=525000/Math.max(forwardSpeed,5);
  const requestedDrive=throttle?Math.min(wheelForce,powerLimit)*throttle:0;
  const aeroForce=.5*1.225*0.36*2.25*forwardSpeed*forwardSpeed;
  const rollingForce=forwardSpeed>.1?vehicleMass*.012*gravity:0;
  const brakeDemand=braking?vehicleMass*9.8*(winter?.92:1):0;
  const handbrakeDemand=handbrake?vehicleMass*gravity*1.35:0;
  // Dynamic axle loads from acceleration/braking.
  const preliminaryAx=(requestedDrive-brakeDemand-aeroForce-rollingForce)/vehicleMass;
  const frontLoad=Math.max(vehicleMass*gravity*.1,staticFront-vehicleMass*preliminaryAx*cgHeight/wheelbase);
  const rearLoad=Math.max(vehicleMass*gravity*.1,staticRear+vehicleMass*preliminaryAx*cgHeight/wheelbase);
  const vx=Math.max(forwardSpeed,1.2);
  frontSlip=Math.atan2(lateralVelocity+frontAxle*yawRate,vx)-steeringAngle;
  rearSlip=Math.atan2(lateralVelocity-rearAxle*yawRate,vx);
  const frontStiffness=105000*(.78+.22*clamp(frontLoad/(staticFront||1),.5,1.6));
  const rearStiffness=112000*(.78+.22*clamp(rearLoad/(staticRear||1),.5,1.6));
  const speedFactor=smoothstep(1.5,7,forwardSpeed);
  frontLateralForce=tireForce(frontSlip,frontStiffness,frontLoad,mu)*speedFactor;
  rearLateralForce=tireForce(rearSlip,rearStiffness,rearLoad,mu*(handbrake?.42:1))*speedFactor;
  // Rear-wheel drive: rear tires spend the same friction budget on propulsion and cornering.
  let rearFx=requestedDrive;
  if(handbrake)rearFx=Math.min(rearFx,Math.max(0,mu*rearLoad*.18));
  let frontFx=0;
  if(braking){
   frontFx=-brakeDemand*.68;
   rearFx-=brakeDemand*.32;
  }
  if(handbrake)rearFx-=handbrakeDemand;
  [frontFx,frontLateralForce]=limitCombined(frontFx,frontLateralForce,frontLoad,mu);
  [rearFx,rearLateralForce]=limitCombined(rearFx,rearLateralForce,rearLoad,mu*(handbrake?.42:1));
  const cosSteer=Math.cos(steeringAngle),sinSteer=Math.sin(steeringAngle);
  const totalFx=frontFx*cosSteer-frontLateralForce*sinSteer+rearFx-aeroForce-rollingForce;
  const totalFy=frontFx*sinSteer+frontLateralForce*cosSteer+rearLateralForce;
  longitudinalAcceleration=totalFx/vehicleMass+yawRate*lateralVelocity;
  const lateralAcceleration=totalFy/vehicleMass-yawRate*longitudinalVelocity;
  const yawAcceleration=(frontAxle*(frontLateralForce*cosSteer+frontFx*sinSteer)-rearAxle*rearLateralForce)/yawInertia;
  longitudinalVelocity=Math.max(0,longitudinalVelocity+longitudinalAcceleration*dt);
  lateralVelocity+=lateralAcceleration*dt;
  yawRate+=yawAcceleration*dt;
  // Realistic self-aligning damping without an artificial steering-angle-to-yaw shortcut.
  yawRate*=Math.exp(-.62*dt);
  lateralVelocity*=Math.exp(-.035*dt);
  if(longitudinalVelocity<.35&&!throttle){lateralVelocity*=Math.exp(-7*dt);yawRate*=Math.exp(-3*dt);}
  lateralVelocity=clamp(lateralVelocity,-Math.max(1.5,forwardSpeed*.82),Math.max(1.5,forwardSpeed*.82));
  let worldHeading=roadHeading(car.position.z)+car.rotation.y;
  worldHeading+=yawRate*dt;
  const worldVx=longitudinalVelocity*Math.sin(worldHeading)+lateralVelocity*Math.cos(worldHeading);
  const worldVz=longitudinalVelocity*Math.cos(worldHeading)-lateralVelocity*Math.sin(worldHeading);
  car.position.x+=worldVx*dt;
  car.position.z+=worldVz*dt;
  car.rotation.y=worldHeading-roadHeading(car.position.z);
 }
 lateralOffset=car.position.x-roadCurve(car.position.z);
 const gravity=9.81;
 const lateralG=(frontLateralForce+rearLateralForce)/vehicleMass/gravity;
 bodyRoll=damp(bodyRoll,clamp(-lateralG*.13,-.14,.14),5.2,frameDt);
 bodyPitch=damp(bodyPitch,clamp(-longitudinalAcceleration*.007,-.085,.085),4.8,frameDt);
 car.rotation.z=bodyRoll;
 car.rotation.x=bodyPitch;
 const currentSpeed=Math.hypot(longitudinalVelocity,lateralVelocity);
 speed=currentSpeed;
 distance+=currentSpeed*frameDt/1000;
 window.__vehiclePhysics={
  model:'nonlinear four-wheel tire + RWD drivetrain',
  speedKmh:currentSpeed*3.6,lateralSpeed:lateralVelocity,yawRate,
  steeringAngle,frontSlip,rearSlip,frontLateralForce,rearLateralForce,
  friction:mu,surface:onRoad?'road':'offroad',gear:currentGear,
  engineRPM:Math.round(engineRPM),handbrake
 };
 while(segments.length&&segments[0].position.z+segmentLength<car.position.z-25){scene.remove(segments.shift());}
 let farZ=segments.length?segments[segments.length-1].position.z+segmentLength:car.position.z;
 while(farZ+segmentLength<car.position.z+segmentLength*12){createSegment(farZ);farZ+=segmentLength;}
 let targetPos,targetLook;
 if(cameraMode===0){targetPos=new THREE.Vector3(car.position.x,car.position.y+4.4,car.position.z-9.5);targetLook=new THREE.Vector3(car.position.x,1.1,car.position.z+12);}
 else if(cameraMode===1){targetPos=new THREE.Vector3(car.position.x,car.position.y+2.7,car.position.z-5.8);targetLook=new THREE.Vector3(car.position.x,1.2,car.position.z+15);}
 else {targetPos=new THREE.Vector3(car.position.x,car.position.y+1.9,car.position.z+1.3);targetLook=new THREE.Vector3(car.position.x,1.5,car.position.z+25);}
 camera.position.lerp(targetPos,1-Math.exp(-4*frameDt));camera.lookAt(targetLook);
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