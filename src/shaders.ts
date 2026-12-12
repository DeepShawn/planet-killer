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
  uniform vec3 ocean, air, impact;
  void main() {
    vec3 N = normalize(n);
    vec3 sun = normalize(vec3(-.72, .67, .26));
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
    float heat = (.84-.66*noon)+wear*1.3+hotspot*1.4;
    vec3 magma = kind==3 ? air : vec3(1.,.295,.038);
    color *= 1.-.58*wear;
    color += magma*heat*pow(ember,.63)*2.15;
    color += vec3(1.,.76,.25)*heat*pow(ember,1.85)*2.9;
    color += flash*hotspot*vec3(1.,.74,.34)*4.;
    color += vec3(.015,.055,.15)*flash;
    vec3 sky = mix(ocean,air,.20);
    float directional = .22+.78*noon;
    color += sky*(.12*noon+1.83*pow(rim,3.25))*directional;
    color += air*pow(rim,8.)*(.18+1.07*noon);
    color += vec3(.96,.99,1.)*pow(rim,17.)*directional;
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
