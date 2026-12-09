//! Local viewer preferences, independent of Bevy and campaign data.
use crate::astronomy::{SkySettings,SPIN_RATES,TIME_RATES};
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Settings {
    pub speed: u16,
    pub boost_tenths: u8,
    pub smoothing_ms: u16,
    pub sensitivity_percent: u16,
    pub fov_degrees: u8,
    pub load: usize,
    pub vsync: bool,
    pub msaa: bool,
    pub grouped: bool,
    pub hud: bool,
    pub sky:SkySettings,
}
impl Default for Settings {
    fn default() -> Self {
        Self { speed: 10, boost_tenths: 42, smoothing_ms: 60,
               sensitivity_percent: 100, fov_degrees: 45, load: crate::DEFAULT_LOAD,
               vsync: true, msaa: true, grouped: true, hud: true, sky:SkySettings::default() }
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Setting { Speed, Boost, Smoothing, Sensitivity, Fov, Horizon, Vsync, Msaa, Grouped, Hud, Spin, TimeRate, PauseTime, Tilt, Shape, SunIntensity, SunVisible, MoonVisible, Atmosphere, SolarGlow }
impl Setting {
    pub const ALL: [Self; 10] = [Self::Speed, Self::Boost, Self::Smoothing, Self::Sensitivity,
        Self::Fov, Self::Horizon, Self::Vsync, Self::Msaa, Self::Grouped, Self::Hud];
    pub const SKY:[Self;10]=[Self::Spin,Self::TimeRate,Self::PauseTime,Self::Tilt,Self::Shape,Self::SunIntensity,Self::SunVisible,Self::MoonVisible,Self::Atmosphere,Self::SolarGlow];
    pub fn name(self) -> &'static str {
        match self {
            Self::Speed => "Vitesse de vol", Self::Boost => "Acceleration (Maj)",
            Self::Smoothing => "Lissage du mouvement", Self::Sensitivity => "Sensibilite souris",
            Self::Fov => "Champ de vision vertical", Self::Horizon => "Horizon / charge planete",
            Self::Vsync => "Synchronisation verticale", Self::Msaa => "Anticrenelage",
            Self::Grouped => "Rendu prairie", Self::Hud => "Diagnostics en jeu",
            Self::Spin=>"Rotation (Terre = 100%)",Self::TimeRate=>"Vitesse du temps",Self::PauseTime=>"Horloge",
            Self::Tilt=>"Inclinaison axe",Self::Shape=>"Facteur aplatissement",Self::SunIntensity=>"Intensite soleil",
            Self::SunVisible=>"Disque solaire",Self::MoonVisible=>"Lune visible",Self::Atmosphere=>"Atmosphere (prototype)",Self::SolarGlow=>"Eclat solaire",
        }
    }
    pub fn toggle(self) -> bool { matches!(self, Self::Vsync | Self::Msaa | Self::Grouped | Self::Hud | Self::PauseTime | Self::SunVisible | Self::MoonVisible | Self::Atmosphere | Self::SolarGlow) }
}
fn bounded(value: i32, min: i32, max: i32) -> i32 { value.clamp(min, max) }
impl Settings {
    pub fn adjust(&mut self, field: Setting, direction: i32) {
        let d = direction.signum();
        if d == 0 { return; }
        match field {
            Setting::Speed => self.speed = bounded(i32::from(self.speed) + 2*d, 2, 60) as u16,
            Setting::Boost => self.boost_tenths = bounded(i32::from(self.boost_tenths) + 5*d, 10, 80) as u8,
            Setting::Smoothing => self.smoothing_ms = bounded(i32::from(self.smoothing_ms) + 20*d, 0, 240) as u16,
            Setting::Sensitivity => self.sensitivity_percent = bounded(i32::from(self.sensitivity_percent) + 25*d, 25, 400) as u16,
            Setting::Fov => self.fov_degrees = bounded(i32::from(self.fov_degrees) + 5*d, 35, 100) as u8,
            Setting::Horizon => self.load = bounded(self.load as i32 + d, 0, (crate::RADII.len()-1) as i32) as usize,
            Setting::Vsync => self.vsync = !self.vsync,
            Setting::Msaa => self.msaa = !self.msaa,
            Setting::Grouped => self.grouped = !self.grouped,
            Setting::Hud => self.hud = !self.hud,
            Setting::Spin=>self.sky.spin=bounded(self.sky.spin as i32+d,0,(SPIN_RATES.len()-1) as i32) as usize,
            Setting::TimeRate=>self.sky.time_rate=bounded(self.sky.time_rate as i32+d,0,(TIME_RATES.len()-1) as i32) as usize,
            Setting::PauseTime=>self.sky.paused=!self.sky.paused,
            Setting::Tilt=>self.sky.tilt_centideg=bounded(i32::from(self.sky.tilt_centideg)+100*d,0,9000) as u16,
            Setting::Shape=>self.sky.shape_percent=bounded(i32::from(self.sky.shape_percent)+25*d,0,1000) as u16,
            Setting::SunIntensity=>self.sky.intensity_percent=bounded(i32::from(self.sky.intensity_percent)+10*d,0,200) as u16,
            Setting::SunVisible=>self.sky.sun_visible=!self.sky.sun_visible,
            Setting::MoonVisible=>self.sky.moon_visible=!self.sky.moon_visible,
            Setting::Atmosphere=>self.sky.atmosphere=!self.sky.atmosphere,
            Setting::SolarGlow=>self.sky.solar_glow=!self.sky.solar_glow,
        }
    }
    pub fn label(self, field: Setting) -> String {
        match field {
            Setting::Speed => format!("{} u/s", self.speed),
            Setting::Boost => format!("x{:.1}", self.boost_tenths as f32 / 10.0),
            Setting::Smoothing => if self.smoothing_ms == 0 { "Direct".into() } else { format!("{} ms", self.smoothing_ms) },
            Setting::Sensitivity => format!("{} %", self.sensitivity_percent),
            Setting::Fov => format!("{} deg", self.fov_degrees),
            Setting::Horizon => format!("+/-{} / {} ch./img", crate::RADII[self.load], crate::planet::INSTALL_BUDGETS[self.load]),
            Setting::Vsync => if self.vsync { "Active (FIFO)" } else { "Desactive" }.into(),
            Setting::Msaa => if self.msaa { "MSAA x4" } else { "Desactive" }.into(),
            Setting::Grouped => if self.grouped { "Groupe (prairie)" } else { "Par chunk (A/B)" }.into(),
            Setting::Hud => if self.hud { "Visible" } else { "Masque" }.into(),
            Setting::Spin=>format!("{} %",SPIN_RATES[self.sky.spin]),
            Setting::TimeRate=>format!("x{}",TIME_RATES[self.sky.time_rate]),
            Setting::PauseTime=>if self.sky.paused{"Pause"}else{"Active"}.into(),
            Setting::Tilt=>format!("{:.2} deg",self.sky.tilt_centideg as f64/100.0),
            Setting::Shape=>format!("x{:.2} / {:.3}%",self.sky.shape_percent as f64/100.0,self.sky.flattening_ppm() as f64/10000.0),
            Setting::SunIntensity=>format!("{} %",self.sky.intensity_percent),
            Setting::SunVisible=>if self.sky.sun_visible{"Visible"}else{"Masque"}.into(),
            Setting::MoonVisible=>if self.sky.moon_visible{"Visible"}else{"Masquee"}.into(),
            Setting::Atmosphere=>if self.sky.atmosphere{"Coque 100 km"}else{"Vide spatial"}.into(),
            Setting::SolarGlow=>if self.sky.solar_glow{"Halo + bloom"}else{"Disque seul"}.into(),
        }
    }
    pub fn encode(self) -> String {
        format!("version=1\nspeed={}\nboost={}\nsmoothing={}\nsensitivity={}\nfov={}\nload={}\nvsync={}\nmsaa={}\ngrouped={}\nhud={}\nspin={}\ntime_rate={}\npaused={}\ntilt={}\nshape={}\nsun_intensity={}\nsun_visible={}\nmoon_visible={}\natmosphere={}\nsolar_glow={}\n",
            self.speed, self.boost_tenths, self.smoothing_ms, self.sensitivity_percent,
            self.fov_degrees, self.load, self.vsync, self.msaa, self.grouped, self.hud,
            self.sky.spin,self.sky.time_rate,self.sky.paused,self.sky.tilt_centideg,self.sky.shape_percent,
            self.sky.intensity_percent,self.sky.sun_visible,self.sky.moon_visible,self.sky.atmosphere,self.sky.solar_glow)
    }
    pub fn decode(text: &str) -> Self {
        let mut s = Self::default();
        if !text.lines().any(|l| l.trim() == "version=1") { return s; }
        for line in text.lines() {
            let Some((key, raw)) = line.split_once('=') else { continue; };
            let n = raw.trim().parse::<i32>().ok();
            let b = raw.trim().parse::<bool>().ok();
            match key.trim() {
                "speed" => if let Some(v)=n { s.speed=bounded(v,2,60) as u16; },
                "boost" => if let Some(v)=n { s.boost_tenths=bounded(v,10,80) as u8; },
                "smoothing" => if let Some(v)=n { s.smoothing_ms=bounded(v,0,240) as u16; },
                "sensitivity" => if let Some(v)=n { s.sensitivity_percent=bounded(v,25,400) as u16; },
                "fov" => if let Some(v)=n { s.fov_degrees=bounded(v,35,100) as u8; },
                "load" => if let Some(v)=n { s.load=bounded(v,0,(crate::RADII.len()-1) as i32) as usize; },
                "vsync" => if let Some(v)=b { s.vsync=v; },
                "msaa" => if let Some(v)=b { s.msaa=v; },
                "grouped" => if let Some(v)=b { s.grouped=v; },
                "hud" => if let Some(v)=b { s.hud=v; },
                "spin"=>if let Some(v)=n{s.sky.spin=bounded(v,0,(SPIN_RATES.len()-1) as i32) as usize;},
                "time_rate"=>if let Some(v)=n{s.sky.time_rate=bounded(v,0,(TIME_RATES.len()-1) as i32) as usize;},
                "paused"=>if let Some(v)=b{s.sky.paused=v;},
                "tilt"=>if let Some(v)=n{s.sky.tilt_centideg=bounded(v,0,9000) as u16;},
                "shape"=>if let Some(v)=n{s.sky.shape_percent=bounded(v,0,1000) as u16;},
                "sun_intensity"=>if let Some(v)=n{s.sky.intensity_percent=bounded(v,0,200) as u16;},
                "sun_visible"=>if let Some(v)=b{s.sky.sun_visible=v;},
                "moon_visible"=>if let Some(v)=b{s.sky.moon_visible=v;},
                "atmosphere"=>if let Some(v)=b{s.sky.atmosphere=v;},
                "solar_glow"=>if let Some(v)=b{s.sky.solar_glow=v;},
                _ => {}
            }
        }
        s
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sky_preferences_round_trip_and_legacy_settings_load(){
        let mut s=Settings::default();
        for f in Setting::SKY{s.adjust(f,1);}
        assert_eq!(Settings::decode(&s.encode()),s);
        assert_eq!(Settings::decode("version=1\nspeed=20").sky,SkySettings::default());
        let bad=Settings::decode("version=1\nspin=99\ntime_rate=-5\nshape=9999\ntilt=99999\nsun_intensity=-1");
        assert_eq!((bad.sky.spin,bad.sky.time_rate,bad.sky.shape_percent,bad.sky.tilt_centideg,bad.sky.intensity_percent),(6,0,1000,9000,0));
    }
    #[test]
    fn settings_round_trip_and_default() {
        let mut s = Settings::default();
        for f in Setting::ALL { s.adjust(f, 1); }
        assert_eq!(Settings::decode(&s.encode()), s);
        assert_eq!(Settings::decode("version=2\nspeed=60"), Settings::default());
    }
    #[test]
    fn malformed_settings_are_bounded_or_ignored() {
        let s=Settings::decode("version=1\nspeed=-500\nload=10000\nfov=NaN\nvsync=false\nmsaa=maybe\nsmoothing=999");
        assert_eq!((s.speed,s.load,s.fov_degrees,s.vsync,s.msaa,s.smoothing_ms),(2,4,45,false,true,240));
    }
    #[test]
    fn repeated_menu_changes_cannot_exceed_bounds() {
        let mut s=Settings::default();
        for _ in 0..100 { for f in Setting::ALL { if !f.toggle() { s.adjust(f,1); } } }
        assert_eq!((s.speed,s.boost_tenths,s.smoothing_ms,s.sensitivity_percent,s.fov_degrees,s.load),(60,80,240,400,100,4));
        for _ in 0..100 { for f in Setting::ALL { if !f.toggle() { s.adjust(f,-1); } } }
        assert_eq!((s.speed,s.boost_tenths,s.smoothing_ms,s.sensitivity_percent,s.fov_degrees,s.load),(2,10,0,25,35,0));
    }
}
