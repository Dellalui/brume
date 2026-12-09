//! GPU smoke: repeat the same body-local view at day/night, then compare
//! the same orbital view with/without the optional atmospheric shell.
use bevy::{
    app::AppExit,
    prelude::*,
    render::view::screenshot::{Screenshot,ScreenshotCaptured},
    time::Real,
};
use brume_native::{planet,astronomy::{self,CelestialClock,SkySettings}};
use super::{planet_view::PlanetScene,sky_view::Sky,menu::Options};
#[derive(Resource)]
pub(crate) struct Smoke {
    enabled:bool,frames:u32,elapsed:f64,requested:bool,
    stage:u8,day_luma:f64,orbital_pixels:Vec<u8>,solar_pixels:Vec<u8>,full_moon_luma:f64,
}
impl Smoke {
    pub fn new(enabled:bool)->Self{Self{enabled,frames:0,elapsed:0.0,requested:false,stage:0,day_luma:0.0,orbital_pixels:Vec::new(),solar_pixels:Vec::new(),full_moon_luma:0.0}}
    pub fn enabled(&self)->bool{self.enabled}
    fn next(&mut self){self.stage+=1;self.frames=0;self.requested=false;}
}
pub(crate) fn capture(mut commands:Commands,mut smoke:ResMut<Smoke>,planet:Res<PlanetScene>,
                      time:Res<Time<Real>>) {
    if !smoke.enabled{return;}
    smoke.elapsed+=time.delta_secs_f64();
    assert!(smoke.elapsed<180.0,"planet GPU smoke timed out");
    if !planet.active()||!planet.ready()||smoke.requested{return;}
    smoke.frames+=1;
    if smoke.frames<90{return;}
    smoke.requested=true;
    commands.spawn(Screenshot::primary_window()).observe(check_pixels);
}
// Test poses are expressed in the inertial frame, then converted to the
// same body-local flight state that is used by ordinary exploration.
fn aim(scene:&mut PlanetScene,clock:CelestialClock,settings:SkySettings,observer:[f64;3],target:[f64;3]){
    let f=scene.flight.as_mut().expect("planet camera");
    f.position=clock.inertial_to_body(observer,settings);
    let forward=planet::unit(clock.inertial_to_body(planet::sub(target,observer),settings));
    let up=f.up();let vertical=planet::dot(forward,up).clamp(-1.0,1.0);
    f.heading=planet::unit(planet::sub(forward,planet::scale(up,vertical)));
    f.pitch=vertical.asin().clamp(-1.54,1.54);f.stop();f.falling=false;
    assert!(planet::dot(f.forward(),forward)>0.99999,"smoke camera must point at target");
}
fn aim_moon(scene:&mut PlanetScene,clock:CelestialClock,settings:SkySettings){
    let spec=scene.spec.unwrap();let center=clock.moon_offset(spec);
    let radius=astronomy::scale_reference(astronomy::MOON_RADIUS_M,spec);
    let earthward=planet::unit(planet::scale(center,-1.0));
    let observer=planet::add(planet::add(center,planet::scale(earthward,40.0*radius)),[0.0,0.0,4.0*radius]);
    aim(scene,clock,settings,observer,center);
}
fn check_pixels(trigger:Trigger<ScreenshotCaptured>,mut exit:EventWriter<AppExit>,
                mut smoke:ResMut<Smoke>,mut sky:ResMut<Sky>,mut scene:ResMut<PlanetScene>,
                mut options:ResMut<Options>) {
    let image=trigger.event().0.clone().try_into_dynamic().expect("convert GPU readback").to_rgb8();
    let(w,h)=image.dimensions();
    let mut count=0_u64;let mut total=0_u64;let mut luma=0.0;
    for y in h/2..h {for x in w/8..w*7/8 {
        let [r,g,b]=image.get_pixel(x,y).0;
        if u16::from(g)>u16::from(b)+8 && u16::from(g)+5>=u16::from(r) && g>25 {count+=1;}
        luma+=0.2126*f64::from(r)+0.7152*f64::from(g)+0.0722*f64::from(b);
        total+=1;
    }}
    let coverage=count as f64/total.max(1) as f64;
    let mean=luma/total.max(1) as f64;
    match smoke.stage{
        0=>{
            image.save("stress-planet-smoke.jpg").expect("save day screenshot");
            println!("BRUME_PLANET_GPU_SMOKE grass_coverage={coverage:.4} size={w}x{h}");
            assert!(coverage>=0.15,"planet surface not visibly rendered: {coverage:.3}");
            smoke.day_luma=mean;
            sky.0.spin_angle=std::f64::consts::PI;
            smoke.next();
        }
        1=>{
            image.save("stress-planet-night.jpg").expect("save night screenshot");
            let day=smoke.day_luma;
            println!("BRUME_PLANET_NIGHT_SMOKE day={day:.3} night={mean:.3} size={w}x{h}");
            assert!(mean<day*0.65,"night view did not darken sufficiently: {mean} vs {day}");
            // Observe the entire globe at a distance. Same pose for both shell captures.
            sky.0.spin_angle=0.0;
            let radius=scene.spec.unwrap().radius() as f64;
            let f=scene.flight.as_mut().unwrap();
            f.position=planet::scale(f.up(),4.0*radius);f.pitch=-1.54;
            options.0.sky.atmosphere=false;
            smoke.next();
        }
        2=>{
            image.save("stress-planet-vacuum.jpg").expect("save vacuum screenshot");
            smoke.orbital_pixels=image.into_raw();
            options.0.sky.atmosphere=true;
            smoke.next();
        }
        3=>{
            image.save("stress-planet-atmosphere.jpg").expect("save atmosphere screenshot");
            assert_eq!(image.as_raw().len(),smoke.orbital_pixels.len());
            let mut changed=0usize;
            for (a,b) in image.as_raw().chunks_exact(3).zip(smoke.orbital_pixels.chunks_exact(3)){
                if i16::from(a[2])-i16::from(b[2])>=5 && a[2]>a[0]{changed+=1;}
            }
            println!("BRUME_PLANET_ATMOSPHERE_SMOKE blue_pixels={changed}");
            assert!(changed>=20,"localized atmospheric scattering not visible: {changed}");
            // Compare the same physical solar disk with and without glow.
            options.0.sky.atmosphere=false;
            options.0.sky.solar_glow=false;
            sky.0=CelestialClock::default();
            let spec=scene.spec.unwrap();
            aim(&mut scene,sky.0,options.0.sky,[0.0,0.0,4.0*spec.radius() as f64],sky.0.sun_offset(spec));
            smoke.next();
        }
        4=>{
            image.save("stress-sun-disk.jpg").expect("save disk screenshot");
            let mut bright=0usize;
            for y in h/2-4..=h/2+4 {for x in w/2-4..=w/2+4 {
                if image.get_pixel(x,y).0[0]>180{bright+=1;}
            }}
            assert!(bright>=4,"physical solar disk absent from view");
            smoke.solar_pixels=image.into_raw();
            options.0.sky.solar_glow=true;
            smoke.next();
        }
        5=>{
            image.save("stress-sun-glow.jpg").expect("save solar halo screenshot");
            assert_eq!(image.as_raw().len(),smoke.solar_pixels.len());
            let mut glow_pixels=0usize;
            for y in h/2-18..=h/2+18 {for x in w/2-18..=w/2+18 {
                let r2=(x as i32-w as i32/2).pow(2)+(y as i32-h as i32/2).pow(2);
                if !(25..=256).contains(&r2){continue;}
                let i=((y*w+x)*3) as usize;
                if i16::from(image.as_raw()[i])-i16::from(smoke.solar_pixels[i])>=8{glow_pixels+=1;}
            }}
            println!("BRUME_SOLAR_GLOW_SMOKE halo_pixels={glow_pixels}");
            assert!(glow_pixels>=20,"solar optical halo not visibly rendered: {glow_pixels}");
            // Hide only the solar disk so it cannot contaminate the lunar
            // phase capture. Its physical light is still enabled.
            options.0.sky.solar_glow=false;
            options.0.sky.sun_visible=false;
            sky.0.moon_angle=std::f64::consts::PI-1.15;
            aim_moon(&mut scene,sky.0,options.0.sky);
            smoke.next();
        }
        6|7=>{
            let mut luma=0.0;let mut total=0.0;
            for y in h/2-4..=h/2+4 {for x in w/2-4..=w/2+4{
                let [r,g,b]=image.get_pixel(x,y).0;
                luma+=0.2126*f64::from(r)+0.7152*f64::from(g)+0.0722*f64::from(b);
                total+=1.0;
            }}
            let center=luma/total;
            if smoke.stage==6{
                image.save("stress-moon-full.jpg").expect("save full moon");
                assert!(center>100.0,"sunlit lunar face not visibly rendered: {center}");
                smoke.full_moon_luma=center;
                sky.0.moon_angle=-1.15;
                aim_moon(&mut scene,sky.0,options.0.sky);
                smoke.next();
            }else{
                image.save("stress-moon-new.jpg").expect("save new moon");
                println!("BRUME_LUNAR_PHASE_SMOKE full={:.3} new={center:.3}",smoke.full_moon_luma);
                assert!(center>5.0&&center<smoke.full_moon_luma*0.65,"lunar phase/earthshine not visible: {center}");
                exit.send(AppExit::Success);
            }
        }
        _=>unreachable!(),
    }
}
