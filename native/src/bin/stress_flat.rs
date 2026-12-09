use brume_native::{stress_position, Chunk, Stream, RADII};
use std::time::Instant;

fn main() {
    let mut args = std::env::args().skip(1);
    let steps: u64 = args.next().map(|s| s.parse().expect("number of ticks")).unwrap_or(36_000);
    let load: usize = args.next().map(|s| s.parse().expect("load 0..4")).unwrap_or(2);
    let radius = *RADII.get(load).expect("load must be 0..4");
    assert!((1..=2_160_000).contains(&steps), "ticks must be between 1 and 2160000");
    let output = args.next();
    let max_allowed = (2 * usize::from(radius) + 1).pow(2);
    let mut stream = Stream::default();
    let mut timings = Vec::with_capacity(steps as usize);
    let (mut entering, mut leaving, mut changed, mut peak) = (0_u64, 0_u64, 0_u64, 0_usize);
    let start = Instant::now();
    for tick in 0..steps {
        let (x, z) = stress_position(tick);
        let c = Chunk::from_world(x, z).unwrap();
        let t = Instant::now();
        if let Some(delta) = stream.update(c, radius) {
            changed += 1;
            entering += delta.entering.len() as u64;
            leaving += delta.leaving.len() as u64;
            assert!(delta.leaving.iter().all(|c| !stream.resident().contains(c)));
            assert!(delta.entering.iter().all(|c| stream.resident().contains(c)));
        }
        timings.push(t.elapsed().as_nanos());
        peak = peak.max(stream.resident().len());
        assert!(stream.resident().contains(&c));
        assert!(peak <= max_allowed);
    }
    let elapsed = start.elapsed().as_secs_f64();
    timings.sort_unstable();
    let percentile = |p: f64| timings[((timings.len() - 1) as f64 * p) as usize] as f64 / 1000.0;
    let report = format!(
        "{{\"scenario\":\"flat-horizontal-flight-v1\",\"ticks\":{},\"load\":{},\"radius_chunks\":{},\"resident_limit\":{},\"peak_resident\":{},\"final_resident\":{},\"stream_transitions\":{},\"entered\":{},\"left\":{},\"planner_p50_us\":{:.3},\"planner_p95_us\":{:.3},\"planner_p99_us\":{:.3},\"wall_seconds\":{:.3},\"gpu_measured\":false,\"ram_measured\":false}}",
        steps, load, radius, max_allowed, peak, stream.resident().len(), changed, entering, leaving,
        percentile(0.50), percentile(0.95), percentile(0.99), elapsed
    );
    println!("{report}");
    if let Some(path) = output { std::fs::write(path, &report).expect("write stress report"); }
}
