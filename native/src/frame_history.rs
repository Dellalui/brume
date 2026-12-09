//! Bounded real frame-interval diagnostics, not GPU timestamps.
const CAPACITY: usize=1024;
pub struct FrameHistory { samples:[f64;CAPACITY], next:usize, len:usize }
impl Default for FrameHistory {
    fn default()->Self { Self{samples:[0.0;CAPACITY],next:0,len:0} }
}
#[derive(Default,Clone,Copy,Debug)]
pub struct FrameSummary {
    pub count:usize, pub fps:f64, pub mean_ms:f64, pub p95_ms:f64, pub p99_ms:f64,
    pub max_ms:f64, pub low_1_fps:f64, pub low_01_fps:f64, pub above_33_ms:usize,
}
impl FrameHistory {
    pub fn clear(&mut self) { self.next=0; self.len=0; }
    pub fn push(&mut self, seconds:f64) {
        if !seconds.is_finite() || seconds<=0.0 { return; }
        self.samples[self.next]=seconds*1000.0;
        self.next=(self.next+1)%CAPACITY;
        self.len=(self.len+1).min(CAPACITY);
    }
    pub fn summary(&self)->FrameSummary {
        if self.len==0 { return FrameSummary::default(); }
        let mut sorted=self.samples;
        let values=&mut sorted[..self.len];
        values.sort_unstable_by(f64::total_cmp);
        let mean=values.iter().sum::<f64>()/self.len as f64;
        let percentile=|p:f64| values[((p*self.len as f64).ceil() as usize).saturating_sub(1)];
        let low=|p:f64| {
            let n=(self.len as f64*p).ceil() as usize;
            1000.0/(values[self.len-n..].iter().sum::<f64>()/n as f64)
        };
        FrameSummary{count:self.len,fps:1000.0/mean,mean_ms:mean,p95_ms:percentile(0.95),
            p99_ms:percentile(0.99),max_ms:values[self.len-1],low_1_fps:low(0.01),
            low_01_fps:low(0.001),above_33_ms:values.iter().filter(|v| **v>33.333).count()}
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn average_does_not_hide_slow_frames() {
        let mut h=FrameHistory::default();
        for _ in 0..99 {h.push(0.010);} h.push(0.100);
        let s=h.summary();
        assert!((s.fps-1000.0/10.9).abs()<0.001);
        assert_eq!(s.p95_ms,10.0); assert_eq!(s.p99_ms,10.0);
        assert_eq!(s.max_ms,100.0); assert_eq!(s.low_1_fps,10.0);
        assert_eq!(s.above_33_ms,1);
    }
    #[test]
    fn history_is_bounded_and_invalid_samples_ignored() {
        let mut h=FrameHistory::default(); h.push(f64::NAN);h.push(0.0);
        assert_eq!(h.summary().count,0);
        for _ in 0..2000 {h.push(0.01);}
        assert_eq!(h.summary().count,CAPACITY);
        h.clear();assert_eq!(h.summary().count,0);
    }
}
