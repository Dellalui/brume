//! Pure, renderer-independent horizontal world and streaming contracts.
use std::collections::BTreeSet;
pub mod settings;
pub mod planet;
pub mod astronomy;
pub mod motion;
pub mod frame_history;
pub use settings::{Setting, Settings};
pub use motion::{FlightMotion, interpolated_stress_position};
pub use frame_history::{FrameHistory, FrameSummary};

pub const CHUNK_SIZE: i32 = 16;
pub const WORLD_SIZE: i32 = 262_144;
pub const WORLD_CHUNKS: i32 = WORLD_SIZE / CHUNK_SIZE;
pub const START_XZ: f64 = (WORLD_SIZE / 2) as f64;
pub const GROUND_Y: f64 = 0.0;
pub const MIN_HEIGHT: f64 = 1.7;
pub const MAX_HEIGHT: f64 = 160.0;
pub const RADII: [u8; 5] = [4, 8, 12, 16, 24];
pub const DEFAULT_LOAD: usize = 2;
pub const UV_REPEATS: f32 = 8.0;
const ORIGIN_STRIDE: i32 = 64; // 1024 world units

#[derive(Clone, Copy, Debug, Eq, PartialEq, Ord, PartialOrd, Hash)]
pub struct Chunk {
    pub x: i32,
    pub z: i32,
}

impl Chunk {
    pub fn from_world(x: f64, z: f64) -> Option<Self> {
        if !x.is_finite() || !z.is_finite()
            || x < 0.0 || z < 0.0
            || x >= WORLD_SIZE as f64 || z >= WORLD_SIZE as f64
        {
            return None;
        }
        Some(Self { x: (x / CHUNK_SIZE as f64).floor() as i32,
                    z: (z / CHUNK_SIZE as f64).floor() as i32 })
    }

    pub fn world_origin(self) -> [i32; 2] {
        [self.x * CHUNK_SIZE, self.z * CHUNK_SIZE]
    }

    pub fn render_origin(self) -> Self {
        Self { x: self.x.div_euclid(ORIGIN_STRIDE) * ORIGIN_STRIDE,
               z: self.z.div_euclid(ORIGIN_STRIDE) * ORIGIN_STRIDE }
    }

    pub fn relative_to(self, origin: Self) -> [f32; 2] {
        [(self.x - origin.x) as f32 * CHUNK_SIZE as f32,
         (self.z - origin.z) as f32 * CHUNK_SIZE as f32]
    }
}

pub fn desired_chunks(center: Chunk, radius: u8) -> BTreeSet<Chunk> {
    let r = i32::from(radius.min(RADII[4]));
    let mut result = BTreeSet::new();
    for x in (center.x - r).max(0)..=(center.x + r).min(WORLD_CHUNKS - 1) {
        for z in (center.z - r).max(0)..=(center.z + r).min(WORLD_CHUNKS - 1) {
            result.insert(Chunk { x, z });
        }
    }
    result
}

/// Inclusive chunk rectangle; only entering and leaving strips are enumerated.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ChunkRect { pub min: Chunk, pub max: Chunk }
impl ChunkRect {
    pub fn around(center: Chunk, radius: u8) -> Self {
        let r=i32::from(radius.min(RADII[4]));
        Self { min:Chunk{x:(center.x-r).max(0),z:(center.z-r).max(0)},
               max:Chunk{x:(center.x+r).min(WORLD_CHUNKS-1),z:(center.z+r).min(WORLD_CHUNKS-1)} }
    }
    pub fn dimensions(self)->[i32;2] { [self.max.x-self.min.x+1,self.max.z-self.min.z+1] }
    fn append(out:&mut Vec<Chunk>, x0:i32,x1:i32,z0:i32,z1:i32) {
        for x in x0..=x1 {for z in z0..=z1 {out.push(Chunk{x,z});}}
    }
    pub fn difference(self, other:Option<Self>)->Vec<Chunk> {
        let mut out=Vec::new();
        let Some(o)=other else {
            Self::append(&mut out,self.min.x,self.max.x,self.min.z,self.max.z);return out;
        };
        let x0=self.min.x.max(o.min.x); let x1=self.max.x.min(o.max.x);
        let z0=self.min.z.max(o.min.z); let z1=self.max.z.min(o.max.z);
        if x0>x1 || z0>z1 {Self::append(&mut out,self.min.x,self.max.x,self.min.z,self.max.z);return out;}
        Self::append(&mut out,self.min.x,x0-1,self.min.z,self.max.z);
        Self::append(&mut out,x1+1,self.max.x,self.min.z,self.max.z);
        Self::append(&mut out,x0,x1,self.min.z,z0-1);
        Self::append(&mut out,x0,x1,z1+1,self.max.z);
        out.sort_unstable();
        out
    }
}
/// Hysteresis: don't rebase every time the camera crosses a grid line.
pub fn stable_render_origin(previous:Option<Chunk>, center:Chunk)->Chunk {
    match previous {
        Some(o) if (o.x-center.x).abs()<=32 && (o.z-center.z).abs()<=32 => o,
        _=>center,
    }
}
/// Merge a rectangle of identical flat chunks without changing UV frequency.
pub fn flat_rect_geometry(dimensions:[i32;2])->([[f32;3];4],[[f32;2];4]) {
    let w=dimensions[0] as f32; let d=dimensions[1] as f32;
    let x=w*CHUNK_SIZE as f32;let z=d*CHUNK_SIZE as f32;
    let u=w*UV_REPEATS;let v=d*UV_REPEATS;
    ([[0.0,0.0,0.0],[x,0.0,0.0],[x,0.0,z],[0.0,0.0,z]],
     [[0.0,0.0],[u,0.0],[u,v],[0.0,v]])
}

#[derive(Debug)]
pub struct Delta {
    pub entering: Vec<Chunk>,
    pub leaving: Vec<Chunk>,
}

#[derive(Default, Debug)]
pub struct Stream {
    key: Option<(Chunk, u8)>,
    resident: BTreeSet<Chunk>,
}

impl Stream {
    pub fn update(&mut self, center: Chunk, radius: u8) -> Option<Delta> {
        let radius = radius.min(RADII[4]);
        if center.x < 0 || center.z < 0 || center.x >= WORLD_CHUNKS || center.z >= WORLD_CHUNKS
            || self.key == Some((center, radius))
        {
            return None;
        }
        let previous = self.key.map(|(c,r)| ChunkRect::around(c,r));
        let next = ChunkRect::around(center,radius);
        let entering = next.difference(previous);
        let leaving = previous.map(|p| p.difference(Some(next))).unwrap_or_default();
        for c in &leaving { self.resident.remove(c); }
        self.resident.extend(entering.iter().copied());
        self.key = Some((center, radius));
        Some(Delta { entering, leaving })
    }

    pub fn resident(&self) -> &BTreeSet<Chunk> {
        &self.resident
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Flight {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub yaw: f64,
    pub pitch: f64,
}

impl Default for Flight {
    fn default() -> Self {
        Self { x: START_XZ + 0.5, y: 12.0, z: START_XZ + 0.5,
               yaw: 0.0, pitch: -0.40 }
    }
}

impl Flight {
    pub fn look(&mut self, dx: f64, dy: f64) {
        if !dx.is_finite() || !dy.is_finite() { return; }
        self.yaw = (self.yaw - dx).rem_euclid(std::f64::consts::TAU);
        self.pitch = (self.pitch - dy).clamp(-1.54, 1.54);
    }

    pub fn advance(&mut self, forward: f64, right: f64, up: f64, dt: f64, fast: bool) {
        if ![forward, right, up, dt].iter().all(|n| n.is_finite()) { return; }
        let dt = dt.clamp(0.0, 0.1);
        let length = (forward * forward + right * right + up * up).sqrt().max(1.0);
        let speed = if fast { 42.0 } else { 10.0 };
        let step = speed * dt / length;
        let (s, c) = self.yaw.sin_cos();
        self.x = (self.x + (-s * forward + c * right) * step)
            .clamp(0.001, WORLD_SIZE as f64 - 0.001);
        self.z = (self.z + (-c * forward - s * right) * step)
            .clamp(0.001, WORLD_SIZE as f64 - 0.001);
        self.y = (self.y + up * step).clamp(MIN_HEIGHT, MAX_HEIGHT);
    }

    pub fn chunk(&self) -> Chunk {
        Chunk::from_world(self.x, self.z).expect("flight is inside the world")
    }

    pub fn render_position(&self, origin: Chunk) -> [f32; 3] {
        let [x, z] = origin.world_origin();
        [(self.x - x as f64) as f32, self.y as f32, (self.z - z as f64) as f32]
    }
}

/// Shared horizontal mesh: 4 vertices, 2 triangles. Eight full texture repeats
/// per side, so neighboring copies have the same UV phase at their boundary.
pub const POSITIONS: [[f32; 3]; 4] = [
    [0.0, 0.0, 0.0], [16.0, 0.0, 0.0], [16.0, 0.0, 16.0], [0.0, 0.0, 16.0],
];
pub const NORMALS: [[f32; 3]; 4] = [[0.0, 1.0, 0.0]; 4];
pub const UVS: [[f32; 2]; 4] = [
    [0.0, 0.0], [UV_REPEATS, 0.0], [UV_REPEATS, UV_REPEATS], [0.0, UV_REPEATS],
];
pub const INDICES: [u32; 6] = [0, 2, 1, 0, 3, 2];

/// Reproducible, renderer-free flight path, one logical step per simulation tick.
pub fn stress_position(tick: u64) -> (f64, f64) {
    // Triangle waves, plus deterministic large shifts. All points stay
    // inside the compatible Web world envelope.
    let a = (tick % 8192) as f64;
    let b = ((tick / 8192) % 8) as f64;
    let x = if a < 4096.0 { a } else { 8192.0 - a };
    let z = ((tick / 128) % 4096) as f64;
    (START_XZ + x * 1.5 + b * 128.0, START_XZ + z * 2.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn center() -> Chunk { Flight::default().chunk() }

    #[test]
    fn chunk_boundaries_and_web_envelope() {
        assert_eq!(Chunk::from_world(15.999, 16.0), Some(Chunk { x: 0, z: 1 }));
        assert_eq!(Chunk::from_world(16.0, 31.999), Some(Chunk { x: 1, z: 1 }));
        for x in [-1.0, f64::NAN, f64::INFINITY, WORLD_SIZE as f64] {
            assert_eq!(Chunk::from_world(x, 0.0), None);
        }
        assert_eq!(Chunk::from_world(WORLD_SIZE as f64 - 0.01, 0.0).unwrap().x,
                   WORLD_CHUNKS - 1);
    }

    #[test]
    fn all_five_loads_have_exact_coverage() {
        for r in RADII {
            let set = desired_chunks(center(), r);
            assert_eq!(set.len(), (2 * usize::from(r) + 1).pow(2));
            assert!(set.contains(&center()));
        }
    }

    #[test]
    fn stable_window_does_no_streaming_work() {
        let mut s = Stream::default();
        assert_eq!(s.update(center(), 12).unwrap().entering.len(), 625);
        assert!(s.update(center(), 12).is_none());
        assert_eq!(s.resident().len(), 625);
    }

    #[test]
    fn one_chunk_crossing_only_replaces_one_strip() {
        let mut s = Stream::default();
        let c = center();
        s.update(c, 12);
        let d = s.update(Chunk { x: c.x + 1, z: c.z }, 12).unwrap();
        assert_eq!(d.entering.len(), 25);
        assert_eq!(d.leaving.len(), 25);
        assert_eq!(s.resident().len(), 625);
    }

    #[test]
    fn diagonal_crossing_changes_two_strips() {
        let mut s = Stream::default();
        let c = center();
        s.update(c, 12);
        let d = s.update(Chunk { x: c.x + 1, z: c.z + 1 }, 12).unwrap();
        assert_eq!((d.entering.len(), d.leaving.len()), (49, 49));
    }

    #[test]
    fn teleport_does_not_keep_old_chunks() {
        let mut s = Stream::default();
        let c = center();
        s.update(c, 12);
        let target = Chunk { x: c.x + 200, z: c.z + 400 };
        let d = s.update(target, 12).unwrap();
        assert_eq!((d.entering.len(), d.leaving.len()), (625, 625));
        assert_eq!(*s.resident(), desired_chunks(target, 12));
    }

    #[test]
    fn resize_and_corner_are_bounded() {
        let mut s = Stream::default();
        s.update(center(), 24);
        assert_eq!(s.resident().len(), 2401);
        s.update(center(), 4);
        assert_eq!(s.resident().len(), 81);
        s.update(Chunk { x: 0, z: 0 }, 4);
        assert_eq!(s.resident().len(), 25);
        assert!(s.resident().iter().all(|c| c.x >= 0 && c.z >= 0));
        s.update(Chunk { x: WORLD_CHUNKS - 1, z: WORLD_CHUNKS - 1 }, 255);
        assert_eq!(s.resident().len(), 625);
    }

    #[test]
    fn floating_origin_preserves_camera_to_chunk_distance() {
        let a = Chunk { x: 8191, z: 8191 };
        let b = Chunk { x: 8192, z: 8192 };
        assert_ne!(a.render_origin(), b.render_origin());
        let f = Flight { x: 131072.25, z: 131072.75, ..Flight::default() };
        for origin in [a.render_origin(), b.render_origin()] {
            let p = f.render_position(origin);
            let q = b.relative_to(origin);
            assert_eq!(p[0] - q[0], 0.25);
            assert_eq!(p[2] - q[1], 0.75);
        }
    }

    #[test]
    fn flight_speed_is_normalized_and_ground_is_solid() {
        let mut f = Flight::default();
        let before = f;
        f.advance(1.0, 1.0, 0.0, 0.1, false);
        assert!(((f.x - before.x).hypot(f.z - before.z) - 1.0).abs() < 1e-8);
        for _ in 0..100 { f.advance(0.0, 0.0, -1.0, 0.1, true); }
        assert_eq!(f.y, MIN_HEIGHT);
        for _ in 0..100 { f.advance(0.0, 0.0, 1.0, 0.1, true); }
        assert_eq!(f.y, MAX_HEIGHT);
    }

    #[test]
    fn look_is_bounded_and_invalid_input_does_not_corrupt_pose() {
        let mut f = Flight::default();
        f.look(1000.0, -1000.0);
        assert!((0.0..std::f64::consts::TAU).contains(&f.yaw));
        assert_eq!(f.pitch, 1.54);
        let before = f;
        f.advance(1.0, 0.0, 0.0, f64::NAN, false);
        f.look(f64::NAN, 1.0);
        assert_eq!((f.x, f.y, f.z, f.yaw, f.pitch),
                   (before.x, before.y, before.z, before.yaw, before.pitch));
    }

    #[test]
    fn mesh_has_upward_winding_and_continuous_edges() {
        for t in INDICES.chunks_exact(3) {
            let a = POSITIONS[t[0] as usize];
            let b = POSITIONS[t[1] as usize];
            let c = POSITIONS[t[2] as usize];
            let cross_y = (b[2] - a[2]) * (c[0] - a[0])
                        - (b[0] - a[0]) * (c[2] - a[2]);
            assert!(cross_y > 0.0);
        }
        assert_eq!(POSITIONS[2][0], CHUNK_SIZE as f32);
        assert_eq!(POSITIONS[2][2], CHUNK_SIZE as f32);
        assert_eq!(UV_REPEATS.fract(), 0.0);
        assert_eq!(UVS[0][0].fract(), UVS[1][0].fract());
        assert_eq!(UVS[0][1].fract(), UVS[3][1].fract());
    }

    #[test]
    fn deterministic_long_traversal_releases_departed_chunks() {
        let mut s = Stream::default();
        for tick in (0..32_768).step_by(17) {
            let (x, z) = stress_position(tick);
            let c = Chunk::from_world(x, z).unwrap();
            let delta = s.update(c, 8);
            assert!(s.resident().len() <= 289);
            assert!(s.resident().contains(&c));
            if let Some(d) = delta {
                assert!(d.leaving.iter().all(|p| !s.resident().contains(p)));
                assert!(d.entering.iter().all(|p| s.resident().contains(p)));
            }
        }
    }
}

#[cfg(test)]
mod streaming_v2_tests {
    use super::*;
    #[test]
    fn incremental_rectangles_match_original_set_difference() {
        let centers=[Chunk{x:0,z:0},Chunk{x:1,z:2},Chunk{x:8192,z:8192},Chunk{x:8193,z:8192},
            Chunk{x:8193,z:8194},Chunk{x:WORLD_CHUNKS-1,z:WORLD_CHUNKS-1},Chunk{x:0,z:120}];
        let mut s=Stream::default();
        let mut prev=BTreeSet::new();
        for c in centers {
            for r in [4,8,12,24,4] {
                let next=desired_chunks(c,r);
                if let Some(d)=s.update(c,r) {
                    assert_eq!(d.entering,next.difference(&prev).copied().collect::<Vec<_>>());
                    assert_eq!(d.leaving,prev.difference(&next).copied().collect::<Vec<_>>());
                }
                assert_eq!(s.resident(),&next);prev=next;
            }
        }
    }
    #[test]
    fn render_origin_does_not_oscillate_across_boundary() {
        let a=Chunk{x:8192,z:8192};
        let b=Chunk{x:8191,z:8191};
        let o=stable_render_origin(None,a);
        assert_eq!(stable_render_origin(Some(o),b),o);
        let far=Chunk{x:8192+33,z:8192};
        assert_eq!(stable_render_origin(Some(o),far),far);
        assert_eq!(stable_render_origin(Some(far),Chunk{x:far.x-1,z:far.z}),far);
    }
    #[test]
    fn merged_mesh_preserves_coverage_and_texture_scale_at_edges() {
        let (p,u)=flat_rect_geometry([25,25]);
        assert_eq!(p[2],[400.0,0.0,400.0]);
        assert_eq!(u[2],[200.0,200.0]);
        let (p,u)=flat_rect_geometry([13,25]);
        assert_eq!(p[2],[208.0,0.0,400.0]);
        assert_eq!(u[2],[104.0,200.0]);
        assert_eq!(flat_rect_geometry([1,1]),(POSITIONS,UVS));
    }
}
