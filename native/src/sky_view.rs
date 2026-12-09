//! Decorative celestial spheres, actual directional light and body-fixed sky.
use bevy::{prelude::*,time::Real,window::PrimaryWindow};
use brume_native::{astronomy::{self,CelestialClock},planet};
use super::{Shared,menu::{Options,Menu},planet_view::PlanetScene,planet_material::PlanetMaterial};

#[derive(Resource,Default)]
pub(crate) struct Sky(pub CelestialClock);
#[derive(Component)]
pub(crate) enum Body { Sun,Moon }
#[derive(Component)]
pub(crate) struct SolarLight;

pub(crate) fn setup(mut commands:Commands,mut meshes:ResMut<Assets<Mesh>>,
                    mut materials:ResMut<Assets<StandardMaterial>>) {
    let sphere=meshes.add(Sphere::new(1.0).mesh().uv(32,18));
    let sun=materials.add(StandardMaterial{base_color:Color::srgb(1.0,0.96,0.82),unlit:true,
        fog_enabled:false,..default()});
    let moon=materials.add(StandardMaterial{base_color:Color::srgb(0.76,0.77,0.79),
        perceptual_roughness:1.0,reflectance:0.1,fog_enabled:false,..default()});
    commands.spawn((Body::Sun,Mesh3d(sphere.clone()),MeshMaterial3d(sun),
        Transform::default(),Visibility::Hidden));
    commands.spawn((Body::Moon,Mesh3d(sphere),MeshMaterial3d(moon),
        Transform::default(),Visibility::Hidden));
    commands.spawn((SolarLight,DirectionalLight{illuminance:0.0,shadows_enabled:false,
        color:Color::srgb(1.0,0.97,0.92),..default()},Transform::default(),Visibility::Hidden));
    commands.insert_resource(AmbientLight::NONE);
}

pub(crate) fn update(time:Res<Time<Real>>,menu:Res<Menu>,options:Res<Options>,
        windows:Query<&Window,With<PrimaryWindow>>,scene:Res<PlanetScene>,mut sky:ResMut<Sky>,
        shared:Res<Shared>,mut terrain_materials:ResMut<Assets<PlanetMaterial>>,
        mut bodies:Query<(&Body,&mut Transform,&mut Visibility),Without<SolarLight>>,
        mut lights:Query<(&mut DirectionalLight,&mut Transform,&mut Visibility),(With<SolarLight>,Without<Body>)>,
        mut clear:ResMut<ClearColor>) {
    let (Some(spec),Some(f))=(scene.spec,&scene.flight)else{
        for (_,_,mut v) in &mut bodies {if *v!=Visibility::Hidden{*v=Visibility::Hidden;}}
        for (mut light,_,mut v) in &mut lights {if light.illuminance!=0.0{light.illuminance=0.0;}if *v!=Visibility::Hidden{*v=Visibility::Hidden;}}
        if clear.0!=super::SKY{clear.0=super::SKY;}
        return;
    };
    let s=options.0.sky;
    // Keep astronomical time distinct from input smoothing and flight speed.
    // The existing pause menu/focus rule also pauses the celestial clock.
    if !menu.open&&scene.ready()&&windows.get_single().map(|w|w.focused).unwrap_or(false){
        sky.0.advance(time.delta_secs_f64(),s);
    }
    let sun=sky.0.sun_direction(s);
    let direction=Vec3::from_array(sun.map(|v|v as f32));
    let uniform=direction.extend(s.intensity() as f32);
    let shape=Vec4::new(spec.polar_ratio() as f32,0.0,0.0,0.0);
    // One shared material update, not one update or rebuild per chunk.
    if let Some(m)=terrain_materials.get(&shared.planet_material) {
        if m.sun!=uniform||m.shape!=shape {
            if let Some(m)=terrain_materials.get_mut(&shared.planet_material){m.sun=uniform;m.shape=shape;}
        }
    }
    let p=Vec3::from_array(f.position.map(|v|v as f32));
    let depth=astronomy::sky_depth(f.position,spec) as f32;
    let (moon_direction,moon_angular)=astronomy::moon_apparent(sky.0,f.position,spec,s);
    for (body,mut transform,mut visibility) in &mut bodies {
        let (visible,dir,dist,angular)=match body {
            Body::Sun=>(s.sun_visible,direction,depth,astronomy::SUN_ANGULAR_RADIUS as f32),
            Body::Moon=>(s.moon_visible,Vec3::from_array(moon_direction.map(|v|v as f32)),depth*0.65,moon_angular as f32),
        };
        let v=if visible{Visibility::Inherited}else{Visibility::Hidden};
        if *visibility!=v{*visibility=v;}
        if !visible{continue;}
        let position=p+dir*dist;
        let size=Vec3::splat(dist*angular);
        if transform.translation!=position||transform.scale!=size {
            transform.translation=position;transform.scale=size;
        }
    }
    for (mut light,mut transform,mut visibility) in &mut lights {
        // The visibility toggle affects the solar disk only.
        let lux=32_000.0*s.intensity() as f32;
        if light.illuminance!=lux{light.illuminance=lux;}
        if *visibility!=Visibility::Inherited{*visibility=Visibility::Inherited;}
        let up=if direction.y.abs()>0.99{Vec3::X}else{Vec3::Y};
        let q=Transform::default().looking_to(-direction,up).rotation;
        if transform.rotation!=q{transform.rotation=q;}
    }
    // Simple sky color proxy, no atmosphere, scattering or extra light source.
    let elevation=planet::dot(f.up(),sun);
    let daylight=((elevation+0.12)/0.42).clamp(0.0,1.0)*s.intensity().min(1.0);
    let air=(1.0-f.altitude(spec).max(0.0)/(spec.radius() as f64*0.55)).clamp(0.0,1.0);
    let a=(daylight*air) as f32;
    let color=Color::srgb(0.025+0.48*a,0.035+0.60*a,0.055+0.72*a);
    if clear.0!=color{clear.0=color;}
}
