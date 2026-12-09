//! Real celestial positions in Earth-centred, non-rotating render axes.
//! The heliocentric translations remain f64 in the core. Only the common
//! Earth translation is subtracted; terrain and its attached camera rotate.
use bevy::{prelude::*,time::Real,window::PrimaryWindow,core_pipeline::bloom::{Bloom,BloomCompositeMode,BloomPrefilter}};
use brume_native::{astronomy::{self,CelestialClock,SkySettings},planet};
use super::{Shared,menu::{Options,Menu},planet_view::{PlanetScene,PlanetRoot},planet_material::PlanetMaterial,celestial_material::{CelestialMaterial,HaloMaterial}};

#[derive(Resource,Default)]
pub(crate) struct Sky(pub CelestialClock,pub SkySettings);
#[derive(Component)]
pub(crate) enum Body { Sun,Moon }
#[derive(Component)]
pub(crate) struct SolarLight;
#[derive(Component)]
pub(crate) struct SolarHalo;

pub(crate) fn body_rotation(clock:CelestialClock,settings:SkySettings)->Quat {
    Quat::from_rotation_z(-settings.tilt() as f32)*Quat::from_rotation_y(clock.spin_angle as f32)
}
pub(crate) fn lunar_rotation(clock:CelestialClock,spec:planet::PlanetSpec)->Quat{
    let [x,y,z]=clock.moon_axes(spec).map(|v|Vec3::from_array(v.map(|n|n as f32)));
    Quat::from_mat3(&Mat3::from_cols(x,y,z)).normalize()
}
pub(crate) fn setup(mut commands:Commands,mut meshes:ResMut<Assets<Mesh>>,
                    mut materials:ResMut<Assets<CelestialMaterial>>,mut halos:ResMut<Assets<HaloMaterial>>) {
    let sphere=meshes.add(Sphere::new(1.0).mesh().uv(64,32));
    let sun=materials.add(CelestialMaterial{params:Vec4::Y,sun_position:Vec4::X});
    let moon=materials.add(CelestialMaterial{params:Vec4::new(1.0,1.0,0.0,0.0),sun_position:Vec4::X});
    commands.spawn((SolarHalo,Mesh3d(meshes.add(Rectangle::new(2.0,2.0))),
        MeshMaterial3d(halos.add(HaloMaterial{intensity:Vec4::X})),
        Transform::default(),Visibility::Hidden));
    commands.spawn((Body::Sun,Mesh3d(sphere.clone()),MeshMaterial3d(sun),
        Transform::default(),Visibility::Hidden));
    commands.spawn((Body::Moon,Mesh3d(sphere),MeshMaterial3d(moon),
        Transform::default(),Visibility::Hidden));
    commands.spawn((SolarLight,DirectionalLight{illuminance:0.0,shadows_enabled:false,
        color:Color::srgb(1.0,0.97,0.92),..default()},Transform::default(),Visibility::Hidden));
    commands.insert_resource(AmbientLight::NONE);
}

pub(crate) fn advance(time:Res<Time<Real>>,menu:Res<Menu>,options:Res<Options>,
        windows:Query<&Window,With<PrimaryWindow>>,mut scene:ResMut<PlanetScene>,mut sky:ResMut<Sky>,
        mut roots:Query<&mut Transform,With<PlanetRoot>>) {
    if !scene.active(){return;}
    let s=options.0.sky;
    let previous=sky.0;
    let previous_settings=sky.1;
    if !menu.open&&scene.ready()&&windows.get_single().map(|w|w.focused).unwrap_or(false){
        sky.0.advance(time.delta_secs_f64(),s);
    }
    // H releases the observer from the spinning frame. Preserve its
    // geocentric inertial pose as the body turns, without a camera teleport.
    if scene.inertial_view && (previous.spin_angle!=sky.0.spin_angle||previous_settings.tilt_centideg!=s.tilt_centideg) {
        if let Some(f)=&mut scene.flight{
            f.position=sky.0.inertial_to_body(previous.body_to_inertial(f.position,previous_settings),s);
            f.heading=planet::unit(sky.0.inertial_to_body(previous.body_to_inertial(f.heading,previous_settings),s));
        }
    }
    sky.1=s;
    let q=body_rotation(sky.0,s);
    for mut root in &mut roots{if root.rotation!=q{root.rotation=q;}}
}

pub(crate) fn update(options:Res<Options>,scene:Res<PlanetScene>,sky:Res<Sky>,
        shared:Res<Shared>,mut terrain_materials:ResMut<Assets<PlanetMaterial>>,
        mut disks:ResMut<Assets<CelestialMaterial>>,mut halo_materials:ResMut<Assets<HaloMaterial>>,
        mut bodies:Query<(&Body,&mut Transform,&mut Visibility,&MeshMaterial3d<CelestialMaterial>),(Without<SolarLight>,Without<SolarHalo>)>,
        mut lights:Query<(&mut DirectionalLight,&mut Transform,&mut Visibility),(With<SolarLight>,Without<Body>,Without<SolarHalo>)>,
        mut halos:Query<(&mut Transform,&mut Visibility,&MeshMaterial3d<HaloMaterial>),(With<SolarHalo>,Without<Body>,Without<SolarLight>)>,
        mut clear:ResMut<ClearColor>) {
    let Some(spec)=scene.spec else{
        for (_,_,mut v,_) in &mut bodies {if *v!=Visibility::Hidden{*v=Visibility::Hidden;}}
        for (_,mut v,_) in &mut halos{if *v!=Visibility::Hidden{*v=Visibility::Hidden;}}
        for (mut light,_,mut v) in &mut lights {if light.illuminance!=0.0{light.illuminance=0.0;}if *v!=Visibility::Hidden{*v=Visibility::Hidden;}}
        if clear.0!=super::SKY{clear.0=super::SKY;}
        return;
    };
    let s=options.0.sky;
    let direction=Vec3::from_array(sky.0.sun_inertial().map(|v|v as f32));
    let local_sun=Vec3::from_array(sky.0.sun_direction(s).map(|v|v as f32));
    let uniform=local_sun.extend(s.intensity() as f32);
    let shape=Vec4::new(spec.polar_ratio() as f32,0.0,0.0,0.0);
    let inverse=Vec4::from_array(body_rotation(sky.0,s).inverse().to_array());
    let moon_dir=planet::unit(sky.0.moon_position(spec,s));
    let moon=Vec3::from_array(moon_dir.map(|v|v as f32)).extend(sky.0.moon_ground_light(spec,s) as f32);
    let sun_position=Vec3::from_array(sky.0.sun_offset(spec).map(|v|v as f32));
    if let Some(m)=terrain_materials.get(&shared.planet_material) {
        if m.sun!=uniform||m.shape!=shape||m.inverse_rotation!=inverse||m.moon!=moon {
            if let Some(m)=terrain_materials.get_mut(&shared.planet_material){
                m.sun=uniform;m.shape=shape;m.inverse_rotation=inverse;m.moon=moon;
            }
        }
    }
    for (body,mut transform,mut visibility,handle) in &mut bodies {
        let (visible,position,radius)=match body {
            Body::Sun=>(s.sun_visible,sky.0.sun_offset(spec),astronomy::scale_reference(astronomy::SUN_RADIUS_M,spec)),
            Body::Moon=>(s.moon_visible,sky.0.moon_offset(spec),astronomy::scale_reference(astronomy::MOON_RADIUS_M,spec)),
        };
        let v=if visible{Visibility::Inherited}else{Visibility::Hidden};
        if *visibility!=v{*visibility=v;}
        let position=Vec3::from_array(position.map(|v|v as f32));
        let size=Vec3::splat(radius as f32);
        let rotation=match body{Body::Sun=>Quat::IDENTITY,Body::Moon=>lunar_rotation(sky.0,spec)};
        if transform.translation!=position||transform.scale!=size||transform.rotation!=rotation {
            transform.translation=position;transform.scale=size;transform.rotation=rotation;
        }
        let params=match body{
            Body::Sun=>Vec4::new(0.0,s.intensity() as f32,0.0,0.0),
            Body::Moon=>Vec4::new(1.0,s.intensity() as f32,sky.0.moon_earthshine(spec,s) as f32,0.0),
        };
        let sun=sun_position.extend(0.0);
        if disks.get(&handle.0).is_some_and(|m|m.params!=params||m.sun_position!=sun){
            if let Some(m)=disks.get_mut(&handle.0){m.params=params;m.sun_position=sun;}
        }
    }
    let observer=scene.flight.as_ref().map(|f|sky.0.body_to_inertial(f.position,s)).unwrap_or([0.0;3]);
    let observer=Vec3::from_array(observer.map(|v|v as f32));
    let radius=astronomy::scale_reference(astronomy::SUN_RADIUS_M,spec) as f32;
    let distance=observer.distance(sun_position);
    for (mut t,mut visibility,handle) in &mut halos{
        let visible=s.sun_visible&&s.solar_glow&&s.intensity()>0.0&&distance>radius*1.05;
        let wanted=if visible{Visibility::Inherited}else{Visibility::Hidden};
        if *visibility!=wanted{*visibility=wanted;}
        if !visible{continue;}
        // The optical quad is centred on the physical star, facing the
        // observer. Its depth remains behind the visible solar disk.
        let dir=(observer-sun_position).normalize();
        let up=if dir.y.abs()>0.99{Vec3::X}else{Vec3::Y};
        let rotation=Transform::default().looking_to(-dir,up).rotation;
        let scale=Vec3::splat(radius*astronomy::SOLAR_HALO_RADII as f32);
        if t.translation!=sun_position||t.rotation!=rotation||t.scale!=scale{
            t.translation=sun_position;t.rotation=rotation;t.scale=scale;
        }
        let intensity=Vec4::new(s.intensity() as f32,0.0,0.0,0.0);
        if halo_materials.get(&handle.0).is_some_and(|m|m.intensity!=intensity){
            if let Some(m)=halo_materials.get_mut(&handle.0){m.intensity=intensity;}
        }
    }
    for (mut light,mut transform,mut visibility) in &mut lights {
        let lux=32_000.0*s.intensity() as f32;
        if light.illuminance!=lux{light.illuminance=lux;}
        if *visibility!=Visibility::Inherited{*visibility=Visibility::Inherited;}
        let up=if direction.y.abs()>0.99{Vec3::X}else{Vec3::Y};
        let q=Transform::default().looking_to(-direction,up).rotation;
        if transform.rotation!=q{transform.rotation=q;}
    }
    // Vacuum remains vacuum even during daytime. The optional localized
    // shell is handled by a separate material, never by a sky-color trick.
    if clear.0!=super::SPACE{clear.0=super::SPACE;}
}

/// Full-screen glow is opt-out and only allocated for the planetary camera.
/// The localized optical halo uses the same setting. Terrain/atmosphere
/// colors keep their existing linear-to-display path (no new tonemapper).
pub(crate) fn bloom(mut commands:Commands,scene:Res<PlanetScene>,options:Res<Options>,
        mut cameras:Query<(Entity,&mut Camera,Option<&Bloom>),With<super::Flyer>>){
    let enable=scene.active()&&options.0.sky.solar_glow;
    for (entity,mut camera,bloom) in &mut cameras{
        if camera.hdr!=enable{camera.hdr=enable;}
        match (enable,bloom.is_some()){
            (true,false)=>{commands.entity(entity).insert(Bloom{
                intensity:0.095,low_frequency_boost:0.25,high_pass_frequency:0.8,
                prefilter:BloomPrefilter{threshold:1.0,threshold_softness:0.25},
                composite_mode:BloomCompositeMode::Additive,max_mip_dimension:256,uv_offset:0.008,
                ..Bloom::NATURAL
            });}
            (false,true)=>{commands.entity(entity).remove::<Bloom>();}
            _=>{}
        }
    }
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test] fn lunar_mesh_orientation_keeps_local_face_towards_earth(){
        let p=planet::PlanetSpec::new(64).unwrap();let mut c=CelestialClock::default();
        for i in 0..360{
            c.moon_angle=f64::from(i).to_radians();
            let q=lunar_rotation(c,p);
            let earth=Vec3::from_array(planet::unit(planet::scale(c.moon_offset(p),-1.0)).map(|v|v as f32));
            assert!((q*Vec3::Z-earth).length()<1e-5);
            assert!((q.length()-1.0).abs()<1e-5);
        }
    }
    #[test] fn render_quaternion_matches_core_frame(){
        let mut c=CelestialClock::default();c.spin_angle=1.23;
        let s=SkySettings::default();let v=[2.0,-3.0,4.0];
        let q=body_rotation(c,s);
        let expected=Vec3::from_array(c.body_to_inertial(v,s).map(|v|v as f32));
        assert!((q*Vec3::from_array(v.map(|v|v as f32))-expected).length()<1e-5);
    }
}
