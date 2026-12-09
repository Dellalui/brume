//! Embedded unlit triplanar material for the finite planet prototype.
//! The prairie continues to use its original StandardMaterial.
use bevy::{
    asset::load_internal_asset,
    prelude::*,
    reflect::TypePath,
    render::render_resource::{AsBindGroup,Shader,ShaderRef},
};
const SHADER:Handle<Shader>=Handle::weak_from_u128(0x10a7_d372_53ea_4764_92e1_68ab_22f1_5b70);

#[derive(Asset,TypePath,AsBindGroup,Debug,Clone)]
pub(crate) struct PlanetMaterial {
    #[texture(0)]
    #[sampler(1)]
    pub grass:Option<Handle<Image>>,
    #[uniform(2)]
    pub sun:Vec4,
    #[uniform(3)]
    pub shape:Vec4,
    #[uniform(4)]
    pub inverse_rotation:Vec4,
    #[uniform(5)]
    pub moon:Vec4,
}
impl Material for PlanetMaterial {
    fn fragment_shader()->ShaderRef {ShaderRef::Handle(SHADER.clone())}
}
pub(crate) struct PlanetMaterialPlugin;
impl Plugin for PlanetMaterialPlugin {
    fn build(&self,app:&mut App) {
        load_internal_asset!(app,SHADER,"planet_surface.wgsl",Shader::from_wgsl);
        app.add_plugins(MaterialPlugin::<PlanetMaterial>::default());
    }
}
