import {measureDistance,PLAY_PING_MS} from './play-protocol.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function paintPlayOverlay(ctx,width,height,project,{pings=[],charges=[],measurement=null,hud=null,now=performance.now()}={}){
 ctx.save();
 for(const p of pings){const age=now-p.localAt;if(age<0||age>=PLAY_PING_MS)continue;const q=project(p);if(!q)continue;const t=age/PLAY_PING_MS,alpha=1-t;ctx.globalAlpha=Math.max(.15,alpha);ctx.strokeStyle='#ffdc85';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(q.x,q.y,10+32*t,7+20*t,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(q.x,q.y-7);ctx.lineTo(q.x,q.y-34);ctx.stroke();ctx.fillStyle='#ffdc85';ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.fillText(String(p.name||'Ping').slice(0,60),q.x,q.y-40);}
 ctx.globalAlpha=1;
 for(const event of charges.slice(0,8)){const remaining=Math.max(0,event.config.duration-event.age);if(!remaining)continue;const q=project({...event.position,z:event.position.z+Math.min(2,Math.max(.8,event.config.radius*.12))});if(!q)continue;const label='Impact dans '+remaining.toFixed(1)+' s',x=Math.max(86,Math.min(width-86,q.x)),y=Math.max(30,Math.min(height-35,q.y-28)),ratio=clamp(remaining/event.config.duration,0,1);ctx.font='600 13px system-ui';ctx.textAlign='center';ctx.fillStyle='#13241eeb';ctx.strokeStyle='#e3b976';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(x-82,y-18,164,32,5);ctx.fill();ctx.stroke();ctx.fillStyle='#ffe2ad';ctx.fillText(label,x,y-4);ctx.fillStyle='#4b4534';ctx.fillRect(x-72,y+3,144,4);ctx.fillStyle='#e7ae60';ctx.fillRect(x-72,y+3,144*ratio,4);}
 if(measurement?.a&&measurement?.b){const a=project(measurement.a),b=project(measurement.b);if(a&&b){ctx.strokeStyle='#e3d49a';ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);const label=measureDistance(measurement.a,measurement.b).toFixed(1)+' cases · '+(measureDistance(measurement.a,measurement.b)*1.5).toFixed(1)+' m',x=(a.x+b.x)/2,y=(a.y+b.y)/2;ctx.font='600 12px system-ui';const w=ctx.measureText(label).width+18;ctx.fillStyle='#15231ee8';ctx.fillRect(x-w/2,y-22,w,24);ctx.fillStyle='#eee4c6';ctx.textAlign='center';ctx.fillText(label,x,y-6);}}
 if(hud){const bars=hud.bars||[],w=Math.min(680,Math.max(120,width-36)),x=(width-w)/2,cols=w>480?2:1,visible=bars.slice(0,Math.max(1,Math.floor((height-110)/26))*cols),h=38+Math.ceil(visible.length/cols)*26,y=Math.max(12,height-h-42);ctx.fillStyle='#15241eeb';ctx.strokeStyle='#9f8b58';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(x,y,w,h,7);ctx.fill();ctx.stroke();ctx.fillStyle='#ede2c2';ctx.textAlign='center';ctx.font='600 15px system-ui';ctx.fillText(hud.name,x+w/2,y+22,w-20);
 for(let i=0;i<visible.length;i++){const b=visible[i],yy=y+34+Math.floor(i/cols)*26,cell=(w-24)/cols,bx=x+12+(i%cols)*cell,bw=cell-6,ratio=clamp(b.value/Math.max(1,b.max),0,1);ctx.fillStyle='#0c1612';ctx.fillRect(bx,yy,bw,17);ctx.fillStyle=b.color;ctx.fillRect(bx,yy,bw*ratio,17);ctx.font='600 11px system-ui';ctx.fillStyle='#fff9e7';ctx.fillText(b.name+'  '+b.value+' / '+b.max,bx+bw/2,yy+12,bw-6);}
 }
 ctx.restore();
}
export function mergePings(current,incoming,now=performance.now()){
 const old=new Map(current.filter(p=>now-p.localAt<PLAY_PING_MS).map(p=>[p.id,p]));
 for(const p of incoming||[]){if(!old.has(p.id))old.set(p.id,{...p,localAt:now-Math.max(0,p.age||0)});}
 return [...old.values()].filter(p=>now-p.localAt<PLAY_PING_MS);
}
