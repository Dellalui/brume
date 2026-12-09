//! Real celestial positions in Earth-centred, non-rotating render axes.
//! The heliocentric translations remain f64 in the core. Only the common
//! Earth translation is subtracted; terrain and its attached camera rotate.
use bevy::{prelude::*,time::Real,window::PrimaryWindow};
use brume_native::{astronomy::{self,CelestialClock,SkySettings},planet};
use super::{Shared,menu::{Options,Menu},planet_view::{PlanetScene,PlanetRoot},planet_material::PlanetMaterial};

#[derive(Resource,Default)]
pub(crate) struct Sky(pub CelestialClock,pub SkySettings);
#[derive(Component)]
pub(crate) enum Body { Sun,Moon }
#[derive(Component)]
pub(crate) struct SolarLight;

pub(crate) fn body_rotation(clock:CelestialClock,settings:SkySettings)->Quat {
    Quat::from_rotation_z(-settings.tilt() as f32)*Quat::from_rotation_y(clock.spin_angle as f32)
}
pub(crate) fn setup(mut commands:Commands,mut meshes:ResMut<Assets<Mesh>>,
                    mut materials:ResMut<Assets<StandardMaterial>>) {
    let sphere=meshes.add(Sphere::new(1.0).mesh().uv(64,32));
    let sun=materials.add(StandardMaterial{base_color:Color::srgb(1.0,0.96,0.82),unlit:true,
        fog_enabled:false,..default()});
    // A very small visible earthshine floor, not another scene light.
    let moon=materials.add(StandardMaterial{base_color:Color::srgb(0.76,0.77,0.79),
        emissive:LinearRgba::new(0.012,0.014,0.018,1.0),
        perceptual_roughness:1.0,reflectance:0.1,fog_enabled:false,..default()});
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
        mut bodies:Query<(&Body,&mut Transform,&mut Visibility),Without<SolarLight>>,
        mut lights:Query<(&mut DirectionalLight,&mut Transform,&mut Visibility),(With<SolarLight>,Without<Body>)>,
        mut clear:ResMut<ClearColor>) {
    let Some(spec)=scene.spec else{
        for (_,_,mut v) in &mut bodies {if *v!=Visibility::Hidden{*v=Visibility::Hidden;}}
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
    if let Some(m)=terrain_materials.get(&shared.planet_material) {
        if m.sun!=uniform||m.shape!=shape||m.inverse_rotation!=inverse {
            if let Some(m)=terrain_materials.get_mut(&shared.planet_material){
                m.sun=uniform;m.shape=shape;m.inverse_rotation=inverse;
            }
        }
    }
    for (body,mut transform,mut visibility) in &mut bodies {
        let (visible,position,radius)=match body {
            Body::Sun=>(s.sun_visible,sky.0.sun_offset(spec),astronomy::scale_reference(astronomy::SUN_RADIUS_M,spec)),
            Body::Moon=>(s.moon_visible,sky.0.moon_offset(spec),astronomy::scale_reference(astronomy::MOON_RADIUS_M,spec)),
        };
        let v=if visible{Visibility::Inherited}else{Visibility::Hidden};
        if *visibility!=v{*visibility=v;}
        let position=Vec3::from_array(position.map(|v|v as f32));
        let size=Vec3::splat(radius as f32);
        if transform.translation!=position||transform.scale!=size {
            transform.translation=position;transform.scale=size;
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

#[cfg(test)]
mod tests{
    use super::*;
    #[test] fn render_quaternion_matches_core_frame(){
        let mut c=CelestialClock::default();c.spin_angle=1.23;
        let s=SkySettings::default();let v=[2.0,-3.0,4.0];
        let q=body_rotation(c,s);
        let expected=Vec3::from_array(c.body_to_inertial(v,s).map(|v|v as f32));
        assert!((q*Vec3::from_array(v.map(|v|v as f32))-expected).length()<1e-5);
    }
}
