import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

const canvas=document.querySelector('#scene');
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

const mats={
 road:new THREE.MeshStandardMaterial({color:0x303438,roughness:.96}),
 line:new THREE.MeshStandardMaterial({color:0xe6e1ca,roughness:.8}),
 grass:new THREE.MeshStandardMaterial({color:0x687d4d,roughness:1}),
 snow:new THREE.MeshStandardMaterial({color:0xe2e8eb,roughness:1}),
 trunk:new THREE.MeshStandardMaterial({color:0x51402c}),
 leaf:new THREE.MeshStandardMaterial({color:0x31543a,roughness:1}),
 rock:new THREE.MeshStandardMaterial({color:0x777d7d,roughness:1}),
 car:new THREE.MeshStandardMaterial({color:0x9e1720,metalness:.72,roughness:.28}),
 glass:new THREE.MeshStandardMaterial({color:0x172b32,metalness:.25,roughness:.15})
};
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
function makeRock(x,z,s){const mesh=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),mats.rock);mesh.position.set(x,s*.55,z);mesh.scale.set(1.5,.9,1);mesh.rotation.y=Math.random()*3;mesh.castShadow=true;return mesh;}
function createSegment(z){
 const group=new THREE.Group();group.position.z=z;const bend=roadCurve(z+segmentLength/2);
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(100,segmentLength+1),winter?mats.snow:mats.grass);ground.rotation.x=-Math.PI/2;ground.position.set(bend,-.13,segmentLength/2);ground.receiveShadow=true;group.add(ground);
 const asphalt=new THREE.Mesh(new THREE.BoxGeometry(roadWidth,.18,segmentLength+.3),mats.road);asphalt.position.set(bend,0,segmentLength/2);asphalt.receiveShadow=true;group.add(asphalt);
 for(const side of [-1,1]){
  const edge=new THREE.Mesh(new THREE.BoxGeometry(.13,.025,segmentLength),mats.line);edge.position.set(bend+side*(roadWidth/2-.35),.105,segmentLength/2);group.add(edge);
  for(let i=0;i<4;i++){const zz=segmentLength*(i+.3)/4;const x=bend+side*(12+Math.random()*15);group.add(Math.random()>.25?makeTree(x,zz,0.75+Math.random()*.8):makeRock(x,zz,1+Math.random()*2));}
  const verge=new THREE.Mesh(new THREE.BoxGeometry(8,.12,segmentLength),winter?mats.snow:mats.grass);verge.position.set(bend+side*9,-.08,segmentLength/2);group.add(verge);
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
   loading.textContent='Не удалось загрузить Hellcat: проверьте папку Assets';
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
   car.add(obj);
   loading.textContent='Dodge Challenger Hellcat загружен';
   setTimeout(()=>loading.style.display='none',1700);
  },undefined,err=>{
   console.warn('Hellcat load attempt failed:',candidate.url,err);
   tryLoad(index+1);
  });
 };
 loading.textContent='Загрузка Dodge Challenger Hellcat…';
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
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);
 const target=throttle?45:18;speed=THREE.MathUtils.damp(speed,braking?0:target,braking?5:1.4,dt);
 distance+=speed*dt/3600;car.position.z+=speed*dt*.22;const curve=roadCurve(car.position.z);car.position.x=THREE.MathUtils.damp(car.position.x,curve+steer*3.1,2.4,dt);car.rotation.y=THREE.MathUtils.damp(car.rotation.y,-steer*.12,3,dt);
 while(segments.length&&segments[0].position.z+segmentLength<car.position.z-25){scene.remove(segments.shift());}
 let farZ=segments.length?segments[segments.length-1].position.z+segmentLength:car.position.z;
 while(farZ+segmentLength<car.position.z+segmentLength*12){createSegment(farZ);farZ+=segmentLength;}
 let targetPos,targetLook;
 if(cameraMode===0){targetPos=new THREE.Vector3(car.position.x,car.position.y+4.4,car.position.z-9.5);targetLook=new THREE.Vector3(car.position.x,1.1,car.position.z+12);}
 else if(cameraMode===1){targetPos=new THREE.Vector3(car.position.x,car.position.y+2.7,car.position.z-5.8);targetLook=new THREE.Vector3(car.position.x,1.2,car.position.z+15);}
 else {targetPos=new THREE.Vector3(car.position.x,car.position.y+1.9,car.position.z+1.3);targetLook=new THREE.Vector3(car.position.x,1.5,car.position.z+25);}
 camera.position.lerp(targetPos,1-Math.exp(-4*dt));camera.lookAt(targetLook);
 document.querySelector('#speed').textContent=Math.round(speed*2.7);document.querySelector('#distance').textContent=distance.toFixed(1)+' km';
 renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));});
document.querySelector('#loading').textContent='Подготовка загородной трассы…';