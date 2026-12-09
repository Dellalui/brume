//! Continuous camera movement, based on actual elapsed seconds.
use crate::{Flight, WORLD_SIZE, MIN_HEIGHT, MAX_HEIGHT, Settings};
#[derive(Default, Debug)]
pub struct FlightMotion { velocity: [f64; 3] }
impl FlightMotion {
    pub fn reset(&mut self) { self.velocity = [0.0; 3]; }
    pub fn speed(&self) -> f64 { self.velocity.iter().map(|v| v*v).sum::<f64>().sqrt() }
    pub fn step(&mut self, f: &mut Flight, axes: [f64; 3], dt: f64, boost: bool, settings: Settings) {
        if !dt.is_finite() || dt <= 0.0 || !axes.iter().all(|v| v.is_finite()) { return; }
        let dt=dt.min(0.1); // after a stall, do not jump across the world
        let [forward,right,up]=axes.map(|v| v.clamp(-1.0,1.0));
        let norm=(forward*forward+right*right+up*up).sqrt().max(1.0);
        let speed=f64::from(settings.speed) * if boost { f64::from(settings.boost_tenths)/10.0 } else {1.0} / norm;
        let (s,c)=f.yaw.sin_cos();
        let target=[(-s*forward+c*right)*speed,up*speed,(-c*forward-s*right)*speed];
        let tau=f64::from(settings.smoothing_ms)/1000.0;
        // Exact solution of dv/dt = (target-v)/tau for a constant input.
        // Integrate position as well as velocity: stable across refresh rates.
        let alpha=if tau==0.0 {1.0} else {-(-dt/tau).exp_m1()};
        let mut p=[f.x,f.y,f.z];
        let bounds=[(0.001,WORLD_SIZE as f64-0.001),(MIN_HEIGHT,MAX_HEIGHT),(0.001,WORLD_SIZE as f64-0.001)];
        for i in 0..3 {
            let old=self.velocity[i];
            let offset=target[i]*dt + (old-target[i])*tau*alpha;
            self.velocity[i]=old+(target[i]-old)*alpha;
            let next=p[i]+offset;
            p[i]=next.clamp(bounds[i].0,bounds[i].1);
            if next!=p[i] { self.velocity[i]=0.0; }
            if target[i]==0.0 && self.velocity[i].abs()<0.00001 { self.velocity[i]=0.0; }
        }
        (f.x,f.y,f.z)=(p[0],p[1],p[2]);
    }
}
pub fn interpolated_stress_position(ticks: f64) -> (f64,f64) {
    let ticks=if ticks.is_finite() { ticks.clamp(0.0, 1.0e12) } else {0.0};
    let n=ticks.floor() as u64;
    let a=crate::stress_position(n);
    let b=crate::stress_position(n+1);
    let t=ticks-n as f64;
    (a.0+(b.0-a.0)*t,a.1+(b.1-a.1)*t)
}
#[cfg(test)]
mod tests {
    use super::*;
    fn run(rate: u32) -> (Flight, FlightMotion) {
        let mut f=Flight::default();
        let mut m=FlightMotion::default();
        let settings=Settings::default();
        for _ in 0..rate { m.step(&mut f,[1.0,0.0,0.0],1.0/rate as f64,false,settings); }
        for _ in 0..rate { m.step(&mut f,[0.0;3],1.0/rate as f64,false,settings); }
        (f,m)
    }
    #[test]
    fn continuous_motion_matches_across_30_60_100_144_hz() {
        let (a,_)=run(30);
        for hz in [60,100,144,240] {
            let (b,_)=run(hz);
            assert!((a.z-b.z).abs()<1e-6);
            assert!((a.x-b.x).abs()<1e-6);
        }
    }
    #[test]
    fn direct_mode_and_diagonal_speed() {
        let mut f=Flight::default(); let before=f;
        let mut m=FlightMotion::default();
        let s=Settings { smoothing_ms:0,..Settings::default() };
        m.step(&mut f,[1.0,1.0,0.0],0.1,false,s);
        assert!(((f.x-before.x).hypot(f.z-before.z)-1.0).abs()<1e-8);
        m.step(&mut f,[0.0;3],0.01,false,s);
        assert_eq!(m.speed(),0.0);
    }
    #[test]
    fn release_is_progressive_and_reset_stops_immediately() {
        let mut f=Flight::default(); let mut m=FlightMotion::default(); let s=Settings::default();
        m.step(&mut f,[1.0,0.0,0.0],0.01,false,s);
        let v=m.speed();
        assert!(v>0.0 && v<10.0);
        m.step(&mut f,[0.0;3],0.01,false,s);
        assert!(m.speed()>0.0 && m.speed()<v);
        m.reset(); let z=f.z;
        m.step(&mut f,[0.0;3],0.01,false,s);
        assert_eq!(f.z,z);
    }
    #[test]
    fn ground_ceiling_invalid_inputs_and_long_frame() {
        let mut f=Flight::default(); let mut m=FlightMotion::default(); let s=Settings::default();
        for _ in 0..200 { m.step(&mut f,[0.0,0.0,-1.0],0.1,true,s); }
        assert_eq!(f.y,MIN_HEIGHT); assert_eq!(m.speed(),0.0);
        for _ in 0..200 { m.step(&mut f,[0.0,0.0,1.0],0.1,true,s); }
        assert_eq!(f.y,MAX_HEIGHT); assert_eq!(m.speed(),0.0);
        let z=f.z;
        m.step(&mut f,[1.0,0.0,0.0],f64::NAN,false,s);
        assert_eq!(f.z,z);
        m.step(&mut f,[1.0,0.0,0.0],3.0,false,s);
        assert!(z-f.z<=1.00001);
    }
    #[test]
    fn automated_flight_has_subtick_positions() {
        let a=interpolated_stress_position(100.0);
        let b=interpolated_stress_position(101.0);
        let mid=interpolated_stress_position(100.5);
        assert_eq!(mid.0,(a.0+b.0)*0.5);
        assert_ne!(mid,a);
        assert_eq!(a,crate::stress_position(100));
    }
}
