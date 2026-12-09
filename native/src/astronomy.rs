//! Small deterministic celestial clock. All positions are in the rotating
//! body's local frame: terrain and camera stay stable as the sky changes.
use crate::planet::{self, PlanetSpec};
use std::f64::consts::TAU;

pub const EARTH_SIDEREAL_SECONDS:f64=86_164.0905;
pub const MOON_ORBIT_SECONDS:f64=27.3217*86_400.0;
pub const EARTH_FLATTENING:f64=1.0/298.257_223_563;
pub const TIME_RATES:[u32;7]=[1,10,60,600,3600,21600,86400];
pub const SPIN_RATES:[u16;7]=[0,25,50,100,200,300,500];
pub const SUN_ANGULAR_RADIUS:f64=0.00465;
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub struct SkySettings {
    pub spin:usize, pub time_rate:usize, pub paused:bool,
    pub tilt_centideg:u16, pub shape_percent:u16, pub intensity_percent:u16,
    pub sun_visible:bool, pub moon_visible:bool,
}
impl Default for SkySettings {
    fn default()->Self {Self{spin:3,time_rate:0,paused:false,tilt_centideg:2344,
        shape_percent:100,intensity_percent:100,sun_visible:true,moon_visible:true}}
}
impl SkySettings {
    pub fn spin_ratio(self)->f64 {f64::from(SPIN_RATES[self.spin.min(SPIN_RATES.len()-1)])/100.0}
    pub fn time_multiplier(self)->f64 {f64::from(TIME_RATES[self.time_rate.min(TIME_RATES.len()-1)])}
    pub fn flattening_ppm(self)->u32 {
        // Illustrative slow-rotation approximation: f scales as omega^2.
        // Clamp the experimental shape, not the physical cell dimensions.
        (1e6*EARTH_FLATTENING*self.spin_ratio().powi(2)*f64::from(self.shape_percent)/100.0)
            .round().clamp(0.0,150_000.0) as u32
    }
    pub fn intensity(self)->f64 {f64::from(self.intensity_percent)/100.0}
    pub fn tilt(self)->f64 {(f64::from(self.tilt_centideg)/100.0).to_radians()}
}
#[derive(Clone,Copy,Debug,Default)]
pub struct CelestialClock { pub simulated_seconds:f64, pub spin_angle:f64, pub moon_angle:f64 }
fn rotate_y(v:[f64;3],a:f64)->[f64;3] {
    let(s,c)=a.sin_cos();[c*v[0]+s*v[2],v[1],-s*v[0]+c*v[2]]
}
impl CelestialClock {
    pub fn advance(&mut self,real_seconds:f64,settings:SkySettings) {
        if settings.paused||!real_seconds.is_finite()||real_seconds<=0.0{return;}
        let dt=real_seconds*settings.time_multiplier();
        if !dt.is_finite(){return;}
        self.simulated_seconds+=dt;
        self.spin_angle=(self.spin_angle+TAU*(dt/EARTH_SIDEREAL_SECONDS)*settings.spin_ratio()).rem_euclid(TAU);
        self.moon_angle=(self.moon_angle+TAU*dt/MOON_ORBIT_SECONDS).rem_euclid(TAU);
    }
    pub fn sun_direction(self,settings:SkySettings)->[f64;3] {
        let(s,c)=settings.tilt().sin_cos();
        // Fixed Sun in the inertial frame, viewed in the rotating body frame.
        // Reference season is fixed; no annual orbit in this prototype.
        rotate_y([c,s,0.0],-self.spin_angle)
    }
    pub fn moon_position(self,spec:PlanetSpec,settings:SkySettings)->[f64;3] {
        let(s,c)=settings.tilt().sin_cos();
        let(a,b)=(self.moon_angle+1.15).sin_cos();
        planet::scale(rotate_y([c*b,s*b,a],-self.spin_angle),spec.radius() as f64*60.3)
    }
    pub fn sunlight(self,up:[f64;3],settings:SkySettings)->f64 {
        planet::dot(planet::unit(up),self.sun_direction(settings)).max(0.0)*settings.intensity()
    }
}
/// Decorative sky objects preserve apparent angular radii, not actual travel distances.
pub fn sky_depth(position:[f64;3],spec:PlanetSpec)->f64 {
    (planet::length(position)+spec.radius() as f64+100.0).clamp(512.0,20_000_000.0)
}
pub fn moon_apparent(clock:CelestialClock,observer:[f64;3],spec:PlanetSpec,settings:SkySettings)->([f64;3],f64){
    let delta=planet::sub(clock.moon_position(spec,settings),observer);
    let distance=planet::length(delta);
    let dir=if distance>1e-8{planet::scale(delta,1.0/distance)}else{[1.0,0.0,0.0]};
    // Near the decorative Moon, cap angular size; this is not a landable body.
    (dir,(0.2725*spec.radius() as f64/distance.max(1e-8)).clamp(0.00001,0.12))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn earth_preset_real_time_and_flattening(){
        let s=SkySettings::default();assert_eq!(s.spin_ratio(),1.0);assert_eq!(s.time_multiplier(),1.0);
        assert_eq!(s.flattening_ppm(),3353);
        let mut clock=CelestialClock::default();clock.advance(EARTH_SIDEREAL_SECONDS,s);
        assert!(clock.spin_angle.abs()<1e-10);
        assert_eq!(clock.simulated_seconds,EARTH_SIDEREAL_SECONDS);
    }
    #[test] fn pause_and_time_acceleration_do_not_change_shape(){
        let mut s=SkySettings::default();let mut c=CelestialClock::default();
        s.paused=true;c.advance(10.0,s);assert_eq!(c.simulated_seconds,0.0);
        s.paused=false;s.time_rate=4;c.advance(1.0,s);assert_eq!(c.simulated_seconds,3600.0);
        assert_eq!(s.flattening_ppm(),3353);
    }
    #[test] fn spin_change_preserves_phase_and_deformation_is_bounded(){
        let mut s=SkySettings::default();let mut c=CelestialClock::default();
        c.advance(123.0,s);let phase=c.spin_angle;
        s.spin=0;c.advance(1000.0,s);assert_eq!(c.spin_angle,phase);assert_eq!(s.flattening_ppm(),0);
        s.spin=4;assert!((s.flattening_ppm() as i32-13411).abs()<=1);
        s.spin=6;s.shape_percent=1000;assert_eq!(s.flattening_ppm(),150000);
    }
    #[test] fn daylight_reaches_night_and_lunar_orbit_is_closed(){
        let s=SkySettings::default();let mut c=CelestialClock::default();let p=PlanetSpec::new(64).unwrap();
        assert!(c.sunlight([1.0,0.0,0.0],s)>0.8);
        c.advance(EARTH_SIDEREAL_SECONDS/2.0,s);assert_eq!(c.sunlight([1.0,0.0,0.0],s),0.0);
        let mut stopped=s;stopped.spin=0;let mut c=CelestialClock::default();
        let before=c.moon_position(p,stopped);c.advance(MOON_ORBIT_SECONDS,stopped);
        assert!(planet::length(planet::sub(before,c.moon_position(p,stopped)))<1e-8);
        assert!((planet::length(before)-60.3*64.0).abs()<1e-8);
    }
    #[test] fn apparent_disk_is_finite_and_toggle_does_not_extinguish_sun(){
        let p=PlanetSpec::new(64).unwrap();let mut s=SkySettings::default();let c=CelestialClock::default();
        let (_,angle)=moon_apparent(c,[0.0,0.0,0.0],p,s);
        assert!((angle-0.2725/60.3).abs()<1e-10);
        let light=c.sunlight([1.0,0.0,0.0],s);
        s.sun_visible=false;assert_eq!(c.sunlight([1.0,0.0,0.0],s),light);
        let (d,a)=moon_apparent(c,c.moon_position(p,s),p,s);
        assert!(d.iter().all(|v|v.is_finite())&&a.is_finite());
    }
}
