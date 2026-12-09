//! Deterministic circular orbital model and explicit body/inertial frames.
//! All astronomical distances use Earth reference ratios, not camera proxies.
use crate::planet::{self, PlanetSpec};
use std::f64::consts::TAU;

pub const EARTH_SIDEREAL_SECONDS:f64=86_164.0905;
pub const MOON_ORBIT_SECONDS:f64=27.3217*86_400.0;
pub const EARTH_FLATTENING:f64=1.0/298.257_223_563;
pub const TIME_RATES:[u32;7]=[1,10,60,600,3600,21600,86400];
pub const SPIN_RATES:[u16;7]=[0,25,50,100,200,300,500];
pub const EARTH_EQUATORIAL_M:f64=6_378_137.0;
pub const AU_M:f64=149_597_870_700.0;
pub const SUN_RADIUS_M:f64=695_700_000.0;
pub const MOON_RADIUS_M:f64=1_737_400.0;
pub const MOON_DISTANCE_M:f64=384_400_000.0;
pub const YEAR_SECONDS:f64=365.25636*86_400.0;
pub const MOON_INCLINATION:f64=5.145_f64 * std::f64::consts::PI/180.0;
pub const SUN_ANGULAR_RADIUS:f64=SUN_RADIUS_M/AU_M;
/// Visual reference gains, not photometric measurements. The Moon has no
/// independent emission/light source. All reflected terms follow sunlight.
pub const MOON_EARTHSHINE_GAIN:f64=0.018;
pub const MOON_GROUND_GAIN:f64=0.012;
pub const SOLAR_HALO_RADII:f64=5.0;
/// Lambert sphere integrated over its visible disk, 1 at full phase.
pub fn lambert_phase(cos_angle:f64)->f64 {
    let c=cos_angle.clamp(-1.0,1.0);
    let alpha=c.acos();
    ((alpha.sin()+(std::f64::consts::PI-alpha)*c)/std::f64::consts::PI).clamp(0.0,1.0)
}
pub const ATMOSPHERE_HEIGHT_M:f64=100_000.0;
pub const ATMOSPHERE_SCALE_HEIGHT_M:f64=8_000.0;
pub fn scale_reference(m:f64,spec:PlanetSpec)->f64 {m/EARTH_EQUATORIAL_M*spec.radius() as f64}
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub struct SkySettings {
    pub spin:usize, pub time_rate:usize, pub paused:bool,
    pub tilt_centideg:u16, pub shape_percent:u16, pub intensity_percent:u16,
    pub sun_visible:bool, pub moon_visible:bool, pub atmosphere:bool, pub solar_glow:bool,
}
impl Default for SkySettings {
    fn default()->Self {Self{spin:3,time_rate:0,paused:false,tilt_centideg:2344,
        shape_percent:100,intensity_percent:100,sun_visible:true,moon_visible:true,atmosphere:false,solar_glow:true}}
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
pub struct CelestialClock { pub simulated_seconds:f64, pub spin_angle:f64, pub moon_angle:f64, pub orbit_angle:f64 }
fn rotate_y(v:[f64;3],a:f64)->[f64;3] {
    let(s,c)=a.sin_cos();[c*v[0]+s*v[2],v[1],-s*v[0]+c*v[2]]
}
fn rotate_z(v:[f64;3],a:f64)->[f64;3] {
    let(s,c)=a.sin_cos();[c*v[0]-s*v[1],s*v[0]+c*v[1],v[2]]
}
impl CelestialClock {
    /// Orientation of body axes in the inertial ecliptic frame.
    pub fn body_to_inertial(self,v:[f64;3],s:SkySettings)->[f64;3] {
        rotate_z(rotate_y(v,self.spin_angle),-s.tilt())
    }
    pub fn inertial_to_body(self,v:[f64;3],s:SkySettings)->[f64;3] {
        rotate_y(rotate_z(v,s.tilt()),-self.spin_angle)
    }
    /// The Sun is the heliocentric origin. The local renderer subtracts the
    /// Earth's translation, never its rotation.
    pub fn earth_position(self,spec:PlanetSpec)->[f64;3] {
        planet::scale(rotate_y([1.0,0.0,0.0],self.orbit_angle),-scale_reference(AU_M,spec))
    }
    pub fn sun_offset(self,spec:PlanetSpec)->[f64;3] {planet::scale(self.earth_position(spec),-1.0)}
    pub fn sun_inertial(self)->[f64;3] {rotate_y([1.0,0.0,0.0],self.orbit_angle)}
    pub fn moon_offset(self,spec:PlanetSpec)->[f64;3] {
        let(s,c)=(self.moon_angle+1.15).sin_cos();
        planet::scale([c,s*MOON_INCLINATION.sin(),-s*MOON_INCLINATION.cos()],scale_reference(MOON_DISTANCE_M,spec))
    }
    /// Right-handed lunar body frame, in inertial ecliptic axes. Local +Z
    /// faces Earth, +Y is the fixed orbit normal. Independent of Earth spin.
    pub fn moon_axes(self,spec:PlanetSpec)->[[f64;3];3] {
        let z=planet::unit(planet::scale(self.moon_offset(spec),-1.0));
        let y=[0.0,MOON_INCLINATION.cos(),MOON_INCLINATION.sin()];
        let x=planet::unit(planet::cross(y,z));
        let y=planet::unit(planet::cross(z,x));
        [x,y,z]
    }
    pub fn moon_to_inertial(self,spec:PlanetSpec,v:[f64;3])->[f64;3] {
        let [x,y,z]=self.moon_axes(spec);
        planet::add(planet::add(planet::scale(x,v[0]),planet::scale(y,v[1])),planet::scale(z,v[2]))
    }
    pub fn moon_sun_direction(self,spec:PlanetSpec)->[f64;3] {
        planet::unit(planet::sub(self.sun_offset(spec),self.moon_offset(spec)))
    }
    /// Visible illuminated area fraction, measured from a specified observer.
    pub fn moon_phase(self,spec:PlanetSpec,observer:[f64;3])->f64 {
        let view=planet::unit(planet::sub(observer,self.moon_offset(spec)));
        ((1.0+planet::dot(view,self.moon_sun_direction(spec)))*0.5).clamp(0.0,1.0)
    }
    pub fn moon_earthshine(self,spec:PlanetSpec,settings:SkySettings)->f64 {
        let phase=lambert_phase(planet::dot(self.sun_inertial(),planet::unit(self.moon_offset(spec))));
        settings.intensity()*MOON_EARTHSHINE_GAIN*phase
    }
    pub fn moon_ground_light(self,spec:PlanetSpec,settings:SkySettings)->f64 {
        let earth=planet::unit(planet::scale(self.moon_offset(spec),-1.0));
        settings.intensity()*MOON_GROUND_GAIN*lambert_phase(planet::dot(earth,self.moon_sun_direction(spec)))
    }
    pub fn moon_heliocentric(self,spec:PlanetSpec)->[f64;3] {
        planet::add(self.earth_position(spec),self.moon_offset(spec))
    }
    pub fn advance(&mut self,real_seconds:f64,settings:SkySettings) {
        if settings.paused||!real_seconds.is_finite()||real_seconds<=0.0{return;}
        let dt=real_seconds*settings.time_multiplier();
        if !dt.is_finite(){return;}
        self.simulated_seconds+=dt;
        self.spin_angle=(self.spin_angle+TAU*(dt/EARTH_SIDEREAL_SECONDS)*settings.spin_ratio()).rem_euclid(TAU);
        self.moon_angle=(self.moon_angle+TAU*dt/MOON_ORBIT_SECONDS).rem_euclid(TAU);
        self.orbit_angle=(self.orbit_angle+TAU*dt/YEAR_SECONDS).rem_euclid(TAU);
    }
    pub fn sun_direction(self,settings:SkySettings)->[f64;3] {
        self.inertial_to_body(self.sun_inertial(),settings)
    }
    pub fn moon_position(self,spec:PlanetSpec,settings:SkySettings)->[f64;3] {
        self.inertial_to_body(self.moon_offset(spec),settings)
    }
    pub fn sunlight(self,up:[f64;3],settings:SkySettings)->f64 {
        planet::dot(planet::unit(up),self.sun_direction(settings)).max(0.0)*settings.intensity()
    }
}
/// A finite far plane enclosing the physical-size scaled Sun and Moon.
pub fn scene_far(position:[f64;3],spec:PlanetSpec,clock:CelestialClock)->f64 {
    let sun=planet::length(planet::sub(clock.sun_offset(spec),position))+scale_reference(SUN_RADIUS_M,spec);
    let moon=planet::length(planet::sub(clock.moon_offset(spec),position))+scale_reference(MOON_RADIUS_M,spec);
    sun.max(moon).max(planet::length(position)+spec.radius() as f64)*1.02+10.0
}
/// Analytic forward ray segment within the atmosphere, stopped by the ground.
/// The caller uses body-local coordinates and a normalized direction.
pub fn atmosphere_segment(spec:PlanetSpec,origin:[f64;3],direction:[f64;3])->Option<(f64,f64)> {
    let r=spec.radius() as f64;
    let q=spec.polar_ratio();
    let o=[origin[0],origin[1]/q,origin[2]];
    let d=[direction[0],direction[1]/q,direction[2]];
    let roots=|radius:f64|{
        let aa=planet::dot(d,d);let bb=planet::dot(o,d);
        let cc=planet::dot(o,o)-radius*radius;
        let disc=bb*bb-aa*cc;
        if aa<=1e-20||disc<0.0||!disc.is_finite(){None}
        else {let h=disc.sqrt();Some(((-bb-h)/aa,(-bb+h)/aa))}
    };
    let (near,far)=roots(r+scale_reference(ATMOSPHERE_HEIGHT_M,spec))?;
    let start=near.max(0.0);let mut end=far;
    if let Some((g0,g1))=roots(r) {
        if g1>start&&g0<=start{return None;}
        if g0>start{end=end.min(g0);}
    }
    (end>start).then_some((start,end))
}
pub fn moon_apparent(clock:CelestialClock,observer:[f64;3],spec:PlanetSpec,settings:SkySettings)->([f64;3],f64){
    let delta=planet::sub(clock.moon_position(spec,settings),observer);
    let distance=planet::length(delta);
    let dir=if distance>1e-8{planet::scale(delta,1.0/distance)}else{[1.0,0.0,0.0]};
    (dir,(scale_reference(MOON_RADIUS_M,spec)/distance.max(1e-8)).min(1.0))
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
        assert!((planet::length(before)-scale_reference(MOON_DISTANCE_M,p)).abs()<1e-8);
    }
    #[test] fn rotation_changes_terrain_not_celestial_positions(){
        let s=SkySettings::default();let p=PlanetSpec::new(64).unwrap();
        let mut c=CelestialClock::default();let before=c;
        c.spin_angle=TAU/4.0;
        assert_eq!(c.sun_offset(p),before.sun_offset(p));
        assert_eq!(c.moon_offset(p),before.moon_offset(p));
        let v=[42.0,7.0,-11.0];
        let w=c.body_to_inertial(v,s);
        assert!(planet::length(planet::sub(w,before.body_to_inertial(v,s)))>10.0);
        let back=c.inertial_to_body(w,s);
        assert!(planet::length(planet::sub(back,v))<1e-10);
        let held=c.inertial_to_body(before.body_to_inertial(v,s),s);
        assert!(planet::length(planet::sub(c.body_to_inertial(held,s),before.body_to_inertial(v,s)))<1e-10);
    }
    #[test] fn astronomical_ratios_and_annual_orbit(){
        let p=PlanetSpec::new(128).unwrap();let s=SkySettings::default();
        let mut c=CelestialClock::default();let earth=c.earth_position(p);
        assert!((planet::length(earth)/128.0-AU_M/EARTH_EQUATORIAL_M).abs()<1e-8);
        assert!((planet::length(c.moon_offset(p))/128.0-MOON_DISTANCE_M/EARTH_EQUATORIAL_M).abs()<1e-10);
        c.advance(YEAR_SECONDS/4.0,s);
        assert!(planet::dot(earth,c.earth_position(p)).abs()<1.0);
        assert!((planet::length(c.earth_position(p))-planet::length(earth)).abs()<1e-8);
        c.advance(YEAR_SECONDS*0.75,s);
        assert!(planet::length(planet::sub(earth,c.earth_position(p)))<1e-7);
        let solar_day=1.0/(1.0/EARTH_SIDEREAL_SECONDS-1.0/YEAR_SECONDS);
        assert!((solar_day-86400.0).abs()<1.0);
    }
    #[test] fn shell_is_spatially_bounded_and_ground_occludes(){
        let p=PlanetSpec::new(64).unwrap();let h=scale_reference(ATMOSPHERE_HEIGHT_M,p);
        let (a,b)=atmosphere_segment(p,[64.0+h*0.5,0.0,0.0],[1.0,0.0,0.0]).unwrap();
        assert_eq!(a,0.0);assert!((b-h*0.5).abs()<1e-8);
        assert!(atmosphere_segment(p,[100.0,0.0,0.0],[1.0,0.0,0.0]).is_none());
        let(a,b)=atmosphere_segment(p,[100.0,0.0,0.0],[-1.0,0.0,0.0]).unwrap();
        assert!((b-a-h).abs()<1e-8);
        assert!((b-36.0).abs()<1e-8);
    }
    #[test] fn synchronous_moon_keeps_same_face_and_orbital_pole(){
        let p=PlanetSpec::new(64).unwrap();
        let mut c=CelestialClock::default();let s=SkySettings::default();
        let start=c.moon_axes(p);
        for i in 0..=720 {
            c.moon_angle=TAU*f64::from(i)/720.0;
            c.spin_angle=(c.moon_angle*31.7).rem_euclid(TAU);
            let [x,y,z]=c.moon_axes(p);
            let earth=planet::unit(planet::scale(c.moon_offset(p),-1.0));
            assert!(planet::length(planet::sub(z,earth))<1e-12);
            assert!(planet::length(planet::sub(y,start[1]))<1e-12);
            assert!(planet::length(planet::sub(planet::cross(x,y),z))<1e-12);
            assert!(planet::dot(x,y).abs()<1e-12);
        }
        let mut c=CelestialClock::default();let before=c.moon_axes(p);
        c.advance(MOON_ORBIT_SECONDS,s);
        assert!(planet::length(planet::sub(c.moon_axes(p)[2],before[2]))<1e-12);
    }
    #[test] fn lunar_phases_and_reflected_light_follow_the_sun(){
        let p=PlanetSpec::new(64).unwrap();let mut c=CelestialClock::default();let s=SkySettings::default();
        c.moon_angle=std::f64::consts::PI-1.15;
        let full=c.moon_phase(p,[0.0;3]);let full_light=c.moon_ground_light(p,s);
        assert!(full>0.99999&&full_light>MOON_GROUND_GAIN*0.999);
        assert!(c.moon_earthshine(p,s)<1e-10);
        c.moon_angle=-1.15;
        assert!(c.moon_phase(p,[0.0;3])<1e-10);
        assert!(c.moon_ground_light(p,s)<1e-10);
        assert!((c.moon_earthshine(p,s)-MOON_EARTHSHINE_GAIN).abs()<1e-10);
        c.moon_angle=std::f64::consts::FRAC_PI_2-1.15;
        assert!((c.moon_phase(p,[0.0;3])-0.5).abs()<0.002);
        assert!((lambert_phase(0.0)-1.0/std::f64::consts::PI).abs()<1e-12);
        let dark=SkySettings{intensity_percent:0,..s};
        assert_eq!(c.moon_ground_light(p,dark),0.0);
        assert_eq!(c.moon_earthshine(p,dark),0.0);
        // Hiding the visible bodies does not change their physical light.
        let hidden=SkySettings{moon_visible:false,sun_visible:false,..s};
        assert_eq!(c.moon_ground_light(p,hidden),c.moon_ground_light(p,s));
    }
    #[test] fn apparent_disk_is_finite_and_toggle_does_not_extinguish_sun(){
        let p=PlanetSpec::new(64).unwrap();let mut s=SkySettings::default();let c=CelestialClock::default();
        let (_,angle)=moon_apparent(c,[0.0,0.0,0.0],p,s);
        assert!((angle-MOON_RADIUS_M/MOON_DISTANCE_M).abs()<1e-10);
        let light=c.sunlight([1.0,0.0,0.0],s);
        s.sun_visible=false;assert_eq!(c.sunlight([1.0,0.0,0.0],s),light);
        let (d,a)=moon_apparent(c,c.moon_position(p,s),p,s);
        assert!(d.iter().all(|v|v.is_finite())&&a.is_finite());
    }
}
