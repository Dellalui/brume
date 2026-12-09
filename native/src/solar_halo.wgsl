#import bevy_pbr::forward_io::VertexOutput
@group(2) @binding(0) var<uniform> intensity:vec4<f32>;
@fragment
fn fragment(mesh:VertexOutput)->@location(0) vec4<f32>{
    // Quad spans five physical solar radii on each side; disk is r=1.
    let radial=length((mesh.uv*2.0-1.0)*5.0);
    if radial<1.0 || radial>=5.0 {discard;}
    let edge=1.0-smoothstep(3.0,5.0,radial);
    let inner=exp(-2.6*(radial-1.0));
    let outer=exp(-0.88*(radial-1.0));
    let glow=(0.24*inner+0.045*outer)*edge*intensity.x;
    // Bevy Add uses premultiplied-alpha blending; custom shaders must
    // multiply RGB themselves and write zero alpha to preserve background.
    return vec4<f32>(vec3<f32>(1.0,0.69,0.31)*glow,0.0);
}
