//! Optional bounded atmosphere shell. No camera-following sky color.
//! Single-scattering approximation; not a full atmospheric radiative solver.
use bevy::{
    asset::load_internal_asset,
    pbr::{MaterialPipeline,MaterialPipelineKey},
    prelude::*,
    reflect::TypePath,
    render::{mesh::MeshVertexBufferLayoutRef,
        render_resource::{AsBindGroup,RenderPipelineDescriptor,Shader,ShaderRef,SpecializedMeshPipelineError}},
};
use brume_native::astronomy;
use super::{menu::Options,planet_view::PlanetScene,sky_view::{Sky,body_rotation}};
const SHADER:Handle<Shader>=Handle::weak_from_u128(0x5c31_80b2_2197_41f1_aaa1_080f_3db1_71a9);

#[derive(Asset,TypePath,AsBindGroup,Debug,Clone)]
pub(crate) struct AtmosphereMaterial{
    #[uniform(0)] body:Vec4, // equatorial radius, polar ratio, shell height, density scale
    #[uniform(1)] sun:Vec4,
    #[uniform(2)] inverse_rotation:Vec4,
}
impl Material for AtmosphereMaterial {
    fn fragment_shader()->ShaderRef{ShaderRef::Handle(SHADER.clone())}
    fn alpha_mode(&self)->AlphaMode{AlphaMode::Blend}
    fn specialize(_: &MaterialPipeline<Self>,descriptor:&mut RenderPipelineDescriptor,
        _: &MeshVertexBufferLayoutRef,_:MaterialPipelineKey<Self>)->Result<(),SpecializedMeshPipelineError>{
        // Outside the atmosphere use its near surface; inside use its far
        // surface. Fragment shader selects the one appropriate to the view.
        descriptor.primitive.cull_mode=None;
        Ok(())
    }
}
pub(crate) struct AtmospherePlugin;
impl Plugin for AtmospherePlugin{
    fn build(&self,app:&mut App){
        load_internal_asset!(app,SHADER,"atmosphere.wgsl",Shader::from_wgsl);
        app.add_plugins(MaterialPlugin::<AtmosphereMaterial>{prepass_enabled:false,shadows_enabled:false,..default()});
    }
}
#[derive(Component)]
pub(crate) struct AtmosphereShell;
pub(crate) fn setup(mut commands:Commands,mut meshes:ResMut<Assets<Mesh>>,mut materials:ResMut<Assets<AtmosphereMaterial>>){
    let mesh=meshes.add(Sphere::new(1.0).mesh().uv(128,64));
    let material=materials.add(AtmosphereMaterial{body:Vec4::new(64.0,1.0,1.0,0.08),sun:Vec4::X,inverse_rotation:Vec4::W});
    commands.spawn((AtmosphereShell,Mesh3d(mesh),MeshMaterial3d(material),Transform::default(),Visibility::Hidden));
}
pub(crate) fn update(scene:Res<PlanetScene>,options:Res<Options>,sky:Res<Sky>,
    mut materials:ResMut<Assets<AtmosphereMaterial>>,mut shells:Query<(&mut Transform,&mut Visibility,&MeshMaterial3d<AtmosphereMaterial>),With<AtmosphereShell>>){
    for (mut t,mut visibility,handle) in &mut shells{
        let Some(spec)=scene.spec.filter(|_|options.0.sky.atmosphere)else{
            if *visibility!=Visibility::Hidden{*visibility=Visibility::Hidden;}continue;
        };
        let s=options.0.sky;
        if *visibility!=Visibility::Inherited{*visibility=Visibility::Inherited;}
        let height=astronomy::scale_reference(astronomy::ATMOSPHERE_HEIGHT_M,spec) as f32;
        let density=astronomy::scale_reference(astronomy::ATMOSPHERE_SCALE_HEIGHT_M,spec) as f32;
        let outer=spec.radius() as f32+height;
        let scale=Vec3::new(outer,outer*spec.polar_ratio() as f32,outer);
        let q=body_rotation(sky.0,s);
        if t.scale!=scale||t.rotation!=q{t.scale=scale;t.rotation=q;}
        let body=Vec4::new(spec.radius() as f32,spec.polar_ratio() as f32,height,density);
        let sun=Vec3::from_array(sky.0.sun_direction(s).map(|v|v as f32)).extend(s.intensity() as f32);
        let inverse_rotation=Vec4::from_array(q.inverse().to_array());
        if let Some(m)=materials.get(&handle.0){
            if m.body!=body||m.sun!=sun||m.inverse_rotation!=inverse_rotation{
                if let Some(m)=materials.get_mut(&handle.0){m.body=body;m.sun=sun;m.inverse_rotation=inverse_rotation;}
            }
        }
    }
}
