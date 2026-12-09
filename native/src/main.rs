use bevy::{
    app::AppExit,
    core_pipeline::tonemapping::Tonemapping,
    image::{ImageAddressMode, ImageFilterMode, ImageSampler, ImageSamplerDescriptor},
    input::mouse::MouseMotion,
    prelude::*,
    render::{
        mesh::Indices,
        render_asset::RenderAssetUsages,
        render_resource::{Extent3d, PrimitiveTopology, TextureDimension, TextureFormat},
    },
    window::{PresentMode, PrimaryWindow},
    time::Real,
};
use brume_native::{
    Chunk, ChunkRect, Flight, FlightMotion, Stream, Settings, Setting, FrameHistory, FrameSummary,
    stable_render_origin, flat_rect_geometry, interpolated_stress_position,
    CHUNK_SIZE, INDICES, NORMALS, POSITIONS, RADII, UVS,
};
use std::{collections::BTreeMap,time::Instant};
mod menu;
mod planet_view;
mod planet_material;
mod planet_smoke;
mod sky_view;
mod atmosphere_view;
mod celestial_material;
use sky_view::Sky as SkyClock;
use planet_material::{PlanetMaterial,PlanetMaterialPlugin};
use menu::{Options,Menu,Requests};
use planet_view::PlanetScene;
use brume_native::planet::{self,MapChoice};
const SETTINGS_FILE:&str="brume-native-settings.txt";
const TRACE_FILE:&str="stress-frame-timing.json";
const PLANET_TRACE_FILE:&str="stress-planet-frame-timing.json";
const SPACE:Color=Color::srgb(0.004,0.006,0.009);

const SKY: Color = Color::srgb(0.63, 0.76, 0.86);
const GRASS: &[u8] = include_bytes!("../../dist/assets/materials/grass.jpg");

#[derive(Resource)]
struct View {
    flight: Flight,
    motion: FlightMotion,
    origin: Option<Chunk>,
    auto: bool,
    auto_clock: f64,
}
impl Default for View {
    fn default() -> Self {
        Self { flight: Flight::default(), motion: FlightMotion::default(), origin: None,
               auto: false, auto_clock: 0.0 }
    }
}

#[derive(Resource, Default)]
struct Terrain {
    plan: Stream,
    entities: BTreeMap<Chunk, Entity>,
    recycled: u64,
    spawned: u64,
    retired: u64,
    transitions: u64,
    group: Option<(Entity,[i32;2])>,
    mode: Option<bool>,
    last_stream_ms: f64,
    peak_stream_ms: f64,
    profile: Option<(Settings,bool)>,
}
#[derive(Resource)]
struct Shared {
    mesh: Handle<Mesh>,
    material: Handle<StandardMaterial>,
    planet_material: Handle<PlanetMaterial>,
}
#[derive(Component)]
struct Flyer;
#[derive(Component)]
struct Hud;
#[derive(Component)]
struct HudPanel;
#[derive(Resource,Default)]
struct FrameStats { history:FrameHistory, latest:FrameSummary, elapsed:f64, was_menu:bool, sampled:Option<(Settings,bool,bool)> }

fn main() {
    let mut settings=std::fs::read_to_string(SETTINGS_FILE).ok().map(|s|Settings::decode(&s)).unwrap_or_default();
    if std::env::args().any(|a|a=="--uncapped"){settings.vsync=false;}
    let mut choice=MapChoice::Planet64;
    for arg in std::env::args(){choice=match arg.as_str(){"--prairie"=>MapChoice::Prairie,"--planet32"=>MapChoice::Planet32,"--planet64"=>MapChoice::Planet64,"--planet128"=>MapChoice::Planet128,_=>choice};}
    let smoke=std::env::args().any(|a|a=="--planet-smoke");
    if smoke {choice=MapChoice::Planet32;settings=Settings{vsync:false,hud:false,..Settings::default()};settings.sky.paused=true;settings.sky.solar_glow=false;}
    App::new()
        .insert_resource(planet_smoke::Smoke::new(smoke))
        .insert_resource(ClearColor(SKY))
        .init_resource::<View>()
        .init_resource::<Terrain>()
        .init_resource::<FrameStats>()
        .insert_resource(Options(settings))
        .init_resource::<Menu>()
        .insert_resource(Requests{map:Some(choice),..default()})
        .init_resource::<PlanetScene>()
        .init_resource::<SkyClock>()
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(Window {
                title: "Brume Rust | Systeme planetaire".into(),
                resolution: if smoke {(800.0_f32,450.0_f32).into()}else{(1280.0_f32,720.0_f32).into()},
                present_mode: if settings.vsync { PresentMode::Fifo } else { PresentMode::AutoNoVsync },
                ..default()
            }),
            ..default()
        }))
        .add_plugins((PlanetMaterialPlugin,atmosphere_view::AtmospherePlugin,celestial_material::CelestialMaterialPlugin))
        .add_systems(Startup, (setup, menu::setup, sky_view::setup,atmosphere_view::setup))
        .add_systems(Update, (menu::keys, menu::click, switch_world, fly, stream, planet_view::install, sky_view::advance, camera, sky_view::update, sky_view::bloom, atmosphere_view::update, hud, requests, menu::sync, planet_smoke::capture).chain())
        .run();
}

fn grass_texture() -> Image {
    // Same local CC0 photograph as Brume Web. Decode and generate a complete
    // mip chain once; no runtime network requests or per-chunk textures.
    let mut level = image::load_from_memory(GRASS)
        .expect("Grass004 JPEG from the Web reference must decode")
        .to_rgba8();
    let mut texture = Image::new(
        Extent3d { width: level.width(), height: level.height(), depth_or_array_layers: 1 },
        TextureDimension::D2, level.as_raw().clone(), TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::RENDER_WORLD,
    );
    while level.width() > 1 || level.height() > 1 {
        level = image::imageops::resize(&level, (level.width() / 2).max(1),
            (level.height() / 2).max(1), image::imageops::FilterType::Triangle);
        texture.data.extend_from_slice(level.as_raw());
        texture.texture_descriptor.mip_level_count += 1;
    }
    texture.sampler = ImageSampler::Descriptor(ImageSamplerDescriptor {
        address_mode_u: ImageAddressMode::Repeat,
        address_mode_v: ImageAddressMode::Repeat,
        mag_filter: ImageFilterMode::Linear,
        min_filter: ImageFilterMode::Linear,
        mipmap_filter: ImageFilterMode::Linear,
        anisotropy_clamp: 4,
        ..default()
    });
    texture
}

fn setup(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    mut images: ResMut<Assets<Image>>,
    mut planet_materials: ResMut<Assets<PlanetMaterial>>,
) {
    let mesh = Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::RENDER_WORLD)
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, POSITIONS.to_vec())
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, NORMALS.to_vec())
        .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0, UVS.to_vec())
        .with_inserted_indices(Indices::U32(INDICES.to_vec()));
    let grass = images.add(grass_texture());
    commands.insert_resource(Shared {
        mesh: meshes.add(mesh),
        planet_material: planet_materials.add(PlanetMaterial{grass:Some(grass.clone()),sun:Vec4::new(1.0,0.0,0.0,1.0),shape:Vec4::X,inverse_rotation:Vec4::W,moon:Vec4::X}),
        material: materials.add(StandardMaterial {
            base_color_texture: Some(grass),
            unlit: true,
            perceptual_roughness: 0.97,
            ..default()
        }),
    });
    commands.spawn((
        Flyer, Camera3d::default(), Tonemapping::None, Msaa::Sample4,
        Projection::Perspective(PerspectiveProjection { near: 0.1, far: 1024.0, ..default() }),
        DistanceFog { color: SKY, falloff: FogFalloff::Linear { start: 130.0, end: 175.0 }, ..default() },
        Transform::from_xyz(0.5, 12.0, 0.5).with_rotation(Quat::from_rotation_x(-0.4)),
    ));
    commands.spawn((
        HudPanel,
        Node { position_type: PositionType::Absolute, top: Val::Px(12.0),
               left: Val::Px(12.0), padding: UiRect::all(Val::Px(10.0)), ..default() },
        BackgroundColor(Color::srgba(0.035, 0.08, 0.055, 0.87)),
    )).with_children(|parent| {
        parent.spawn((Hud, Text::new("Chargement de la prairie..."),
                      TextFont { font_size: 16.0, ..default() },
                      TextColor(Color::srgb(0.95, 0.91, 0.70))));
    });
}

fn switch_world(mut commands:Commands,keys:Res<ButtonInput<KeyCode>>,mut requests:ResMut<Requests>,
                menu:Res<Menu>,mut planet:ResMut<PlanetScene>,mut terrain:ResMut<Terrain>,
                mut view:ResMut<View>,mut stats:ResMut<FrameStats>,mut clear:ResMut<ClearColor>,
                options:Res<Options>,mut sky:ResMut<SkyClock>,smoke:Res<planet_smoke::Smoke>) {
    let explicit=requests.map.take().or_else(||{
        if keys.just_pressed(KeyCode::F2)&&!menu.open{Some(planet.choice.next())}else{None}
    });
    let flattening=options.0.sky.flattening_ppm();
    let reshape=!menu.open&&planet.spec.is_some_and(|s|s.flattening_ppm()!=flattening);
    let Some(choice)=explicit.or_else(||reshape.then_some(planet.choice)) else{return;};
    if explicit.is_some(){*sky=Default::default();}
    if let Some((e,_))=terrain.group.take(){commands.entity(e).despawn();}
    for (_,e) in std::mem::take(&mut terrain.entities){commands.entity(e).despawn();}
    *terrain=Terrain::default();*view=View::default();*stats=FrameStats::default();
    planet.select(choice,flattening,&mut commands);
    if smoke.enabled(){if let Some(f)=&mut planet.flight{f.pitch=-1.05;}}
    clear.0=if planet.active(){SPACE}else{SKY};
}
fn axis(positive: bool, negative: bool) -> f64 {
    i32::from(positive) as f64 - i32::from(negative) as f64
}

fn fly(
    mut view: ResMut<View>, time: Res<Time<Real>>, keys: Res<ButtonInput<KeyCode>>,
    buttons: Res<ButtonInput<MouseButton>>, mut mouse: EventReader<MouseMotion>,
    menu:Res<Menu>, mut options:ResMut<Options>, windows:Query<&Window,With<PrimaryWindow>>,
    mut planet:ResMut<PlanetScene>,
) {
    let dt=time.delta_secs_f64().min(0.1);
    let delta=mouse.read().fold(Vec2::ZERO,|a,e|a+e.delta);
    let focused=windows.get_single().map(|w|w.focused).unwrap_or(false);
    if menu.open || !focused {view.motion.reset();planet.stop();return;}
    if keys.just_pressed(KeyCode::PageUp){options.0.adjust(Setting::Horizon,1);}
    if keys.just_pressed(KeyCode::PageDown){options.0.adjust(Setting::Horizon,-1);}
    if planet.active(){planet.fly(dt,&keys,&buttons,delta,options.0);return;}
    if keys.just_pressed(KeyCode::F5){
        view.flight=Flight::default();view.auto=false;view.auto_clock=0.0;view.motion.reset();
    }
    if keys.just_pressed(KeyCode::F6){
        view.auto=!view.auto;view.auto_clock=0.0;view.motion.reset();
    }
    let settings=options.0;
    if buttons.pressed(MouseButton::Right){
        let s=0.0025*f64::from(settings.sensitivity_percent)/100.0;
        view.flight.look(delta.x as f64*s,delta.y as f64*s);
    }
    let dx=axis(keys.pressed(KeyCode::ArrowRight),keys.pressed(KeyCode::ArrowLeft));
    let dy=axis(keys.pressed(KeyCode::ArrowDown),keys.pressed(KeyCode::ArrowUp));
    view.flight.look(dx*dt*1.7,dy*dt*1.7);
    if view.auto {
        view.auto_clock+=dt*60.0;
        let(x,z)=interpolated_stress_position(view.auto_clock);
        view.flight.x=x;view.flight.z=z;view.flight.y=25.0;
        return;
    }
    let f=axis(keys.pressed(KeyCode::KeyW)||keys.pressed(KeyCode::KeyZ),keys.pressed(KeyCode::KeyS));
    let r=axis(keys.pressed(KeyCode::KeyD),keys.pressed(KeyCode::KeyA)||keys.pressed(KeyCode::KeyQ));
    let u=axis(keys.pressed(KeyCode::Space),keys.pressed(KeyCode::ControlLeft)||keys.pressed(KeyCode::ControlRight));
    let fast=keys.pressed(KeyCode::ShiftLeft)||keys.pressed(KeyCode::ShiftRight);
    let view=&mut *view;
    view.motion.step(&mut view.flight,[f,r,u],dt,fast,settings);
}

fn tile_transform(chunk:Chunk,origin:Chunk)->Transform {
    let [x,z]=chunk.relative_to(origin);Transform::from_xyz(x,0.0,z)
}
fn rectangle_mesh(dimensions:[i32;2])->Mesh {
    let (p,u)=flat_rect_geometry(dimensions);
    Mesh::new(PrimitiveTopology::TriangleList,RenderAssetUsages::RENDER_WORLD)
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION,p.to_vec())
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL,NORMALS.to_vec())
        .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0,u.to_vec())
        .with_inserted_indices(Indices::U32(INDICES.to_vec()))
}

fn stream(mut commands:Commands,mut view:ResMut<View>,mut terrain:ResMut<Terrain>,
          shared:Res<Shared>,options:Res<Options>,mut meshes:ResMut<Assets<Mesh>>,planet:Res<PlanetScene>) {
    if planet.active(){return;}
    let center=view.flight.chunk();
    let radius=RADII[options.0.load];
    let origin=stable_render_origin(view.origin,center);
    let rebased=view.origin!=Some(origin);
    let changed_mode=terrain.mode!=Some(options.0.grouped);
    let profile=(options.0,view.auto);
    if terrain.profile!=Some(profile){
        terrain.profile=Some(profile);terrain.last_stream_ms=0.0;terrain.peak_stream_ms=0.0;
    }
    let start=Instant::now();
    let delta=terrain.plan.update(center,radius);
    if delta.is_none()&&!rebased&&!changed_mode{return;}
    if delta.is_some(){terrain.transitions+=1;}
    if changed_mode {
        if let Some((e,_))=terrain.group.take(){commands.entity(e).despawn();}
        let old=std::mem::take(&mut terrain.entities);
        terrain.retired+=old.len() as u64;
        for (_,e) in old {commands.entity(e).despawn();}
        terrain.mode=Some(options.0.grouped);
    }
    if options.0.grouped {
        // Flat terrain is a contiguous rectangle of identical material. Keep
        // all logical chunks, but submit one quad instead of hundreds of entities.
        let rect=ChunkRect::around(center,radius);
        let dim=rect.dimensions();
        let transform=tile_transform(rect.min,origin);
        // A changed mesh size gets a fresh entity so Bevy recomputes its AABB.
        // Ordinary chunk crossings only move the existing entity.
        if terrain.group.is_some_and(|(_,previous)|previous!=dim) {
            if let Some((e,_))=terrain.group.take(){commands.entity(e).despawn();terrain.retired+=1;}
        }
        if let Some((e,_))=terrain.group {
            commands.entity(e).insert(transform);
        } else {
            let e=commands.spawn((Mesh3d(meshes.add(rectangle_mesh(dim))),
                MeshMaterial3d(shared.material.clone()),transform)).id();
            terrain.group=Some((e,dim));
            terrain.spawned+=1;
        }
    } else {
        let (entering,leaving)=if changed_mode {
            (terrain.plan.resident().iter().copied().collect::<Vec<_>>(),Vec::new())
        } else if let Some(d)=delta {(d.entering,d.leaving)} else {(Vec::new(),Vec::new())};
        let mut pool=Vec::with_capacity(leaving.len());
        for c in leaving {if let Some(e)=terrain.entities.remove(&c){pool.push(e);}}
        for c in entering {
            let transform=tile_transform(c,origin);
            let e=if let Some(e)=pool.pop(){
                commands.entity(e).insert(transform);terrain.recycled+=1;e
            } else {
                terrain.spawned+=1;commands.spawn((Mesh3d(shared.mesh.clone()),
                    MeshMaterial3d(shared.material.clone()),transform)).id()
            };
            terrain.entities.insert(c,e);
        }
        for e in pool {commands.entity(e).despawn();terrain.retired+=1;}
        if rebased {
            for (&c,&e) in &terrain.entities {commands.entity(e).insert(tile_transform(c,origin));}
        }
        debug_assert_eq!(terrain.entities.len(),terrain.plan.resident().len());
    }
    if rebased{view.origin=Some(origin);}
    terrain.last_stream_ms=start.elapsed().as_secs_f64()*1000.0;
    terrain.peak_stream_ms=terrain.peak_stream_ms.max(terrain.last_stream_ms);
}

fn camera(view:Res<View>,options:Res<Options>,planet:Res<PlanetScene>,sky:Res<SkyClock>,
          mut windows:Query<&mut Window,With<PrimaryWindow>>,
          mut cameras:Query<(&mut Transform,&mut DistanceFog,&mut Projection,&mut Msaa),With<Flyer>>) {
    let settings=options.0;
    if options.is_changed(){
        for mut window in &mut windows {
            let present=if settings.vsync{PresentMode::Fifo}else{PresentMode::AutoNoVsync};
            if window.present_mode!=present{window.present_mode=present;}
        }
    }
    let pose=if let (Some(spec),Some(f))=(planet.spec,&planet.flight){
        let world=sky.0.body_to_inertial(f.position,settings.sky);
        let p=Vec3::from_array(world.map(|x|x as f32));
        let forward=Vec3::from_array(sky.0.body_to_inertial(f.forward(),settings.sky).map(|x|x as f32));
        let up=Vec3::from_array(sky.0.body_to_inertial(f.up(),settings.sky).map(|x|x as f32));
        let q=Transform::from_translation(p).looking_to(forward,up).rotation;
        let near=(f.altitude(spec)*0.0001).clamp(0.1,1000.0) as f32;
        let far=brume_native::astronomy::scene_far(world,spec,sky.0).max(2048.0).min(1e9) as f32;
        Some((p,q,near,far,SPACE,1.0e8,2.0e8))
    }else{
        view.origin.map(|origin|{
            let p=Vec3::from_array(view.flight.render_position(origin));
            let q=Quat::from_euler(EulerRot::YXZ,view.flight.yaw as f32,view.flight.pitch as f32,0.0);
            let reach=f32::from(RADII[settings.load])*CHUNK_SIZE as f32;
            let altitude=view.flight.y as f32;
            (p,q,0.1,1024.0,SKY,altitude.hypot(reach*0.68),altitude.hypot(reach*0.94))
        })
    };
    let Some((p,q,near,far,color,start,end))=pose else{return;};
    for(mut transform,mut fog,mut projection,mut msaa) in &mut cameras {
        if transform.translation!=p||transform.rotation!=q{transform.translation=p;transform.rotation=q;}
        if let Projection::Perspective(p)=&mut *projection{
            let fov=f32::from(settings.fov_degrees).to_radians();
            if p.fov!=fov{p.fov=fov;}
            if p.near!=near{p.near=near;}if p.far!=far{p.far=far;}
        }
        let target=if settings.msaa{Msaa::Sample4}else{Msaa::Off};
        if *msaa!=target{*msaa=target;}
        if fog.color!=color{fog.color=color;}
        let same=matches!(&fog.falloff,FogFalloff::Linear{start:a,end:b} if (*a-start).abs()<0.01&&(*b-end).abs()<0.01);
        if !same{fog.falloff=FogFalloff::Linear{start,end};}
    }
}
fn hud(time:Res<Time<Real>>,view:Res<View>,terrain:Res<Terrain>,options:Res<Options>,menu:Res<Menu>,
       mut stats:ResMut<FrameStats>,mut texts:Query<&mut Text,With<Hud>>,
       mut panels:Query<&mut Visibility,With<HudPanel>>,planet:Res<PlanetScene>,sky:Res<SkyClock>) {
    if options.is_changed()||menu.is_changed(){
        for mut v in &mut panels{*v=if options.0.hud&&!menu.open{Visibility::Inherited}else{Visibility::Hidden};}
    }
    let auto=if planet.active(){planet.auto}else{view.auto};
    let profile=(options.0,auto,planet.ready());
    if menu.open {
        if stats.sampled.is_some_and(|p|p!=profile){
            stats.history.clear();stats.latest=FrameSummary::default();stats.sampled=None;
        }
        stats.was_menu=true;return;
    }
    if stats.was_menu || stats.sampled!=Some(profile){stats.history.clear();stats.latest=FrameSummary::default();stats.elapsed=0.0;stats.was_menu=false;stats.sampled=Some(profile);}
    let dt=time.delta_secs_f64();
    stats.history.push(dt);stats.elapsed+=dt;
    if stats.elapsed<0.75{return;}
    stats.elapsed=0.0;stats.latest=stats.history.summary();
    if !options.0.hud{return;}
    let s=stats.latest;
    if planet.active(){
        let msg=planet.hud(s,options.0,sky.0);
        for mut text in &mut texts{if text.0!=msg{text.0=msg.clone();}}
        return;
    }
    let c=view.flight.chunk();let count=terrain.plan.resident().len();
    let instances=if options.0.grouped {usize::from(terrain.group.is_some())}else{terrain.entities.len()};
    let msg=format!(
        "BRUME RUST | 01 PRAIRIE | {:.0} FPS | 1% low {:.0} FPS\nFrame {:.2} ms | p95 {:.2} | p99 {:.2} | max {:.2} ms\nPosition {:.1} / {:.1} / {:.1} | Chunk {}, {}\n{} chunks logiques | {} instances terrain | {} triangles\nStreaming CPU dernier {:.3} ms | pic {:.3} ms\nVol {:.1} u/s | Horizon +/-{} | {}\nZQSD/WASD | Souris + clic droit | Espace/Ctrl | Maj\nF1/Echap : parametres | F2 : carte | F5 : retour | F6 : stress {} | F8 : trace",
        s.fps,s.low_1_fps,s.mean_ms,s.p95_ms,s.p99_ms,s.max_ms,
        view.flight.x,view.flight.y,view.flight.z,c.x,c.z,count,instances,instances*2,
        terrain.last_stream_ms,terrain.peak_stream_ms,view.motion.speed(),RADII[options.0.load],
        if options.0.vsync{"VSync"}else{"Sans VSync"},if view.auto{"ON"}else{"OFF"});
    for mut text in &mut texts{if text.0!=msg{text.0=msg.clone();}}
}

fn requests(mut requests:ResMut<Requests>,options:Res<Options>,mut menu:ResMut<Menu>,
            stats:Res<FrameStats>,terrain:Res<Terrain>,view:Res<View>,planet:Res<PlanetScene>,sky:Res<SkyClock>,mut exit:EventWriter<AppExit>) {
    if requests.save {
        requests.save=false;
        menu.status=match std::fs::write(SETTINGS_FILE,options.0.encode()){
            Ok(())=>"Parametres enregistres.".into(),Err(e)=>format!("Erreur sauvegarde : {e}")};
    }
    if requests.export {
        requests.export=false;
        let s=stats.history.summary();
        let c=options.0;
        let auto=if planet.active(){planet.auto}else{view.auto};
        if stats.sampled!=Some((c,auto,planet.ready()))||s.count==0{
            menu.status="Reprendre le vol avant d'exporter ces reglages.".into();
            println!("{}",menu.status);
        } else if planet.active(){
            menu.status=match std::fs::write(PLANET_TRACE_FILE,planet.trace(s,c,sky.0)){
                Ok(())=>format!("Trace exportee : {PLANET_TRACE_FILE}"),Err(e)=>format!("Erreur export : {e}")};
            println!("{}",menu.status);
        } else {
        let instances=if c.grouped{usize::from(terrain.group.is_some())}else{terrain.entities.len()};
        let report=format!("{{\"scenario\":\"flat-frame-timing-v2\",\"samples\":{},\"fps\":{:.3},\"mean_ms\":{:.3},\"p95_ms\":{:.3},\"p99_ms\":{:.3},\"max_ms\":{:.3},\"low_1_fps\":{:.3},\"low_01_fps\":{:.3},\"above_33_ms\":{},\"logical_chunks\":{},\"terrain_instances\":{},\"stream_last_cpu_ms\":{:.4},\"stream_peak_cpu_ms\":{:.4},\"radius\":{},\"speed\":{},\"boost_tenths\":{},\"smoothing_ms\":{},\"sensitivity_percent\":{},\"fov_degrees\":{},\"vsync\":{},\"msaa\":{},\"grouped\":{},\"stress_auto\":{},\"gpu_measured\":false,\"ram_measured\":false}}",
            s.count,s.fps,s.mean_ms,s.p95_ms,s.p99_ms,s.max_ms,s.low_1_fps,s.low_01_fps,s.above_33_ms,
            terrain.plan.resident().len(),instances,terrain.last_stream_ms,terrain.peak_stream_ms,RADII[c.load],
            c.speed,c.boost_tenths,c.smoothing_ms,c.sensitivity_percent,c.fov_degrees,c.vsync,c.msaa,c.grouped,view.auto);
        menu.status=match std::fs::write(TRACE_FILE,report){
            Ok(())=>format!("Trace exportee : {TRACE_FILE}"),Err(e)=>format!("Erreur export : {e}")};
        println!("{}",menu.status);
        }
    }
    if requests.quit {requests.quit=false;exit.send(AppExit::Success);}
}
