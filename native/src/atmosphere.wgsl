#import bevy_pbr::forward_io::VertexOutput
#import bevy_pbr::mesh_view_bindings::view

@group(2) @binding(0) var<uniform> body: vec4<f32>;
@group(2) @binding(1) var<uniform> sunlight: vec4<f32>;
@group(2) @binding(2) var<uniform> inverse_rotation: vec4<f32>;

fn local_vector(v:vec3<f32>)->vec3<f32>{
    let q=inverse_rotation.xyz;
    return v+2.0*cross(q,cross(q,v)+inverse_rotation.w*v);
}
// x/y = entry/exit. Invalid interval has y < x.
fn roots(o:vec3<f32>,d:vec3<f32>,r:f32)->vec2<f32>{
    let a=dot(d,d);
    let b=dot(o,d);
    let c=dot(o,o)-r*r;
    let h=b*b-a*c;
    if h<0.0 {return vec2<f32>(1.0,-1.0);}
    let s=sqrt(max(h,0.0));
    return vec2<f32>((-b-s)/a,(-b+s)/a);
}
@fragment
fn fragment(mesh:VertexOutput,@builtin(front_facing) front:bool)->@location(0) vec4<f32>{
    let radius=body.x;
    let metric=vec3<f32>(1.0,1.0/max(body.y,0.85),1.0);
    let origin=local_vector(view.world_position)*metric;
    let direction=local_vector(normalize(mesh.world_position.xyz-view.world_position));
    let ray=direction*metric;
    let outside=length(origin)>radius+body.z;
    if (outside&&!front)||(!outside&&front){discard;}
    let segment=roots(origin,ray,radius+body.z);
    let start=max(segment.x,0.0);
    var end=segment.y;
    let ground=roots(origin,ray,radius);
    if ground.y>=ground.x&&ground.y>start {
        if ground.x<=start{discard;}
        end=min(end,ground.x);
    }
    if end<=start{discard;}
    let sun=normalize(sunlight.xyz);
    let sun_ray=sun*metric;
    let step_len=(end-start)/8.0;
    var optical=0.0;
    var lit=0.0;
    // Eight bounded samples; shadow test against the ellipsoid.
    for(var i=0u;i<8u;i=i+1u){
        let p=origin+ray*(start+(f32(i)+0.5)*step_len);
        let altitude=max(length(p)-radius,0.0);
        let density=exp(-altitude/max(body.w,0.00001));
        let occlusion=roots(p,sun_ray,radius);
        let visible=select(1.0,0.0,occlusion.y>=occlusion.x&&occlusion.x>0.0);
        optical+=density*step_len;
        lit+=density*step_len*visible;
    }
    let depth=optical/max(body.w,0.00001);
    let illuminated=lit/max(optical,0.00001);
    let mu=dot(direction,sun);
    let phase=0.75*(1.0+mu*mu);
    let alpha=(1.0-exp(-0.15*depth))*illuminated*min(sunlight.w,1.0);
    let color=vec3<f32>(0.12,0.36,0.85)*phase*min(sunlight.w,2.0);
    return vec4<f32>(color,clamp(alpha,0.0,0.85));
}
