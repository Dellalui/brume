//! CPU-only, reproducible mesh and flight stress. No GPU or RAM estimates.
use brume_native::{Settings,astronomy::{CelestialClock, SkySettings},planet::{self,PlanetSpec,PlanetFlight,CLEARANCE}};
use std::time::Instant;

fn main(){
    let mut args=std::env::args().skip(1);
    let radius:i64=args.next().map(|v|v.parse().expect("radius")).unwrap_or(64);
    let ticks:u64=args.next().map(|v|v.parse().expect("ticks")).unwrap_or(216_000);
    assert!((1..=2_160_000).contains(&ticks),"ticks must be between 1 and 2160000");
    let output=args.next();
    let flattening:u32=args.next().map(|s|s.parse().expect("flattening ppm")).unwrap_or(0);
    assert!(flattening<=150_000,"flattening must be 0..=150000 ppm");
    let spec=PlanetSpec::with_flattening(radius,flattening).expect("radius in 16..=128");
    let start=Instant::now();
    let p=planet::plan(spec);
    let plan_ms=start.elapsed().as_secs_f64()*1000.0;
    let start=Instant::now();
    let mut triangles=0_usize;let mut bytes=0_usize;let mut peak=0_usize;
    for &chunk in &p.surface{
        let mesh=planet::mesh_chunk(spec,chunk);
        assert!(mesh.triangles()>0);
        triangles+=mesh.triangles();bytes+=mesh.vertex_bytes();peak=peak.max(mesh.vertex_bytes());
        assert_eq!(mesh.positions.len(),mesh.normals.len());
        assert_eq!(mesh.positions.len(),mesh.uvs.len());
        assert_eq!(mesh.positions.len(),mesh.colors.len());
        // Each mesh is released before the next, unlike the GPU viewer.
    }
    let mesh_ms=start.elapsed().as_secs_f64()*1000.0;
    // Classification and triangle topology are unchanged by interpolated cuts.
    if flattening==0 {if let Some((chunks,tris))=match radius{16=>Some((32,28632)),32=>Some((80,115368)),
        64=>Some((296,461520)),128=>Some((1184,1846704)),_=>None}{
        assert_eq!(p.surface.len(),chunks);assert_eq!(triangles,tris);
    }}
    let mut orbit=PlanetFlight::new(spec);let mut manual=PlanetFlight::new(spec);
    let settings=Settings::default();let mut times=Vec::with_capacity(ticks as usize);
    let mut clock=CelestialClock::default();let sky=SkySettings{time_rate:4,..SkySettings::default()};
    let(mut day_ticks,mut night_ticks)=(0_u64,0_u64);
    let mut min_alt=f64::INFINITY;let mut max_alt=0.0_f64;let mut max_dot=0.0_f64;
    let start=Instant::now();
    for tick in 0..ticks{
        let t=Instant::now();
        orbit.stress(spec,tick as f64/60.0);
        clock.advance(1.0/60.0,sky);
        if clock.sunlight([1.0,0.0,0.0],sky)>0.0{day_ticks+=1;}else{night_ticks+=1;}
        assert!((planet::length(clock.sun_direction(sky))-1.0).abs()<1e-9);
        let sun_distance=brume_native::astronomy::scale_reference(brume_native::astronomy::AU_M,spec);
        let moon_distance=brume_native::astronomy::scale_reference(brume_native::astronomy::MOON_DISTANCE_M,spec);
        assert!((planet::length(clock.sun_offset(spec))-sun_distance).abs()<1e-7);
        assert!((planet::length(clock.moon_offset(spec))-moon_distance).abs()<1e-8);
        let [x,y,z]=clock.moon_axes(spec);
        let earth=planet::unit(planet::scale(clock.moon_offset(spec),-1.0));
        assert!(planet::length(planet::sub(z,earth))<1e-9);
        assert!(planet::length(planet::sub(planet::cross(x,y),z))<1e-9);
        let phase=clock.moon_phase(spec,[0.0;3]);
        assert!((0.0..=1.0).contains(&phase));
        assert!((0.0..=brume_native::astronomy::MOON_GROUND_GAIN+1e-12).contains(&clock.moon_ground_light(spec,sky)));
        let sample=[1.0,-2.0,3.0];
        let back=clock.inertial_to_body(clock.body_to_inertial(sample,sky),sky);
        assert!(planet::length(planet::sub(sample,back))<1e-9);
        let phase=(tick/600)%6;
        if tick%600==0{
            if phase==4&&!manual.falling{manual.toggle_fall();}
            if phase!=4&&manual.falling{manual.toggle_fall();}
        }
        let axes=match phase{0=>[1.0,0.0,0.0],1=>[0.0,1.0,0.0],
            2=>[0.0,0.0,1.0],3=>[0.0,0.0,-1.0],4=>[0.0;3],_=>[-1.0,0.0,0.0]};
        manual.look(0.002,0.0);
        manual.step(spec,axes,1.0/60.0,phase==0,settings);
        times.push(t.elapsed().as_nanos());
        for f in [&orbit,&manual]{
            assert!(f.position.iter().chain(f.heading.iter()).all(|v|v.is_finite()));
            let alt=f.altitude(spec);
            assert!(alt>=CLEARANCE-1e-8);
            let d=planet::dot(f.up(),f.heading).abs();
            assert!(d<1e-8);
            max_dot=max_dot.max(d);min_alt=min_alt.min(alt);max_alt=max_alt.max(alt);
        }
    }
    if ticks>=1440{assert!(day_ticks>0&&night_ticks>0,"accelerated clock must show both day and night");}
    let route_ms=start.elapsed().as_secs_f64()*1000.0;
    times.sort_unstable();
    let p95=times[((times.len()-1) as f64*0.95) as usize] as f64/1000.0;
    let report=format!("{{\"scenario\":\"hybrid-planet-cpu-v2\",\"radius\":{},\"flattening_ppm\":{},\"day_ticks\":{},\"night_ticks\":{},\"ticks\":{},\"simulated_seconds\":{:.3},\"octree_nodes\":{},\"boundary_chunks\":{},\"solid_nodes\":{},\"empty_nodes\":{},\"triangles\":{},\"raw_vertex_bytes_total\":{},\"peak_single_chunk_vertex_bytes\":{},\"planner_cpu_ms\":{:.3},\"mesh_cpu_ms\":{:.3},\"route_cpu_ms\":{:.3},\"step_p95_us\":{:.3},\"min_altitude\":{:.6},\"max_altitude\":{:.6},\"max_heading_up_dot\":{:.12},\"gpu_measured\":false,\"ram_measured\":false}}",
        radius,flattening,day_ticks,night_ticks,ticks,ticks as f64/60.0,p.visited_nodes,p.surface.len(),p.solid_nodes,p.empty_nodes,
        triangles,bytes,peak,plan_ms,mesh_ms,route_ms,p95,min_alt,max_alt,max_dot);
    println!("{report}");
    if let Some(path)=output{std::fs::write(path,report).expect("write stress report");}
}
