import * as THREE from 'three';
// Traffic, overtaking, collision damage and city dressing for G81 browser build.
export function initTraffic(api) {
  const {scene, player, getSpeed, roadCurve, roadWidth} = api;
  const notice = document.querySelector('#notice');
  const speedEl = document.querySelector('#speed');
  const cars = [];
  const debris = [];
  let source = null, lastNotice = 0, score = 0, damage = 0, cityMode = false, paused = false;
  let lastPlayerZ = player.position.z, lastLane = -2.25, overtaking = null;
  const clock = new THREEClock();
  const rnd = (a,b)=>a+Math.random()*(b-a);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function announce(text, points=0) {
    const now=performance.now(); if(now-lastNotice<650 && points===0)return;
    lastNotice=now; score+=points; const scoreHud=document.querySelector('#score'); if(scoreHud)scoreHud.textContent=score+' PTS';
    notice.textContent = text + (points ? '  +' + points : '');
    notice.classList.add('event');
    clearTimeout(announce.timer);
    announce.timer=setTimeout(()=>notice.classList.remove('event'),2100);
  }
  function makeTrafficCar(template, lane, z, opposing=false, color=0xeeeeee) {
    const root=new THREE.Group(); root.userData={lane,laneFrom:lane,laneTarget:lane,laneBlend:1,z,opposing,speed:opposing?rnd(18,29):rnd(17,31),changing:false,changeTimer:rnd(2,8),passed:false,hit:false};
    const model=template.clone(true);
    model.traverse(n=>{
      if(n.isMesh){n.castShadow=true;n.receiveShadow=true;
        if(n.material){const mats=Array.isArray(n.material)?n.material:[n.material];
          mats.forEach(m=>{if(m.color && (m.name.toLowerCase().includes('body') || m.name.toLowerCase().includes('paint')))m.color.setHex(color);});}
      }
    });
    const box=new THREE.Box3().setFromObject(model), size=box.getSize(new THREE.Vector3()), center=box.getCenter(new THREE.Vector3());
    const scale=4.7/Math.max(size.x,size.z,0.01); model.scale.setScalar(scale);
    model.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
    root.add(model); root.userData.model=model;
    root.position.set(roadCurve(z)+lane,0,z);
    root.rotation.y=opposing?Math.PI:0;
    scene.add(root); cars.push(root); return root;
  }
  function addDebris(position, intensity) {
    const count=Math.min(16,Math.max(5,Math.round(intensity*.9)));
    for(let i=0;i<count;i++){
      const type=Math.random();
      let geometry,material;
      if(type<.38){
        // Thin irregular painted body panel rather than a generic cube.
        const shape=new THREE.Shape();
        shape.moveTo(-.48,-.12);shape.lineTo(-.22,-.23);shape.lineTo(.34,-.19);
        shape.lineTo(.52,-.04);shape.lineTo(.29,.19);shape.lineTo(-.34,.16);shape.closePath();
        geometry=new THREE.ExtrudeGeometry(shape,{depth:.045,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.025,bevelThickness:.02});
        material=new THREE.MeshStandardMaterial({color:[0x8d1820,0x303438,0x777d80][i%3],metalness:.35,roughness:.55,side:THREE.DoubleSide});
      }else if(type<.72){
        const shape=new THREE.Shape();
        shape.moveTo(0,.22);shape.lineTo(rnd(.12,.25),rnd(-.02,.1));shape.lineTo(rnd(-.12,.1),-.22);shape.closePath();
        geometry=new THREE.ShapeGeometry(shape);
        material=new THREE.MeshPhysicalMaterial({color:0xb9d4df,transparent:true,opacity:.62,roughness:.12,metalness:.05,side:THREE.DoubleSide});
      }else{
        // A curved bumper/trim section with a recognizable elongated profile.
        const shape=new THREE.Shape();
        shape.moveTo(-.62,-.10);shape.quadraticCurveTo(0,-.27,.62,-.10);
        shape.lineTo(.55,.10);shape.quadraticCurveTo(0,.23,-.55,.10);shape.closePath();
        geometry=new THREE.ExtrudeGeometry(shape,{depth:.10,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.035,bevelThickness:.025});
        material=new THREE.MeshStandardMaterial({color:0x282d31,metalness:.28,roughness:.62});
      }
      const mesh=new THREE.Mesh(geometry,material);
      mesh.position.copy(position);mesh.position.x+=rnd(-1.3,1.3);mesh.position.y+=rnd(.25,1.25);mesh.position.z+=rnd(-1.5,1.5);
      mesh.scale.setScalar(rnd(.65,1.25));
      mesh.rotation.set(rnd(0,6),rnd(0,6),rnd(0,6));
      mesh.userData={vx:rnd(-5,5),vy:rnd(2,8),vz:rnd(-7,7),life:rnd(2.5,5)};
      scene.add(mesh);debris.push(mesh);
    }
  }
  function smoke(position) {
    const g=new THREE.Group(); g.position.copy(position); scene.add(g);
    for(let i=0;i<7;i++){
      const m=new THREE.Mesh(new THREE.SphereGeometry(rnd(.12,.3),8,7),new THREE.MeshBasicMaterial({color:0x777d80,transparent:true,opacity:.28,depthWrite:false}));
      m.position.set(rnd(-.6,.6),rnd(.2,1.4),rnd(-.7,.7)); g.add(m);
    }
    setTimeout(()=>scene.remove(g),1500);
  }
  function deformPlayer(impact) {
    const model=window.__hellcatModel; if(!model)return;
    model.traverse(n=>{
      if(!n.isMesh || !n.geometry?.attributes?.position)return;
      if(!n.userData.damageGeometry){n.geometry=n.geometry.clone();n.userData.damageGeometry=true;}
      const p=n.geometry.attributes.position;
      const strength=clamp(impact/65,.03,.34);
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        if(y>.12 && Math.abs(x)>0.45 && Math.random()<strength*.025){
          p.setXYZ(i,x* (1-strength*.06),y-strength*rnd(.015,.07),z);
        }
      }
      p.needsUpdate=true;n.geometry.computeVertexNormals();
    });
  }
  function collide(other, distance) {
    if(other.userData.hit)return;
    other.userData.hit=true;
    const relative=Math.max(12,Math.abs(getSpeed()-other.userData.speed));
    const impact=relative*1.1+Math.max(0,36-distance*5);
    damage=clamp(damage+impact*.65,0,100);
    window.__vehicleDamage={percent:Math.round(damage),lastImpact:Math.round(impact),state:damage>70?'HEAVY':damage>30?'DAMAGED':'MINOR'};
    const damageHud=document.querySelector('#damage'); if(damageHud)damageHud.textContent=Math.round(damage)+'% DAMAGE';
    announce(damage>65?'MAJOR COLLISION · VEHICLE DAMAGED':'COLLISION · BODY DAMAGE',0);
    addDebris(player.position,impact); smoke(player.position);
    deformPlayer(impact);
    other.position.z+=other.userData.opposing? -1:1;
    other.rotation.y+=rnd(-.65,.65);
    other.position.x+=rnd(-1.4,1.4);
    other.userData.speed=0;
    window.__vehiclePhysics && (window.__vehiclePhysics.collisionImpact=Math.round(impact));
    if(api.onImpact)api.onImpact(impact);
  }
  function decorateCitySegments(enabled) {
    const segments=window.__roadSegments||[];
    for(const segment of segments){
      segment.traverse(node=>{if(node.userData.roadsideNature)node.visible=!enabled;});
      const existing=segment.getObjectByName('cityJunction');
      if(!enabled){if(existing)segment.remove(existing);continue;}
      if(existing)continue;
      const junction=new THREE.Group();junction.name='cityJunction';
      const asphalt=new THREE.MeshStandardMaterial({color:0x292e32,roughness:.94});
      const concrete=new THREE.MeshStandardMaterial({color:0x9a9a92,roughness:1});
      const paint=new THREE.MeshStandardMaterial({color:0xe9e5d9,roughness:.8});
      const sidewalkL=new THREE.Mesh(new THREE.BoxGeometry(2.4,.22,34),concrete);
      sidewalkL.position.set(-7.1,.015,17);junction.add(sidewalkL);
      const sidewalkR=sidewalkL.clone();sidewalkR.position.x=7.1;junction.add(sidewalkR);
      if(Math.floor(segment.position.z/34)%3===1){
        const crossing=new THREE.Mesh(new THREE.BoxGeometry(27,.035,8),asphalt);
        crossing.position.set(0,-.045,17);junction.add(crossing);
        for(let i=0;i<7;i++){
          const stripe=new THREE.Mesh(new THREE.BoxGeometry(9.6,.035,.32),paint);
          stripe.position.set(0,.0,13.9+i*.9);junction.add(stripe);
        }
      }
      for(const side of [-1,1]){
        const pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,4.3,8),new THREE.MeshStandardMaterial({color:0x353a3d,metalness:.35,roughness:.65}));
        pole.position.set(side*7.8,2.15,16.5);junction.add(pole);
        const head=new THREE.Mesh(new THREE.BoxGeometry(.42,1.05,.38),new THREE.MeshStandardMaterial({color:0x202326,roughness:.6}));
        head.position.set(side*7.8,4.65,16.5);junction.add(head);
        for(let lamp=0;lamp<3;lamp++){
          const bulb=new THREE.Mesh(new THREE.SphereGeometry(.12,8,8),new THREE.MeshBasicMaterial({color:[0xe53935,0xe6b83f,0x43c46b][lamp]}));
          bulb.position.set(side*7.8,4.95-lamp*.3,16.29);junction.add(bulb);
        }
      }
      segment.add(junction);
    }
    window.__cityMode=enabled;
  }
  function createCityBlock(z) {
    const group=new THREE.Group(); group.userData.city=true; group.position.set(roadCurve(z),0,z);
    const side= Math.random()>.5?1:-1, x=side*rnd(12,23);
    const w=rnd(7,13), h=rnd(10,28), d=rnd(9,18);
    const building=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color:[0xb9b1a1,0xaaaeb0,0xd0c5b1,0x858d91][Math.floor(Math.random()*4)],roughness:.92}));
    building.position.set(x,h/2,0);building.castShadow=true;building.receiveShadow=true;group.add(building);
    const floors=Math.max(2,Math.floor(h/3));
    for(let f=0;f<floors;f++)for(let col=0;col<Math.floor(w/2.2);col++){
      const win=new THREE.Mesh(new THREE.PlaneGeometry(1.0,1.35),new THREE.MeshStandardMaterial({color:Math.random()>.15?0x7c9ca9:0xf0dca5,emissive:Math.random()>.8?0x332811:0x000000,roughness:.3}));
      win.position.set(x-w/2+1.2+col*2.2,1.8+f*2.8,d/2+.012);group.add(win);
    }
    const shop=new THREE.Mesh(new THREE.BoxGeometry(w+.2,.7,d+.2),new THREE.MeshStandardMaterial({color:0x374e5a,roughness:.7}));
    shop.position.set(x,.45,0);group.add(shop);
    scene.add(group); return group;
  }
  function spawnTraffic() {
    if(!source)return;
    while(cars.length<13){
      const opposing=Math.random()<.32;
      const lane=opposing?2.25:-2.25;
      const z=player.position.z+rnd(65,300)*(Math.random()<.5?1:-1);
      if(z<player.position.z-45)continue;
      makeTrafficCar(source,lane,z,opposing,[0xf0f0ed,0x152c43,0x9a1721,0x34383c,0xc2b8a0][Math.floor(Math.random()*5)]);
    }
  }
  const cityBlocks=[];
  function update(dt) {
    if(paused)return;
    const pz=player.position.z, px=player.position.x, v=getSpeed();
    spawnTraffic();
    for(let i=cars.length-1;i>=0;i--){
      const c=cars[i], u=c.userData;
      const dir=u.opposing?-1:1;
      u.changeTimer-=dt;
      if(!u.opposing && u.changeTimer<0 && u.laneBlend>=1 && Math.random()<.018){
        u.laneFrom=u.laneTarget;u.laneTarget=u.laneTarget===-2.25?2.25:-2.25;
        u.laneBlend=0;u.changeTimer=rnd(5,10);announce('TRAFFIC · LANE CHANGE');
      }
      if(u.laneBlend<1){
        u.laneBlend=Math.min(1,u.laneBlend+dt/1.65);
        const blend=u.laneBlend*u.laneBlend*(3-2*u.laneBlend);
        u.lane=THREE.MathUtils.lerp(u.laneFrom,u.laneTarget,blend);
      }
      u.z += dir*u.speed*dt;
      c.position.z=u.z;
      c.position.x=roadCurve(u.z)+u.lane;
      c.rotation.y=(u.opposing?Math.PI:0) + Math.atan((roadCurve(u.z+1)-roadCurve(u.z-1))/2);
      const dz=Math.abs(u.z-pz), dx=Math.abs(c.position.x-px);
      if(dz<5.0 && dx<2.05 && !u.hit)collide(c,dz);
      if(!u.opposing && u.z<pz-7 && u.z>pz-22 && !u.passed){
        u.passed=true;
        if(dx<3.8){announce('CLEAN OVERTAKE',120);window.__lastManeuver='Clean Overtake';}
      }
      if(!u.opposing && dz<16 && u.z>pz && dx<3.1 && !u.hit){
        if(!overtaking){overtaking={id:c.uuid,start:performance.now(),min:dx};}
        else overtaking.min=Math.min(overtaking.min,dx);
      }
      if(overtaking && overtaking.id===c.uuid && u.z<pz-7){
        if(overtaking.min<1.35){announce('NEAR MISS',80);window.__lastManeuver='Near Miss';}
        else if(overtaking.min<2.0){announce('CLOSE CALL',50);window.__lastManeuver='Close Call';}
        overtaking=null;
      }
      if(u.z<pz-100 || u.z>pz+390 || u.hit && dz>80){scene.remove(c);cars.splice(i,1);}
    }
    for(let i=debris.length-1;i>=0;i--){
      const d=debris[i],u=d.userData;u.life-=dt;u.vy-=9.81*dt;
      d.position.x+=u.vx*dt;d.position.y=Math.max(.08,d.position.y+u.vy*dt);d.position.z+=u.vz*dt;
      d.rotation.x+=dt*4;d.rotation.z+=dt*5;
      if(u.life<=0){scene.remove(d);debris.splice(i,1);}
    }
    if(cityMode){
      decorateCitySegments(true);
      while(cityBlocks.length<22)cityBlocks.push(createCityBlock(pz+rnd(100,650)));
      for(let i=cityBlocks.length-1;i>=0;i--){if(cityBlocks[i].position.z<pz-80){scene.remove(cityBlocks[i]);cityBlocks.splice(i,1);}}
    } else {
      while(cityBlocks.length)scene.remove(cityBlocks.pop());
    }
    const lane=(px-roadCurve(pz))>=0?2.25:-2.25;
    if(Math.abs(lane-lastLane)>.8){
      const returningToLane=lane<lastLane;
      const closing=cars.find(c=>!c.userData.opposing && c.userData.z>pz && c.userData.z-pz<12 && Math.abs(c.position.x-(roadCurve(pz)+lane))<2.8);
      if(returningToLane && closing){announce('CUT BACK IN TOO EARLY',0);window.__lastManeuver='Cut Back In Too Early';}
      lastLane=lane;
    }
    lastPlayerZ=pz;
  }
  function tick(){
    requestAnimationFrame(tick);
    const dt=Math.min(clock.delta(),.05);
    update(dt);
  }
  function initModel(){
    source=window.__hellcatModel||null;
    if(!source){setTimeout(initModel,500);return;}
    spawnTraffic();
    announce('TRAFFIC SYSTEM ONLINE');
  }
  function bind(id,fn){document.getElementById(id)?.addEventListener('click',fn);}
  bind('environment',()=>{
    cityMode=!cityMode;
    decorateCitySegments(cityMode);
    document.getElementById('environment').textContent=cityMode?'Среда: город':'Среда: трасса';
    announce(cityMode?'CITY TRAFFIC':'COUNTRYSIDE HIGHWAY');
  });
  bind('pause',()=>{
    paused=!paused;window.__gamePaused=paused;
    document.getElementById('pause').textContent=paused?'ПРОДОЛЖИТЬ':'ПАУЗА';
    announce(paused?'PAUSED':'RESUMED');
  });
  window.__cityMode=false;
  window.__trafficDebug={status:'waiting-for-car',count:0,score:0};
  setInterval(()=>{window.__trafficDebug={status:source?'active':'waiting-for-car',count:cars.length,score,damage:Math.round(damage)};},500);
  initModel(); tick();
}
// A tiny delta clock independent of the main render loop.
class THREEClock { constructor(){this.t=performance.now();} delta(){const n=performance.now(),d=(n-this.t)/1000;this.t=n;return d;} }
