// Completion-to-completion intervals count actual rendered images, including
// CPU stalls. A requested frame that was already waiting is not idle time.
export function measuredFrameInterval(previous,now,cpu,requestedAt=null){
 if(!Number.isFinite(previous)||!Number.isFinite(now)||now<=previous)return null;
 const gap=now-previous;
 return gap<=600||cpu>=gap*.5||cpu>=600||
  Number.isFinite(requestedAt)&&requestedAt<=now&&requestedAt-previous<=600?gap:null;
}
export function createFrameMeter(){
 let samples=[],last=null;
 return {reset(){samples=[];last=null;},record(now,cpu,stats={},requestedAt=null){
  if(!Number.isFinite(now)||!Number.isFinite(cpu)||last&&now<=last.now)return;
  const interval=measuredFrameInterval(last?.now,now,cpu,requestedAt);
  if(last&&interval===null)samples=[];
  last={now,cpu,interval,triangles:stats.triangles||0,calls:stats.calls||0,phaseMs:stats.phaseMs||{}};
  samples.push(last);
  // Retain a slow interval in full even when its start is outside the window.
  while(samples.length>1&&samples[0].now<now-1000)samples.shift();
 },read(now){
  if(!last)return {idle:true,fps:null,cpu:null,triangles:0,calls:0};
  const idle=now-last.now>600,intervals=samples.map(s=>s.interval).filter(Number.isFinite).sort((a,b)=>a-b);
  const at=p=>intervals.length?intervals[Math.ceil(intervals.length*p)-1]:null;
  const sum=intervals.reduce((n,v)=>n+v,0),p99=at(.99);
  const slow=intervals.slice(-Math.max(1,Math.ceil(intervals.length*.01))),slowSum=slow.reduce((n,v)=>n+v,0);
  let peakPhase=null,peakPhaseMs=0,cpuPeak=0;for(const sample of samples){cpuPeak=Math.max(cpuPeak,sample.cpu);for(const [name,ms]of Object.entries(sample.phaseMs))if(Number.isFinite(ms)&&ms>peakPhaseMs){peakPhase=name;peakPhaseMs=ms;}}
  return {idle,cpuPeak,peakPhase,peakPhaseMs,fps:!idle&&sum>0?intervals.length*1000/sum:null,low1:!idle&&slowSum>0?slow.length*1000/slowSum:null,cpu:samples.reduce((n,s)=>n+s.cpu,0)/samples.length,triangles:last.triangles,calls:last.calls,p95:at(.95),p99,worst:intervals.at(-1)??null};
 }};
}
