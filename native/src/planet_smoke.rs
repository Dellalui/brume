//! Opt-in GPU smoke test. Wait for surface installation, then read the
//! actual rendered window back and verify a substantial grass-colored region.
use bevy::{
    app::AppExit,
    prelude::*,
    render::view::screenshot::{Screenshot,ScreenshotCaptured},
    time::Real,
};
use super::planet_view::PlanetScene;
#[derive(Resource)]
pub(crate) struct Smoke { enabled:bool, frames:u32, elapsed:f64, requested:bool }
impl Smoke {
    pub fn new(enabled:bool)->Self{Self{enabled,frames:0,elapsed:0.0,requested:false}}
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
fn check_pixels(trigger:Trigger<ScreenshotCaptured>,mut exit:EventWriter<AppExit>) {
    let image=trigger.event().0.clone().try_into_dynamic().expect("convert GPU readback").to_rgb8();
    image.save("stress-planet-smoke.jpg").expect("save GPU screenshot");
    let(w,h)=image.dimensions();
    let mut count=0_u64;let mut total=0_u64;
    for y in h/2..h {for x in w/8..w*7/8 {
        let [r,g,b]=image.get_pixel(x,y).0;
        if u16::from(g)>u16::from(b)+8 && u16::from(g)+5>=u16::from(r) && g>25 {count+=1;}
        total+=1;
    }}
    let coverage=count as f64/total.max(1) as f64;
    println!("BRUME_PLANET_GPU_SMOKE grass_coverage={coverage:.4} size={w}x{h}");
    assert!(coverage>=0.15,"planet surface not visibly rendered: {coverage:.3}");
    exit.send(AppExit::Success);
}
