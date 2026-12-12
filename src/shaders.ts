export const globeVertex = /* glsl */ `
  varying vec3 n;
  varying vec2 coord;
  varying vec3 local;
  void main() {
    n = normalMatrix * normal;
    coord = uv;
    local = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

export const globeFragment = /* glsl */ `
  varying vec3 n;
  varying vec2 coord;
  varying vec3 local;
  uniform sampler2D surface, cities, clouds, noiseMap;
  uniform float clock, wear, flash, seed;
  uniform int kind;
  uniform bool preview;
  uniform vec3 ocean, air, impact;
  // Signed distance to the voids carved out of the globe, in object space.
  uniform highp sampler3D cavities;
  uniform vec3 ray;
  uniform vec4 hits[6];
  uniform mat3 localToView;
  uniform float depthScale;
  uniform bool excavated;

  float voidDistance(vec3 p) {
    vec3 uvw = p * (63.5 / 128.) + .5;
    return textureLod(cavities, uvw, 0.).r * .6375 - .32;
  }

  // Use the actual intersected wall, including the back of a tilted bore.
  vec3 wallNormal(vec3 p) {
    vec2 h = vec2(.013,0.);
    vec3 g = vec3(
      voidDistance(p+h.xyy)-voidDistance(p-h.xyy),
      voidDistance(p+h.yxy)-voidDistance(p-h.yxy),
      voidDistance(p+h.yyx)-voidDistance(p-h.yyx)
    );
    return normalize(g+vec3(.00001));
  }

  vec3 rockTexture(vec3 p,vec3 normal) {
    vec3 w = normal*normal;
    vec3 q = p*.47 + seed;
    return textureLod(noiseMap,q.xy,0.).rgb*w.z +
           textureLod(noiseMap,q.zy,0.).rgb*w.x +
           textureLod(noiseMap,q.xz,0.).rgb*w.y;
  }

  vec3 mantle(vec3 pos,float travel,float warmth,vec3 sun) {
    vec3 wall = wallNormal(pos);
    vec3 normal = localToView*wall;
    float radial = length(pos);
    float crust = max(0.,1.-radial);
    vec3 stone = rockTexture(pos,wall);
    vec3 grit = rockTexture(pos*3.6,wall);
    float grain = stone.r*.75+grit.g*.25;
    float mineral = crust+.027*(stone.g-.5)+.006*grit.r;
    float shelf = fract(8.5*mineral+.22*grain);
    float layers = smoothstep(.67,.98,shelf);
    float facing = max(0.,normal.z);
    float slope = max(0.,dot(normal,sun));
    float ambient = exp(-travel*3.3);
    // A rim casts a shadow across the inner wall if the sunward ray crosses crust.
    vec3 skyRay = sun * localToView;
    float light = 1.;
    for (int i=1;i<=3;i++){
      vec3 probe=pos+skyRay*(.046*float(i*i));
      float air = max(voidDistance(probe),length(probe)-1.);
      light=min(light,smoothstep(-.018,.012,air));
    }
    float heat = .08+.55*warmth;
    vec3 rock = mix(vec3(.027,.018,.026),vec3(.48,.398,.34),grain);
    rock *= (.09+ambient*(.27+slope*(.49+light*1.8)))*(.64+.52*grit.g+.4*layers);
    // The fractured outer lip catches daylight, with bands of incandescent rock deeper down.
    float lip = exp(-crust*46.);
    float lava = max(0.,stone.b-.03)*1.82 + pow(max(0.,grit.b),.7)*.45;
    float fault = pow(shelf,14.)*(.25+stone.g);
    float edge = lip*(.5+grain) + .38*exp(-abs(mineral-.088)*72.);
    float flux = (edge + fault*.9 + lava*1.17)*(.39+1.08*warmth+.19*wear);
    flux *= .25+.75*exp(-travel*1.85);
    float melt = smoothstep(.025,.115,crust)*exp(-travel*1.9)*(.37+lava+.5*grain)*facing;
    vec3 glow = vec3(1.,.209,.022);
    if(kind==2) glow = mix(glow,vec3(.13,.76,1.),.34);
    rock += glow*((.08+.20*grain)*heat*ambient+flux+1.7*melt*heat);
    rock += vec3(.38,.35,.32)*facing*slope*light*ambient;
    rock += vec3(1.,.65,.18)*(flux*flux*.47+warmth*melt);
    rock += vec3(.74,.8,.88)*lip*slope*(.17+.28*grit.g);
    return rock;
  }
  void main() {
    vec3 N = normalize(n);
    vec3 sun = normalize(vec3(-.72, .67, .26));
    gl_FragDepth=gl_FragCoord.z;
    vec3 origin = normalize(local);
    float opening = -.32;
    float warmth = 0.;
    if(excavated) {
      opening = voidDistance(origin);
      if(opening>-.09) {
        for(int i=0;i<6;i++){
          vec3 delta = origin-hits[i].xyz;
          warmth = max(warmth,hits[i].w * exp(-dot(delta,delta)*5.));
        }
      }
      if(opening>.002) {
        float limit = -2.*dot(origin,ray);
        float d=opening, t=0.;
        for(int i=0;i<120;i++) {
          t += max(.007,d*.65);
          if(t>=limit) discard;
          d = voidDistance(origin+ray*t);
          if(d<=.002) break;
        }
        // Only a ray that reaches empty space on the far side reveals the sky.
        gl_FragDepth=gl_FragCoord.z+t*depthScale;
        vec3 color=mantle(origin+ray*t,t,warmth,sun);
        color+=flash*vec3(1.,.54,.17)*exp(-length(impact-origin)*7.)*2.4;
        gl_FragColor=vec4(color,1.);
        return;
      }
    }
    float incidence = dot(N,sun);
    float noon = smoothstep(-.35,.55,incidence);
    float day = .055+.945*smoothstep(-.28,.99,incidence);
    float rim = 1.-max(0.,N.z);
    vec2 p = coord+vec2(seed,0.);
    vec3 tex = texture2D(noiseMap,p).rgb;
    float sub = texture2D(noiseMap,coord*vec2(3.,2.)).g;
    float relief = tex.r + (sub-.5)*.1;
    vec3 albedo, color;
    if(kind == 0) {
      vec3 land = texture2D(surface,coord).rgb;
      float sea = 1.-smoothstep(.008,.075,land.g-land.b+.029);
      float shore = smoothstep(.015,.15,land.g-land.b+.03);
      vec3 terrain = land*vec3(.97,1.25,1.18)+vec3(.045,.09,.09);
      vec3 water = vec3(.012,.084,.24)+land*vec3(.4,1.,1.56);
      albedo = mix(water,terrain,shore);
      albedo *= .81+sub*.34;
      vec2 cw = coord + vec2(clock*.0011, .0);
      float cloud = texture2D(clouds,cw).a;
      float shadow = texture2D(clouds,cw+vec2(-.002,.002)).a;
      float silver = pow(max(dot(reflect(-sun,N),vec3(0,0,1)),0.),15.);
      albedo += vec3(.45,.67,.79)*silver*sea;
      albedo *= (1.-shadow*.45);
      albedo = mix(albedo,vec3(.9,.975,1.),min(1.,cloud*1.27));
      color=albedo*day*1.01+albedo*vec3(.032,.058,.145)+vec3(.003,.014,.043);
      color+=vec3(.01,.118,.30)*smoothstep(-.27,.85,incidence);
      float urban = texture2D(cities,coord).r;
      color += vec3(1.,.57,.19)*max(urban-.12,0.)*1.8*(1.-noon)*(1.-cloud*.85);
    } else {
      if(kind == 1) {
        float band = sin(109.*coord.y + relief*5.+sin(coord.y*31.)*1.9);
        float v = sin(coord.y*36.+band*.25+tex.g*.86+relief);
        albedo = mix(ocean*.53,air,clamp(.36+.3*v+.12*band+tex.g*.21,0.,1.));
      } else if(kind == 2) {
        albedo = mix(ocean*.48,air,smoothstep(.32,.68,relief-tex.b*.31));
      } else {
        albedo = mix(ocean*.28,air*.92,smoothstep(.19,.88,relief));
        if(kind == 3) albedo *= vec3(.47,.39,.40)*(.5+sub);
      }
      color = albedo*(.12+day*1.22)*(.54+.95*tex.g+sub*.25);
    }
    // The fracture atlas follows object-space UVs, so damage stays on a rotating world.
    float strength = smoothstep(.24,.67,tex.g*.38+relief*.62+wear*.31);
    float line = tex.b * strength;
    float ember = max(0.,line-.018);
    if(kind==3) ember += max(0.,relief-.54)*1.65;
    if(kind==1) ember *= .17+wear;
    float distanceToImpact = length(impact-local);
    float hotspot = exp(-distanceToImpact*11.);
    float heat = (.84-.66*noon)+wear*1.15+hotspot*flash;
    // The menu shows a broken planet. In play the crust starts intact.
    if(!preview) heat *= min(1.,.02+wear*wear*1.35+warmth+.34*smoothstep(-.08,.0,opening));
    vec3 magma = kind==3 ? air : vec3(1.,.295,.038);
    color *= 1.-.58*wear;
    color += magma*heat*pow(ember,.63)*2.15;
    color += vec3(1.,.76,.25)*heat*pow(ember,1.85)*2.9;
    color += flash*hotspot*vec3(1.,.74,.34)*4.;
    // A curved pressure front races over the surface, avoiding the far hemisphere.
    if(flash>.001 && !preview) {
      float travel=1.-min(1.,flash);
      float offset=distanceToImpact-travel*.91-.06-.025*(tex.r-.5);
      float wave=exp(-abs(offset)*41.)*flash;
      color+=vec3(.88,.51,.21)*wave*(.45+.55*sub);
    }
    vec3 sky = mix(ocean,air,.20);
    float directional = .22+.78*noon;
    color += sky*(.12*noon+1.83*pow(rim,3.25))*directional;
    color += air*pow(rim,8.)*(.18+1.07*noon);
    color += vec3(.96,.99,1.)*pow(rim,17.)*directional;
    if(opening>-.088) {
      float border = max(0.,-opening);
      float ash = 1.-smoothstep(.006,.069,border+.03*(sub-.5));
      vec3 slope = localToView*wallNormal(origin);
      float bevel = max(0.,dot(normalize(N+1.4*slope),sun));
      vec3 ejecta = vec3(.125,.094,.086)*(.54+1.32*tex.g)*(.56+day+bevel*1.8);
      color=mix(color,ejecta,ash*.94);
      float lip = exp(-border*100.)*(.66+tex.g);
      float heat = lip*(.58+warmth*1.36)+tex.b*ash*(.75+1.9*warmth);
      color+=vec3(1.,.235,.025)*heat+vec3(1.,.69,.22)*heat*heat*.31;
    }
    gl_FragColor = vec4(color,1.);
  }
`

export const starVertex = /* glsl */ `
  attribute vec3 details;
  uniform float clock, density;
  varying vec3 data;
  void main() {
    data = vec3(details.x, details.y*(.82+.18*sin(clock*1.6+position.x*110.)),details.z);
    gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
    gl_PointSize = details.x*density;
  }
`
export const starFragment = /* glsl */ `
  varying vec3 data;
  void main(){
    vec2 p = abs(gl_PointCoord - .5)*2.;
    float r = length(p);
    float glow = max(0.,1.-r);
    float a = glow*glow;
    if(data.x>8.) a = pow(glow,6.)+1.2*exp(-p.x*p.y*160.)*glow*glow;
    gl_FragColor = vec4(mix(vec3(.43,.66,1.),vec3(1.,.92,.8),data.z),a*data.y);
  }
`
