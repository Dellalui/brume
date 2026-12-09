//! Finite hybrid voxel planets. Integer Cartesian cells have unit size at
//! every depth. Only boundary chunks are meshed; solid/empty regions stay implicit.
use crate::Settings;

pub const SIDE: i64 = 16;
pub const INSTALL_BUDGETS: [usize;5] = [1,2,4,6,8];
pub const CLEARANCE: f64 = 3.5;
pub const SURFACE_GRAVITY: f64 = 9.81;
/// Keep a modest, intentional voxel faceting instead of midpoint terraces.
pub const INTERPOLATION: f64 = 0.85;
type V = [f64; 3];

pub fn add(a:V,b:V)->V {[a[0]+b[0],a[1]+b[1],a[2]+b[2]]}
pub fn sub(a:V,b:V)->V {[a[0]-b[0],a[1]-b[1],a[2]-b[2]]}
pub fn scale(a:V,k:f64)->V {[a[0]*k,a[1]*k,a[2]*k]}
pub fn dot(a:V,b:V)->f64 {a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
pub fn cross(a:V,b:V)->V {[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
pub fn length(a:V)->f64 {dot(a,a).sqrt()}
pub fn unit(a:V)->V {let n=length(a);if n>1e-12 {scale(a,1.0/n)}else{[0.0;3]}}
fn rotate(v:V,axis:V,angle:f64)->V {
    let (s,c)=angle.sin_cos();
    add(add(scale(v,c),scale(cross(axis,v),s)),scale(axis,dot(axis,v)*(1.0-c)))
}

#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub enum MapChoice { Prairie, Planet32, Planet64, Planet128 }
impl MapChoice {
    pub const ALL:[Self;4]=[Self::Prairie,Self::Planet32,Self::Planet64,Self::Planet128];
    pub fn name(self)->&'static str {
        match self {Self::Prairie=>"Prairie",Self::Planet32=>"Planete R32",Self::Planet64=>"Planete R64",Self::Planet128=>"Planete R128"}
    }
    pub fn radius(self)->Option<i64> {
        match self {Self::Prairie=>None,Self::Planet32=>Some(32),Self::Planet64=>Some(64),Self::Planet128=>Some(128)}
    }
    pub fn next(self)->Self {
        Self::ALL[(Self::ALL.iter().position(|v|*v==self).unwrap()+1)%Self::ALL.len()]
    }
}

#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub struct PlanetSpec { radius:i64, flattening_ppm:u32 }
impl PlanetSpec {
    pub fn new(radius:i64)->Option<Self> {
        Self::with_flattening(radius,0)
    }
    pub fn with_flattening(radius:i64,flattening_ppm:u32)->Option<Self> {
        (16..=128).contains(&radius).then_some(Self{radius,flattening_ppm:flattening_ppm.min(150_000)})
    }
    pub fn radius(self)->i64 {self.radius}
    pub fn flattening_ppm(self)->u32 {self.flattening_ppm}
    pub fn polar_ratio(self)->f64 {1.0-f64::from(self.flattening_ppm)/1e6}
    pub fn radius_along(self,dir:V)->f64 {
        let u=unit(dir);
        self.radius as f64/(1.0+u[1]*u[1]*(1.0/self.polar_ratio().powi(2)-1.0)).sqrt()
    }
    pub fn altitude_at(self,p:V)->f64 {length(p)-self.radius_along(p)}
    pub fn inside(self,p:[i64;3])->bool {
        // Reject unbounded coordinates before squaring.
        if p.iter().any(|v|v.unsigned_abs()>self.radius as u64){return false;}
        self.density(p)>0.0
    }
    /// Signed lattice field. Half-integer threshold avoids exact-zero vertices
    /// while preserving the original solid/empty classifications.
    pub fn density(self,p:[i64;3])->f64 {
        // f64 avoids integer overflow for arbitrary public inputs.
        let q=p.map(|v|v as f64);
        self.radius as f64*self.radius as f64+0.5-q[0]*q[0]-q[2]*q[2]-(q[1]/self.polar_ratio()).powi(2)
    }
    pub fn surface_floor(self)->f64 {self.radius as f64+CLEARANCE}
    pub fn surface_floor_at(self,dir:V)->f64 {self.radius_along(dir)+CLEARANCE}
    pub fn gravity(self,position:V)->V {
        let r=length(position);
        if !r.is_finite()||r<=1e-12{return [0.0;3];}
        let radius=self.radius_along(position);
        let g=if r<radius {SURFACE_GRAVITY*r/radius}else{SURFACE_GRAVITY*(radius/r).powi(2)};
        scale(position,-g/r)
    }
}
#[derive(Clone,Copy,Debug,PartialEq,Eq,PartialOrd,Ord,Hash)]
pub struct Chunk3 { pub x:i64,pub y:i64,pub z:i64 }
impl Chunk3 {
    pub fn origin(self)->[i64;3] {[self.x*SIDE,self.y*SIDE,self.z*SIDE]}
    pub fn containing(p:[i64;3])->Self {
        Self{x:p[0].div_euclid(SIDE),y:p[1].div_euclid(SIDE),z:p[2].div_euclid(SIDE)}
    }
}
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub enum CellClass { Solid,Empty,Boundary }
/// The corners of the closed lattice sample box are included. A region whose
/// entire sample box is solid or empty needs no generated mesh or voxel array.
pub fn classify(spec:PlanetSpec,origin:[i64;3],size:i64)->CellClass {
    if size<=0||size>1024||origin.iter().any(|v|v.unsigned_abs()>4096){return CellClass::Empty;}
    let near=origin.map(|a|{let b=a+size;if a<=0&&b>=0{0}else{a.abs().min(b.abs())}});
    let far=origin.map(|a|a.abs().max((a+size).abs()));
    // Evaluate the same monotone field as the surface lattice, in the same
    // order, so classification and meshing agree even very near the boundary.
    if spec.density(near)<=0.0{CellClass::Empty}
    else if spec.density(far)>0.0{CellClass::Solid}
    else{CellClass::Boundary}
}
#[derive(Default,Debug)]
pub struct PlanetPlan {
    pub surface:Vec<Chunk3>,pub solid_nodes:usize,pub empty_nodes:usize,pub visited_nodes:usize,
}
pub fn plan(spec:PlanetSpec)->PlanetPlan {
    fn visit(spec:PlanetSpec,o:[i64;3],n:i64,p:&mut PlanetPlan) {
        p.visited_nodes+=1;
        match classify(spec,o,n) {
            CellClass::Empty=>p.empty_nodes+=1,
            CellClass::Solid=>p.solid_nodes+=1,
            CellClass::Boundary if n==SIDE=>p.surface.push(Chunk3::containing(o)),
            CellClass::Boundary=>{
                let h=n/2;
                for z in [0,h] {for y in [0,h] {for x in [0,h] {
                    visit(spec,[o[0]+x,o[1]+y,o[2]+z],h,p);
                }}}
            }
        }
    }
    // A power-of-two root contains the body plus air outside every extreme.
    let mut half=SIDE;
    while half<=spec.radius {half*=2;}
    let mut p=PlanetPlan::default();
    visit(spec,[-half;3],half*2,&mut p);
    p.surface.sort_unstable();
    p
}

#[derive(Default,Debug)]
pub struct SurfaceMesh {
    pub positions:Vec<[f32;3]>,
    pub normals:Vec<[f32;3]>,
    pub uvs:Vec<[f32;2]>,
    pub colors:Vec<[f32;4]>,
}
impl SurfaceMesh {
    pub fn triangles(&self)->usize {self.positions.len()/3}
    pub fn vertex_bytes(&self)->usize {self.positions.len()*48}
}
const CORNERS:[[i64;3];8]=[[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
// Identical Freudenthal triangulation in every cell: face diagonals agree
// between adjacent cells and adjacent chunks. No radial shrinking.
const TETS:[[usize;4];6]=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
/// Canonical direction guarantees the same cut on shared tetrahedral/chunk edges.
/// The cell lattice stays fixed. Only the location of the surface cut changes.
fn surface_cut(mut a:V,mut b:V,mut da:f64,mut db:f64)->V {
    if b<a {std::mem::swap(&mut a,&mut b);std::mem::swap(&mut da,&mut db);}
    debug_assert!((da>0.0)!=(db>0.0));
    let t=(da/(da-db)).clamp(0.0,1.0);
    add(a,scale(sub(b,a),0.5*(1.0-INTERPOLATION)+INTERPOLATION*t))
}
fn emit(mesh:&mut SurfaceMesh,origin:[i64;3],a:V,mut b:V,mut c:V,outward:V) {
    let mut n=cross(sub(b,a),sub(c,a));
    if dot(n,outward)<0.0 {std::mem::swap(&mut b,&mut c);n=scale(n,-1.0);}
    let n=unit(n);
    if length(n)<0.5{return;}
    // Material evaluates triplanar UVs in body space and combines a
    // continuous radial normal with the actual flat face normal for lighting.
    // Keep the vertex interface for existing tools; no dominant-axis cuts.
    for v in [a,b,c] {
        let w=add(v,origin.map(|i|i as f64));
        mesh.positions.push(v.map(|x|x as f32));
        mesh.normals.push(n.map(|x|x as f32));
        mesh.uvs.push([w[0] as f32*0.5,w[2] as f32*0.5]);
        mesh.colors.push([1.0;4]);
    }
}
fn tetra(mesh:&mut SurfaceMesh,origin:[i64;3],p:[V;4],density:[f64;4]) {
    let flags=density.map(|d|d>0.0);
    let mut inside=[0_usize;4];let mut outside=[0_usize;4];
    let(mut ni,mut no)=(0,0);
    for i in 0..4 {
        if flags[i]{inside[ni]=i;ni+=1;}else{outside[no]=i;no+=1;}
    }
    if ni==0||no==0{return;}
    let centroid=|indices:&[usize]|scale(indices.iter().fold([0.0;3],|a,&i|add(a,p[i])),1.0/indices.len() as f64);
    let direction=sub(centroid(&outside[..no]),centroid(&inside[..ni]));
    let cut=|i:usize,j:usize|surface_cut(p[i],p[j],density[i],density[j]);
    if ni==1 {
        let a=inside[0];
        emit(mesh,origin,cut(a,outside[0]),cut(a,outside[1]),cut(a,outside[2]),direction);
    }else if no==1 {
        let a=outside[0];
        emit(mesh,origin,cut(a,inside[0]),cut(a,inside[1]),cut(a,inside[2]),direction);
    }else{
        let(a,b,c,d)=(cut(inside[0],outside[0]),cut(inside[0],outside[1]),
                      cut(inside[1],outside[1]),cut(inside[1],outside[0]));
        emit(mesh,origin,a,b,c,direction);emit(mesh,origin,a,c,d,direction);
    }
}
pub fn mesh_chunk(spec:PlanetSpec,chunk:Chunk3)->SurfaceMesh {
    let mut mesh=SurfaceMesh::default();
    // Public entry point rejects impossible chunks before multiplying indices.
    let limit=(spec.radius+SIDE)/SIDE+1;
    if [chunk.x,chunk.y,chunk.z].iter().any(|v|v.unsigned_abs()>limit as u64){return mesh;}
    let o=chunk.origin();
    if classify(spec,o,SIDE)!=CellClass::Boundary{return mesh;}
    const N:usize=17;
    let mut samples=[0.0_f64;N*N*N];
    let index=|x:usize,y:usize,z:usize|x+N*(y+N*z);
    for z in 0..N {for y in 0..N {for x in 0..N {
        samples[index(x,y,z)]=spec.density([o[0]+x as i64,o[1]+y as i64,o[2]+z as i64]);
    }}}
    for z in 0..16 {for y in 0..16 {for x in 0..16 {
        let density=CORNERS.map(|d|samples[index(x+d[0] as usize,y+d[1] as usize,z+d[2] as usize)]);
        if density.iter().all(|&d|d>0.0)||density.iter().all(|&d|d<0.0){continue;}
        let p=CORNERS.map(|d|[x as f64+d[0] as f64,y as f64+d[1] as f64,z as f64+d[2] as f64]);
        for t in TETS {tetra(&mut mesh,o,t.map(|i|p[i]),t.map(|i|density[i]));}
    }}}
    mesh
}

#[derive(Clone,Debug)]
pub struct PlanetFlight {
    pub position:V,
    pub heading:V,
    pub pitch:f64,
    pub falling:bool,
    velocity:V, // forward, strafe, radial
}
impl PlanetFlight {
    pub fn new(spec:PlanetSpec)->Self {
        let up=[3.0_f64.sqrt()*0.5,0.5,0.0];
        Self{position:scale(up,spec.radius_along(up)+12.0),heading:[0.0,0.0,-1.0],pitch:-0.40,falling:false,velocity:[0.0;3]}
    }
    pub fn up(&self)->V {unit(self.position)}
    pub fn forward(&self)->V {add(scale(self.heading,self.pitch.cos()),scale(self.up(),self.pitch.sin()))}
    pub fn altitude(&self,spec:PlanetSpec)->f64 {spec.altitude_at(self.position)}
    pub fn speed(&self)->f64 {length(self.velocity)}
    pub fn stop(&mut self){self.velocity=[0.0;3];}
    pub fn toggle_fall(&mut self){self.falling=!self.falling;self.velocity[2]=0.0;}
    pub fn look(&mut self,dx:f64,dy:f64) {
        if !dx.is_finite()||!dy.is_finite(){return;}
        self.heading=unit(rotate(self.heading,self.up(),-dx));
        self.pitch=(self.pitch-dy).clamp(-1.54,1.54);
    }
    pub fn step(&mut self,spec:PlanetSpec,axes:V,dt:f64,boost:bool,settings:Settings) {
        if !dt.is_finite()||dt<=0.0||!axes.iter().all(|x|x.is_finite()){return;}
        let dt=dt.min(0.1);let axes=axes.map(|v|v.clamp(-1.0,1.0));
        if axes[2]!=0.0&&self.falling{self.falling=false;self.velocity[2]=0.0;}
        let speed=settings.speed as f64*if boost{settings.boost_tenths as f64/10.0}else{1.0};
        let target=scale(axes,speed/length(axes).max(1.0));
        let tau=settings.smoothing_ms as f64/1000.0;
        let alpha=if tau==0.0{1.0}else{-(-dt/tau).exp_m1()};
        let mut delta=[0.0;3];
        for i in 0..3 {
            if i==2&&self.falling {
                let g=dot(spec.gravity(self.position),self.up());
                delta[i]=self.velocity[i]*dt+0.5*g*dt*dt;
                self.velocity[i]=(self.velocity[i]+g*dt).max(-150.0);
            }else{
                let old=self.velocity[i];delta[i]=target[i]*dt+(old-target[i])*tau*alpha;
                self.velocity[i]=old+(target[i]-old)*alpha;
            }
        }
        let up=self.up();
        let right=unit(cross(self.heading,up));
        let tangent=add(scale(self.heading,delta[0]),scale(right,delta[1]));
        let d=length(tangent);
        let r=length(self.position);
        let mut next_up=up;
        if d>1e-10 {
            let axis=unit(cross(up,tangent));
            let angle=d/r;
            next_up=unit(rotate(up,axis,angle));
            let h=rotate(self.heading,axis,angle);
            self.heading=unit(sub(h,scale(next_up,dot(h,next_up))));
        }
        // Conservative outer envelope of the hybrid surface mesh, not a full
        // per-facet collision solver. No underground entry in this prototype.
        // Following latitude preserves radial altitude above the oblate surface.
        let desired=r-spec.radius_along(up)+delta[2]+spec.radius_along(next_up);
        let floor=spec.surface_floor_at(next_up);
        let new_r=desired.max(floor);
        if desired<=floor{self.velocity[2]=0.0;}
        self.position=scale(next_up,new_r);
    }
    pub fn stress(&mut self,spec:PlanetSpec,seconds:f64) {
        let a=seconds*0.25;
        let (s,c)=a.sin_cos();
        let height=8.0+spec.radius as f64*(0.6+0.6*(a*0.5).sin());
        let up=[s,c,0.0];self.position=scale(up,spec.radius_along(up)+height);
        self.heading=[c,-s,0.0];self.pitch=-0.75;self.falling=false;self.velocity=[0.0;3];
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::{BTreeMap,BTreeSet};
    fn spec(r:i64)->PlanetSpec {PlanetSpec::new(r).unwrap()}
    #[test] fn presets_are_finite_and_valid(){
        assert_eq!(MapChoice::ALL.map(|m|m.radius()),[None,Some(32),Some(64),Some(128)]);
        assert_eq!(MapChoice::Planet128.next(),MapChoice::Prairie);
        assert!(PlanetSpec::new(0).is_none()&&PlanetSpec::new(129).is_none());
        assert!(!spec(32).inside([i64::MIN,0,0]));
    }
    #[test] fn constant_cubic_grid_at_every_depth(){
        assert_eq!(Chunk3::containing([-1,-16,-17]),Chunk3{x:-1,y:-1,z:-2});
        assert!(spec(32).inside([0,0,0]));assert!(spec(32).inside([32,0,0]));
        assert!(!spec(32).inside([33,0,0]));
        assert_eq!(classify(spec(32),[0,0,0],16),CellClass::Solid);
        assert_eq!(classify(spec(32),[32,32,32],16),CellClass::Empty);
    }
    #[test] fn octree_matches_exhaustive_boundary_chunk_scan(){
        for r in [16,32,64,128] {
            let s=spec(r);let p=plan(s);
            let mut expected=BTreeSet::new();let extent=r/SIDE+2;
            for x in -extent..=extent{for y in -extent..=extent{for z in -extent..=extent{
                let c=Chunk3{x,y,z};if classify(s,c.origin(),SIDE)==CellClass::Boundary{expected.insert(c);}
            }}}
            assert_eq!(p.surface.iter().copied().collect::<BTreeSet<_>>(),expected);
            assert_eq!(p.surface.len(),expected.len());
            assert!(p.empty_nodes>0);
            if r>=32 {assert!(p.solid_nodes>0);}
        }
    }
    #[test] fn mesh_only_exists_at_boundary_and_is_reproducible(){
        let s=spec(32);
        assert_eq!(mesh_chunk(s,Chunk3{x:0,y:0,z:0}).triangles(),0);
        assert_eq!(mesh_chunk(s,Chunk3{x:100,y:0,z:0}).triangles(),0);
        let c=Chunk3{x:0,y:2,z:0};
        let a=mesh_chunk(s,c);let b=mesh_chunk(s,c);
        assert!(a.triangles()>0);assert_eq!(a.positions,b.positions);
        assert_eq!(a.normals,b.normals);assert_eq!(a.uvs,b.uvs);
        assert_eq!(a.positions.len(),a.colors.len());
    }
    fn verify_closed_surface(s:PlanetSpec)->usize {
        let mut edges:BTreeMap<([i64;3],[i64;3]),u32>=BTreeMap::new();
        let mut triangles=0;
        for c in plan(s).surface {
            let o=c.origin();let mesh=mesh_chunk(s,c);
            for (i,t) in mesh.positions.chunks_exact(3).enumerate(){
                triangles+=1;
                // Shared face vertices are bit-identical in body coordinates
                // for axes on the seam; quantize only for whole-body edge keys.
                let p=|v:[f32;3]|std::array::from_fn(|k|((o[k] as f64+v[k] as f64)*100_000.0).round() as i64);
                for v in t{
                    let w=add(v.map(f64::from),o.map(|x|x as f64));
                    assert!(s.altitude_at(w).abs()<0.20,"large radial deviation {w:?}");
                    assert!(v.iter().all(|x|x.is_finite()&&*x>=0.0&&*x<=16.0));
                }
                let a=t[0].map(f64::from);let b=t[1].map(f64::from);let d=t[2].map(f64::from);
                let normal=unit(cross(sub(b,a),sub(d,a)));
                assert!(length(normal)>0.99);
                assert!(dot(normal,mesh.normals[i*3].map(f64::from))>0.999);
                for (u,v) in [(0,1),(1,2),(2,0)]{
                    let (a,b)=(p(t[u]),p(t[v]));let key=if a<b{(a,b)}else{(b,a)};
                    *edges.entry(key).or_default()+=1;
                }
            }
        }
        assert!(edges.values().all(|&n|n==2),"surface has an open or non-manifold edge");
        triangles
    }
    #[test] fn entire_small_planet_is_closed_across_chunk_seams(){
        assert_eq!(verify_closed_surface(spec(16)),28632);
    }
    #[test] fn oblate_surface_stays_closed_at_earth_and_extreme_flattening(){
        for (flattening,expected) in [(3353,28608),(150000,25952)]{
            let s=PlanetSpec::with_flattening(16,flattening).unwrap();
            assert_eq!(verify_closed_surface(s),expected);
        }
    }
    #[test] fn interpolated_cuts_reduce_terracing_and_are_canonical(){
        let mut old_error=0.0_f64;let mut new_error=0.0_f64;
        let s=spec(16);
        // Exhaustive axis and tetra-diagonal edge crossings near the surface.
        for x in -17..=17 {for y in -17..=17 {for z in -17..=17 {
            let a=[x,y,z];let da=s.density(a);
            for d in [[1,0,0],[0,1,0],[0,0,1],[1,1,0],[1,0,1],[0,1,1],[1,1,1]] {
                let b=[x+d[0],y+d[1],z+d[2]];let db=s.density(b);
                if (da>0.0)==(db>0.0){continue;}
                let a=a.map(|v|v as f64);let b=b.map(|v|v as f64);
                let cut=surface_cut(a,b,da,db);
                assert_eq!(cut,surface_cut(b,a,db,da));
                let ideal=(16.0_f64*16.0+0.5).sqrt();
                let mid=scale(add(a,b),0.5);
                old_error+=(length(mid)-ideal).powi(2);
                new_error+=(length(cut)-ideal).powi(2);
                for i in 0..3{assert!(cut[i]>=a[i]&&cut[i]<=b[i]);}
            }
        }}}
        assert!(new_error<old_error*0.10,"squared error did not decrease enough");
    }
    #[test] fn oblate_density_changes_poles_without_scaling_voxels(){
        let p=PlanetSpec::with_flattening(64,100_000).unwrap();
        assert!((p.radius_along([0.0,1.0,0.0])-57.6).abs()<1e-9);
        assert_eq!(p.radius_along([1.0,0.0,0.0]),64.0);
        assert!(p.inside([64,0,0])&&!p.inside([0,64,0]));
        assert!(p.inside([0,57,0])&&!p.inside([0,58,0]));
        let plan=plan(p);
        assert!(!plan.surface.is_empty());
        for c in plan.surface {
            let o=c.origin();let mesh=mesh_chunk(p,c);
            for v in mesh.positions{
                let world=add(v.map(f64::from),o.map(|x|x as f64));
                assert!(p.altitude_at(world).abs()<0.5);
            }
        }
    }
    #[test] fn oblate_orbit_retains_local_altitude_and_floor(){
        let p=PlanetSpec::with_flattening(64,150_000).unwrap();let mut f=PlanetFlight::new(p);
        let cfg=Settings{smoothing_ms:0,..Settings::default()};
        f.heading=unit(cross([0.0,0.0,1.0],f.up()));
        for _ in 0..4000 {f.step(p,[1.0,0.0,0.0],0.01,false,cfg);
            assert!((f.altitude(p)-12.0).abs()<1e-7);}
        f.toggle_fall();
        for _ in 0..4000 {f.step(p,[0.0;3],0.01,false,cfg);}
        assert!((f.altitude(p)-CLEARANCE).abs()<1e-8);
    }
    #[test] fn radial_gravity_is_finite_and_weakens_in_space(){
        let s=spec(32);
        assert_eq!(s.gravity([0.0;3]),[0.0;3]);
        assert!((s.gravity([32.0,0.0,0.0])[0]+9.81).abs()<1e-10);
        assert!((s.gravity([0.0,-64.0,0.0])[1]-9.81/4.0).abs()<1e-10);
        assert!((length(s.gravity([0.0,16.0,0.0]))-9.81/2.0).abs()<1e-10);
    }
    #[test] fn flight_crosses_poles_without_roll_discontinuity(){
        let s=spec(32);let mut f=PlanetFlight::new(s);
        f.heading=unit(cross([0.0,0.0,1.0],f.up()));
        let start=f.position;let settings=Settings{smoothing_ms:0,..Settings::default()};
        let period=std::f64::consts::TAU*length(start)/10.0;
        let steps=4000;
        for _ in 0..steps{
            f.step(s,[1.0,0.0,0.0],period/steps as f64,false,settings);
            assert!(dot(f.up(),f.heading).abs()<1e-9);
            assert!((length(f.heading)-1.0).abs()<1e-9);
            assert!((length(f.position)-length(start)).abs()<1e-8);
        }
        assert!(length(sub(f.position,start))<1e-6);
    }
    #[test] fn orbit_is_not_bounded_by_a_square_or_ceiling(){
        let s=spec(32);let mut f=PlanetFlight::new(s);
        let settings=Settings{smoothing_ms:0,..Settings::default()};
        for _ in 0..1000{f.step(s,[0.0,0.0,1.0],0.1,true,settings);}
        assert!(f.altitude(s)>1000.0);
        f.toggle_fall();for _ in 0..10{f.step(s,[0.0;3],0.1,false,settings);}
        assert!(f.falling&&f.speed()>0.0);
    }
    #[test] fn fall_cannot_cross_the_conservative_surface(){
        let s=spec(32);let mut f=PlanetFlight::new(s);f.toggle_fall();
        for _ in 0..2000{f.step(s,[0.0;3],0.01,false,Settings::default());}
        assert!((length(f.position)-s.surface_floor()).abs()<1e-9);
        assert!(f.speed()<1e-9);
        f.step(s,[0.0,0.0,1.0],0.1,false,Settings::default());
        assert!(!f.falling&&f.altitude(s)>CLEARANCE);
    }
}
