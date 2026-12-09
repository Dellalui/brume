//! Small, bounded planet viewer. One persistent CPU worker produces only
//! boundary meshes. Dropping the active receiver cancels obsolete builds.
use bevy::{
    prelude::*,
    render::{render_asset::RenderAssetUsages,render_resource::PrimitiveTopology},
};
use brume_native::{
    FrameSummary,Settings,astronomy::{CelestialClock,SPIN_RATES,TIME_RATES},
    planet::{self,MapChoice,PlanetSpec,PlanetFlight,SurfaceMesh,Chunk3,INSTALL_BUDGETS},
};
use std::{sync::{mpsc::{self,Receiver,Sender,SyncSender,TryRecvError},Mutex},time::Instant};

struct BuildRequest { spec:PlanetSpec, result:SyncSender<Message> }
enum Message {
    Plan {chunks:usize,solid:usize,empty:usize,nodes:usize},
    Chunk {chunk:Chunk3,mesh:SurfaceMesh,cpu_ms:f64},
    Done,
}
fn worker(rx:Receiver<BuildRequest>) {
    while let Ok(first)=rx.recv() {
        // If a user switched several times, discard requests superseded
        // before any geometry for them starts.
        let req=rx.try_iter().last().unwrap_or(first);
        let mut p=planet::plan(req.spec);
        let spawn=PlanetFlight::new(req.spec).position.map(|v|v.round() as i64);
        p.surface.sort_by_key(|c|{
            let o=c.origin();
            let x=o[0]+8-spawn[0];let y=o[1]+8-spawn[1];let z=o[2]+8-spawn[2];
            x*x+y*y+z*z
        });
        if req.result.send(Message::Plan{chunks:p.surface.len(),solid:p.solid_nodes,
            empty:p.empty_nodes,nodes:p.visited_nodes}).is_err(){continue;}
        let mut cancelled=false;
        for chunk in p.surface {
            let start=Instant::now();
            let mesh=planet::mesh_chunk(req.spec,chunk);
            let cpu_ms=start.elapsed().as_secs_f64()*1000.0;
            if req.result.send(Message::Chunk{chunk,mesh,cpu_ms}).is_err(){cancelled=true;break;}
        }
        if !cancelled{let _=req.result.send(Message::Done);}
    }
}

#[derive(Component)]
pub(crate) struct PlanetRoot;

#[derive(Resource)]
pub(crate) struct PlanetScene {
    pub choice:MapChoice,
    pub spec:Option<PlanetSpec>,
    pub flight:Option<PlanetFlight>,
    pub auto:bool,
    pub inertial_view:bool,
    root:Option<Entity>,
    clock:f64,
    jobs:Sender<BuildRequest>,
    results:Option<Mutex<Receiver<Message>>>,
    entities:Vec<Entity>,
    expected:usize,
    received:usize,
    triangles:usize,
    vertex_bytes:usize,
    solid:usize,
    empty:usize,
    nodes:usize,
    generation_cpu_ms:f64,
    peak_install_ms:f64,
    complete:bool,
    failed:bool,
}
impl Default for PlanetScene {
    fn default()->Self {
        let(jobs,rx)=mpsc::channel();
        std::thread::Builder::new().name("brume-planet-mesh".into())
            .spawn(move||worker(rx)).expect("create planet mesh worker");
        Self{choice:MapChoice::Prairie,spec:None,flight:None,auto:false,inertial_view:false,root:None,clock:0.0,
            jobs,results:None,entities:Vec::new(),expected:0,received:0,triangles:0,vertex_bytes:0,
            solid:0,empty:0,nodes:0,generation_cpu_ms:0.0,peak_install_ms:0.0,complete:false,failed:false}
    }
}
impl PlanetScene {
    pub fn active(&self)->bool {self.spec.is_some()}
    pub fn ready(&self)->bool {!self.active()||self.complete}
    pub fn select(&mut self,choice:MapChoice,flattening_ppm:u32,commands:&mut Commands) {
        self.results=None; // disconnect and unblock an obsolete producer
        for e in self.entities.drain(..){commands.entity(e).despawn();}
        if let Some(root)=self.root.take(){commands.entity(root).despawn();}
        self.choice=choice;self.spec=choice.radius().and_then(|r|PlanetSpec::with_flattening(r,flattening_ppm));
        self.flight=self.spec.map(PlanetFlight::new);self.auto=false;self.inertial_view=false;self.clock=0.0;
        self.expected=0;self.received=0;self.triangles=0;self.vertex_bytes=0;
        self.solid=0;self.empty=0;self.nodes=0;self.generation_cpu_ms=0.0;
        self.peak_install_ms=0.0;self.complete=false;self.failed=false;
        if let Some(spec)=self.spec {
            self.root=Some(commands.spawn((PlanetRoot,Transform::default(),Visibility::Inherited)).id());
            let(tx,rx)=mpsc::sync_channel(2);
            if self.jobs.send(BuildRequest{spec,result:tx}).is_ok(){
                self.results=Some(Mutex::new(rx));
            }else{self.failed=true;}
        }
    }
    pub fn stop(&mut self) {if let Some(f)=&mut self.flight{f.stop();}}
    pub fn fly(&mut self,dt:f64,keys:&ButtonInput<KeyCode>,buttons:&ButtonInput<MouseButton>,
               mouse:Vec2,settings:Settings) {
        let Some(spec)=self.spec else{return;};
        let Some(f)=&mut self.flight else{return;};
        if keys.just_pressed(KeyCode::F5){*f=PlanetFlight::new(spec);self.auto=false;self.inertial_view=false;self.clock=0.0;}
        if keys.just_pressed(KeyCode::F6){self.auto=!self.auto;self.inertial_view=false;self.clock=0.0;f.stop();}
        if keys.just_pressed(KeyCode::KeyH)&&!self.auto&&self.complete&&f.altitude(spec)>spec.radius() as f64*0.25 {self.inertial_view=!self.inertial_view;f.stop();}
        if f.altitude(spec)<spec.radius() as f64*0.20{self.inertial_view=false;}
        if keys.just_pressed(KeyCode::KeyG)&&!self.auto{f.toggle_fall();}
        let axis=super::axis;
        if buttons.pressed(MouseButton::Right){
            let s=0.0025*f64::from(settings.sensitivity_percent)/100.0;
            f.look(mouse.x as f64*s,mouse.y as f64*s);
        }
        let dx=axis(keys.pressed(KeyCode::ArrowRight),keys.pressed(KeyCode::ArrowLeft));
        let dy=axis(keys.pressed(KeyCode::ArrowDown),keys.pressed(KeyCode::ArrowUp));
        f.look(dx*dt*1.7,dy*dt*1.7);
        if self.auto {
            if self.complete{self.clock+=dt;f.stress(spec,self.clock);}
            return;
        }
        // Do not fly into a hole in the temporary, partially loaded surface.
        if !self.complete{return;}
        let forward=axis(keys.pressed(KeyCode::KeyW)||keys.pressed(KeyCode::KeyZ),keys.pressed(KeyCode::KeyS));
        let right=axis(keys.pressed(KeyCode::KeyD),keys.pressed(KeyCode::KeyA)||keys.pressed(KeyCode::KeyQ));
        let up=axis(keys.pressed(KeyCode::Space),keys.pressed(KeyCode::ControlLeft)||keys.pressed(KeyCode::ControlRight));
        let fast=keys.pressed(KeyCode::ShiftLeft)||keys.pressed(KeyCode::ShiftRight);
        f.step(spec,[forward,right,up],dt,fast,settings);
    }
    pub fn hud(&self,s:FrameSummary,settings:Settings,clock:CelestialClock)->String {
        let Some(spec)=self.spec else{return String::new();};
        let Some(f)=&self.flight else{return String::new();};
        format!("BRUME RUST | {} | {:.0} FPS | 1% low {:.0} FPS\nFrame {:.2} ms | p95 {:.2} | p99 {:.2} | max {:.2} ms\nAltitude {:.2} u | Rayon {} u | Gravite {:.2} u/s2 | {}\nRotation {}% | Temps x{} {} | Aplatissement {:.3}% | Soleil {:.0} deg | Repere {}\n{} / {} chunks de surface | {} triangles | {:.1} Mio sommets bruts\nOctree : {} noeuds pleins / {} vides | CPU mesh {:.0} ms | pic installation {:.2} ms\n{} | Charge {} chunks/image | Vol {:.1} u/s\nZQSD/WASD | Souris + clic droit | Espace/Ctrl : altitude | Maj\nH : repere spatial (hauteur > R/4) | G : chute libre / vol | F2 : carte | F5 : retour | F6 : stress {} | F8 : trace",
            self.choice.name(),s.fps,s.low_1_fps,s.mean_ms,s.p95_ms,s.p99_ms,s.max_ms,
            f.altitude(spec),spec.radius(),planet::length(spec.gravity(f.position)),
            if f.falling{"Chute libre"}else{"Vol assiste"},
            SPIN_RATES[settings.sky.spin],TIME_RATES[settings.sky.time_rate],if settings.sky.paused{"PAUSE"}else{""},
            spec.flattening_ppm() as f64/10000.0,
            planet::dot(f.up(),clock.sun_direction(settings.sky)).clamp(-1.0,1.0).asin().to_degrees(),
            if self.inertial_view{"Spatial"}else{"Sol"},
            self.received,self.expected,self.triangles,self.vertex_bytes as f64/1048576.0,
            self.solid,self.empty,self.generation_cpu_ms,self.peak_install_ms,
            if self.failed{"Erreur generation : F2 pour changer de carte"}else if self.complete{"Surface complete"}else{"Generation progressive"},
            INSTALL_BUDGETS[settings.load],f.speed(),if self.auto{"ON"}else{"OFF"})
    }
    pub fn trace(&self,s:FrameSummary,c:Settings,clock:CelestialClock)->String {
        let radius=self.spec.map(PlanetSpec::radius).unwrap_or(0);
        format!("{{\"scenario\":\"hybrid-planet-v2\",\"radius\":{},\"flattening_ppm\":{},\"spin_percent\":{},\"time_rate\":{},\"time_paused\":{},\"tilt_centideg\":{},\"sun_intensity_percent\":{},\"sun_visible\":{},\"moon_visible\":{},\"simulated_seconds\":{:.3},\"inertial_view\":{},\"orbit_angle\":{:.9},\"atmosphere\":{},\"solar_glow\":{},\"moon_phase\":{:.6},\"moon_reflected_gain\":{:.6},\"complete\":{},\"failed\":{},\"stress_auto\":{},\"samples\":{},\"fps\":{:.3},\"mean_ms\":{:.3},\"p95_ms\":{:.3},\"p99_ms\":{:.3},\"max_ms\":{:.3},\"low_1_fps\":{:.3},\"low_01_fps\":{:.3},\"above_33_ms\":{},\"boundary_chunks\":{},\"received_chunks\":{},\"mesh_instances\":{},\"triangles\":{},\"raw_vertex_bytes\":{},\"octree_nodes\":{},\"implicit_solid_nodes\":{},\"implicit_empty_nodes\":{},\"worker_mesh_cpu_ms\":{:.3},\"peak_main_install_ms\":{:.3},\"install_budget\":{},\"speed\":{},\"boost_tenths\":{},\"smoothing_ms\":{},\"sensitivity_percent\":{},\"fov_degrees\":{},\"vsync\":{},\"msaa\":{},\"gpu_measured\":false,\"ram_measured\":false}}",
            radius,self.spec.map(PlanetSpec::flattening_ppm).unwrap_or(0),SPIN_RATES[c.sky.spin],TIME_RATES[c.sky.time_rate],c.sky.paused,c.sky.tilt_centideg,c.sky.intensity_percent,c.sky.sun_visible,c.sky.moon_visible,clock.simulated_seconds,self.inertial_view,clock.orbit_angle,c.sky.atmosphere,c.sky.solar_glow,self.spec.map(|p|clock.moon_phase(p,self.flight.as_ref().map(|f|clock.body_to_inertial(f.position,c.sky)).unwrap_or([0.0;3]))).unwrap_or(0.0),self.spec.map(|p|clock.moon_ground_light(p,c.sky)).unwrap_or(0.0),
            self.complete,self.failed,self.auto,s.count,s.fps,s.mean_ms,s.p95_ms,s.p99_ms,s.max_ms,
            s.low_1_fps,s.low_01_fps,s.above_33_ms,self.expected,self.received,self.entities.len(),self.triangles,
            self.vertex_bytes,self.nodes,self.solid,self.empty,self.generation_cpu_ms,self.peak_install_ms,
            INSTALL_BUDGETS[c.load],c.speed,c.boost_tenths,c.smoothing_ms,c.sensitivity_percent,c.fov_degrees,c.vsync,c.msaa)
    }
}

fn bevy_mesh(m:SurfaceMesh)->Mesh {
    Mesh::new(PrimitiveTopology::TriangleList,RenderAssetUsages::RENDER_WORLD)
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION,m.positions)
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL,m.normals)
        .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0,m.uvs)
        .with_inserted_attribute(Mesh::ATTRIBUTE_COLOR,m.colors)
}
pub(crate) fn install(mut commands:Commands,mut scene:ResMut<PlanetScene>,
                      shared:Res<super::Shared>,options:Res<super::menu::Options>,
                      mut meshes:ResMut<Assets<Mesh>>) {
    if !scene.active()||scene.results.is_none(){return;}
    let started=Instant::now();let mut installed=0;
    for _ in 0..INSTALL_BUDGETS[options.0.load]+2 {
        // Lock only for try_recv; never wait for geometry on the main thread.
        let result=scene.results.as_ref().map(|r|r.lock().expect("planet channel").try_recv());
        match result {
            Some(Ok(Message::Plan{chunks,solid,empty,nodes}))=>{
                scene.expected=chunks;scene.solid=solid;scene.empty=empty;scene.nodes=nodes;
            }
            Some(Ok(Message::Chunk{chunk,mesh,cpu_ms}))=>{
                scene.received+=1;scene.generation_cpu_ms+=cpu_ms;
                scene.triangles+=mesh.triangles();scene.vertex_bytes+=mesh.vertex_bytes();
                if mesh.triangles()>0 {
                    let [x,y,z]=chunk.origin();
                    let e=commands.spawn((Mesh3d(meshes.add(bevy_mesh(mesh))),
                        MeshMaterial3d(shared.planet_material.clone()),Transform::from_xyz(x as f32,y as f32,z as f32))).id();
                    if let Some(root)=scene.root{commands.entity(root).add_child(e);}
                    scene.entities.push(e);
                }
                installed+=1;
                if installed>=INSTALL_BUDGETS[options.0.load]||started.elapsed().as_secs_f64()>0.002{break;}
            }
            Some(Ok(Message::Done))=>{
                scene.complete=scene.received==scene.expected;
                scene.failed=!scene.complete;scene.results=None;break;
            }
            Some(Err(TryRecvError::Disconnected))=>{
                scene.failed=true;scene.results=None;break;
            }
            Some(Err(TryRecvError::Empty))|None=>break,
        }
    }
    if installed>0{scene.peak_install_ms=scene.peak_install_ms.max(started.elapsed().as_secs_f64()*1000.0);}
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{collections::BTreeSet,time::Duration};
    #[test]
    fn root_is_replaced_on_map_change_and_removed_on_prairie(){
        let mut world=World::new();
        let mut scene=PlanetScene::default();
        {let mut commands=world.commands();scene.select(MapChoice::Planet32,3353,&mut commands);}
        world.flush();
        let root=scene.root.unwrap();
        assert!(world.get::<PlanetRoot>(root).is_some());
        {let mut commands=world.commands();scene.select(MapChoice::Planet64,3353,&mut commands);}
        world.flush();
        let next=scene.root.unwrap();
        assert_ne!(root,next);assert!(world.get::<PlanetRoot>(root).is_none());
        assert!(world.get::<PlanetRoot>(next).is_some());
        {let mut commands=world.commands();scene.select(MapChoice::Prairie,0,&mut commands);}
        world.flush();
        assert!(scene.root.is_none());assert!(world.get::<PlanetRoot>(next).is_none());
    }
    #[test]
    fn worker_cancels_obsolete_build_and_finishes_next_plan() {
        let(jobs,rx)=mpsc::channel();let thread=std::thread::spawn(move||worker(rx));
        let(tx,obsolete)=mpsc::sync_channel(1);
        jobs.send(BuildRequest{spec:PlanetSpec::new(128).unwrap(),result:tx}).unwrap();
        drop(obsolete);
        let(tx,rx)=mpsc::sync_channel(2);
        jobs.send(BuildRequest{spec:PlanetSpec::new(16).unwrap(),result:tx}).unwrap();
        let mut chunks=BTreeSet::new();let mut expected=None;let mut tris=0;
        loop {
            match rx.recv_timeout(Duration::from_secs(30)).expect("worker progress"){
                Message::Plan{chunks,..}=>expected=Some(chunks),
                Message::Chunk{chunk,mesh,..}=>{assert!(chunks.insert(chunk));tris+=mesh.triangles();}
                Message::Done=>break,
            }
        }
        assert_eq!(Some(chunks.len()),expected);assert!(tris>0);
        drop(rx);drop(jobs);thread.join().unwrap();
    }
}
