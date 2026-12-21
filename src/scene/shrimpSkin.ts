import * as T from 'three'
import { bedHeight, type GroundUniforms } from './bed.ts'
import { lampGLSL } from './lightbar.ts'
import type { TransmittedLight } from './lens.ts'
import { tissue, toePositions } from './shrimp.ts'

// Share the same part codes across the mesh, colour pass and shadow pass.
const parts = Object.entries(tissue)
  .map(([name, id]) => `const int part_${name}=${id};`)
  .join('\n')
const varyings = `
  varying vec3 vRest;
  varying vec3 vInside;
  varying vec2 vLocal;
  varying vec3 vTissue;
  varying vec2 vAnimal;
`
const gait = `
  vec3 toeMotion(float stroke,float effort,float turn,float index,float side){
    float stride=fract(stroke+index*.382+side*.25);
    float recover=clamp((stride-.64)/.36,0.,1.);
    float rise=sin(recover*3.141593);
    float reach=min(stride,.64)-smoothstep(.0,1.,recover)*.64-.32;
    return vec3(.176*reach*(1.-.205*side*turn),.036*rise*rise*min(1.,effort*3.),
                side*(.017*rise+.022*reach*turn));
  }
`
export const footShadow =
  gait +
  `
  float grazingShadow(vec2 uv,vec3 gaitData){
    vec2 local=(uv-.5)*vec2(1.49,-.65);
    float sharpness=1.-smoothstep(.009,.034,fwidth(local.x));
    float cover=0.;
    const vec2 toes[3]=vec2[3](${toePositions.map(([x, , z]) => `vec2(${x},${z})`).join(',')});
    for(int i=0;i<3;i++){
      for(int j=-1;j<=1;j+=2){
        float side=float(j);
        vec3 foot=toeMotion(-gaitData.y-1.,gaitData.x,gaitData.z,float(i),side);
        vec2 offset=local-toes[i]*vec2(1.,side)-foot.xz;
        float d=dot(offset,offset);
        cover+=exp(-foot.y*61.)*(.55*exp(-d*6890.)+.23*exp(-d*1080.));
      }
    }
    return sharpness*min(.8,cover);
  }
`

const movement =
  gait +
  `
  attribute vec4 motion;
  attribute vec4 flex;
  attribute vec4 variation;
  uniform float cone;
  mat2 rotateLimb(float a){
    float s=sin(a),c=cos(a);
    return mat2(c,s,-s,c);
  }

  vec3 animateShrimp(vec3 p, inout vec3 n){
    float ph=motion.x, turn=clamp(motion.y,-2.,2.);
    float stroke=variation.y, effort=variation.z;
    float link=flex.x, index=flex.y, side=sign(flex.z);
    int part=int(flex.w+.5);
    float opacity=1.;
    float hinge=p.x;
    if(part==part_feeler){
      // A travelling wave lags behind the peduncle. Keep every root fixed.
      float wave=ph*.47-2.55*link+.79*side+index*1.87;
      p.y+=link*(.079*cos(wave)+.027*sin(1.78*wave+ph*.17));
      p.z+=link*(.085*sin(wave*.72)+.047*turn+.143*variation.w*link-.047*side*cos(ph*.57-index));
      p.x+=link*.028*sin(wave+.87);
      float r=.00029+.00191*pow(1.-link,2.);
      float pixel=cone*length((modelViewMatrix*instanceMatrix*vec4(p,1.)).xyz)/length(instanceMatrix[0].xyz);
      float dr=clamp(pixel-r,0.,.0057);
      p+=n*dr*min(1.,link*19.);
      opacity=clamp(1.36*r/(r+dr),.09,1.);
    }
    if(part==part_mouth){
      float beat=ph*4.3+side*1.26+1.033*index;
      p.xy+=vec2(.013*cos(beat),.021*sin(beat)+.012*motion.z)*link;
      p.z+=.008*cos(beat*.71)*side*link;
    }
    if(part==part_walk || part==part_claw){
      // Power stroke is a constant-speed translation in the local frame.
      // During recovery the foot lifts, swings forward and sets down again.
      hinge=-.1;
      float touch=smoothstep(2.,4.9,link);
      if(part==part_walk){
        vec3 offset=toeMotion(stroke,effort,turn,index,side);
        p+=offset*smoothstep(.25,4.3,link);
        touch*=1.-offset.y/.036;
      }else{
        // Alternate scraping the substrate and bringing the brushes to
        // the mouth. The second pair has a shorter, slightly delayed arc.
        float beat=ph*(2.13+.21*index)+side*1.61+index*1.75+.42*sin(ph*.79);
        float lift=smoothstep(-.36,.97,sin(beat));
        float reachOut=.5+.5*cos(beat-.62);
        float wrist=smoothstep(.25,3.94,link);
        p.y+=wrist*((.095+.019*index)*lift-.024*(1.-lift)+.008*motion.z);
        p.x+=wrist*(.034*reachOut-.034*lift*index+.022*lift-.019);
        p.z-=side*.038*lift*wrist;
        // The brush opens on approach, closes against the substrate
        // and remains closed as the wrist returns to the mouth.
        float tine=(abs(flex.z)-1.)*5.*smoothstep(4.,5.,link);
        float spread=.008*smoothstep(-.94,.66,cos(beat))*(1.-lift);
        p.z+=side*tine*spread;
        p.x-=tine*spread*.32;
        touch=smoothstep(2.9,5.,link)*(1.-lift);
      }
      if(touch>0.){
        vec3 world=(instanceMatrix*vec4(p,1.)).xyz;
        // Correct along the tilted local up axis. Re-evaluate the bed at
        // the displaced XZ so that the foot seats even on a steep bank.
        vec3 axis=instanceMatrix[1].xyz;
        float delta=(bedAt(world.xz)+.0012-world.y)/axis.y;
        if(touch>.84)delta=(bedAt(world.xz+delta*axis.xz)+.0012-world.y)/axis.y;
        p.y+=clamp(delta,-.094,.13)*touch;
      }
    }
    if(part==part_basket || part==part_comb){
      // Both the shaft and its setae rotate around the same thoracic socket.
      float beat=ph*1.85+index*11.+.12*side;
      float open=(.097+.045*motion.z)*sin(beat)+.052*cos(beat*.53)-.046*effort;
      vec2 joint=vec2(index,-.033);
      mat2 rake=rotateLimb(open);
      p.xy=joint+rake*(p.xy-joint);
      n.xy=rake*n.xy;
      p.z+=side*(.013+.014*sin(beat+.87))*smoothstep(.03,.14,-p.y);
      hinge=index;
    }
    if(part==part_stem || part==part_blade){
      float pair=floor(abs(flex.z)+.5)-1.;
      float lobe=5.*(abs(flex.z)-pair-1.);
      // Posterior pleopods lead. The two blades spread during the power
      // stroke, folding on the return to reduce their projected area.
      float beat=pelagic?stroke+pair*1.09:ph*2.48+pair*1.18;
      float open=.5+.5*cos(beat);
      float a=pelagic?.078+(.52+.247*effort)*sin(beat):.126*sin(beat);
      vec2 r=p.xy-flex.xy;
      float knee=pelagic?.078-.003*pair:.032;
      float lever=max(0.,-r.y-knee);
      float fold=1.-open;
      r.x+=lever*((pelagic?.56:.18)-lobe*.098)*fold;
      p.z+=side*lever*(.18*open-.053+lobe*(.14*open-.135*fold));
      // Stagger their return in depth so neighbouring fans can pass.
      p.z+=side*.014*fold*smoothstep(.0,knee,-r.y);
      mat2 pivot=rotateLimb(a);
      p.xy=flex.xy+pivot*r;
      n.xy=pivot*n.xy;
      hinge=flex.x;
    }
    if(part==part_fan){
      float f=smoothstep(.36,.5,p.x);
      p.z+=link*f*(.0047*sin(ph*1.72)-.0025*abs(turn));
      p.y+=f*(.009*sin(ph*1.39-.67*abs(link))-.004*abs(turn));
    }
    // Continuous bend from abdomen through telson. A swinging pleopod
    // keeps its position on the spine, independent of how far it reaches.
    float f=smoothstep(-.04,.54,hinge);
    float curl=(pelagic?.052:.025)*sin(ph*1.38-3.2*f)+.033*abs(turn);
    float yaw=(pelagic?.16:.095)*turn+.027*sin(ph*.65-3.*f);
    mat2 bend=rotateLimb(f*curl);
    mat2 steer=rotateLimb(f*yaw);
    p.xy=bend*p.xy;
    n.xy=bend*n.xy;
    p.xz=steer*p.xz;
    n.xz=steer*n.xz;
    vRest=position;
    vInside=((instanceMatrix*vec4(p,1.)).xyz-cameraPosition)*mat3(instanceMatrix);
    vInside.xz=vInside.xz*steer;
    vInside.xy=vInside.xy*bend;
    vLocal=uv;
    vTissue=vec3(flex.w,flex.x,opacity);
    vAnimal=vec2(variation.x,motion.w);
    return p;
  }
`

const surface = `
  uniform highp samplerCube surroundings;
  uniform sampler2D throughFin,behindDepth;
  uniform vec4 throughLens;
  uniform vec3 emitter;
  uniform float focused,baseLayer;
  float seed3(vec3 p){
    vec3 q=fract(p*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float velvet(vec3 p){
    vec3 i=floor(p),f=fract(p);
    vec3 w=f*f*(3.-2.*f);
    vec2 a=vec2(seed3(i),seed3(i+vec3(1,0,0)));
    vec2 b=vec2(seed3(i+vec3(0,1,0)),seed3(i+vec3(1,1,0)));
    vec2 c=vec2(seed3(i+vec3(0,0,1)),seed3(i+vec3(1,0,1)));
    vec2 d=vec2(seed3(i+vec3(0,1,1)),seed3(i+vec3(1,1,1)));
    vec2 pair=mix(mix(a,b,w.y),mix(c,d,w.y),w.z);
    return mix(pair.x,pair.y,w.x);
  }
  // Optical path through an ellipsoidal organ, in the local frame.
  float volume(vec3 p,vec3 ray,vec3 centre,vec3 radii){
    vec3 o=(p-centre)/radii;
    vec3 d=normalize(ray/radii);
    float t=dot(o,d);
    return exp(-max(.0,dot(o,o)-t*t))*smoothstep(-.3,.1,-t);
  }
  float spot(vec2 q){ return exp(-dot(q,q)); }
  float line(float q){ return exp(-q*q); }
  float fibre(float radians){
    float resolved=1.-smoothstep(.8,4.1,fwidth(radians));
    return mix(.21,pow(.5+.5*cos(radians),7.),resolved);
  }
`

const pigment = `
  int part=int(vTissue.x+.5);
  float seed=vAnimal.x;
  if(abs(baseLayer-seed)<.00016)discard;
  vec3 p=vRest;
  vec3 local=p+vec3(seed*5.36,seed*7.15,seed*3.73);
  float u=vLocal.x,v=vLocal.y;
  float flank=abs(2.*v-1.);
  vec3 ray=normalize(vInside);
  float grain=.5;
  float rough=.5;
  float wet=.5;
  float height=0.;
  vec3 tint=diffuseColor.rgb;
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  float detail=1.-smoothstep(.0014,.0094,footprint);
  if(part==part_core || part==part_shell){
    // Cloud-like pigment, branching red chromatophores and pale mineral
    // flecks live in rest space. They stay registered as each plate bends.
    if(!gl_FrontFacing)discard;
    float cloud=velvet(local*vec3(17.,26.,21.));
    float marble=mix(.5,velvet(local*vec3(53.,81.,69.)+cloud*1.23),1.-smoothstep(.008,.024,footprint));
    float cells=mix(.5,velvet(local*181.+marble*1.52),detail);
    float grit=velvet(local*491.);
    grain=mix(.5,grit,1.-smoothstep(.00088,.00386,footprint));
    float mottled=.42*cloud+.32*marble+.17*cells+.09*grain;
    float flecks=smoothstep(.749,.86,.71*cells+.29*grain)*detail;
    float dust=smoothstep(.793,.931,grain);
    float belly=smoothstep(.49,.99,flank);
    float channel=line((p.y-.064+.036*p.x+.27*p.x*p.x+(marble-.5)*.003)*284.);
    float muscle=volume(p,ray,vec3(-.179,.021,.0),vec3(.079,.037,.036));
    float gland=volume(p,ray,vec3(-.25,.041,.0),vec3(.041,.029,.033));
    float gills=volume(p,ray,vec3(-.106,-.026,.0),vec3(.055,.043,.04));
    float ribs=fibre(416.*(p.x-.69*p.y+.19*p.z+2.94*p.y*p.y)+marble*1.65);
    if(part==part_core){
      if(pelagic){
        float mass=smoothstep(.14,.74,muscle+.34*marble+.17*cells-.25);
        tint=mix(vec3(.377,.442,.45),vec3(.823,.085,.007),mass);
        tint=mix(tint,vec3(.53,.214,.013),clamp(1.82*gland,.0,1.));
        tint=mix(tint,vec3(.047,.022,.004),smoothstep(.51,.97,gland+.14*cloud));
        tint=mix(tint,vec3(.207,.049,.025),channel*.7);
        tint*=.64+.39*cloud+.078*ribs;
        diffuseColor.a=clamp(.13+.97*mass+.96*gland+.2*channel+.063*ribs,.13,.98);
      }else{
        tint=vec3(.39,.008,.004)*(.48+.9*mottled);
        diffuseColor.a=.94;
      }
      wet=.14;
    }else{
      float plate=vTissue.y;
      float head=1.-step(.5,plate);
      float scaled=(head>.5?3.3:1.);
      float joint=line(u*scaled*10.3)+.61*line((1.-u)*scaled*29.);
      float edging=line((1.-u)*scaled*33.-1.)+.68*line((1.-flank)*47.-.67);
      float peel=1.-smoothstep(.0,.087,1.-flank);
      float stripe=line(flank*7.1+1.2*(marble-.5));
      float vein=line((flank-.42+(u-.52)*.22+.127*sin(4.*u))*79.)*head;
      float pin=clamp(flecks+1.2*dust,0.,1.);
      float stipple=1.-smoothstep(.169,.292,.46*marble+.31*cells+.23*grain);
      if(pelagic){
        float blaze=smoothstep(.382,.769,mottled+.223*stripe-.1*belly+.064*plate-.018*head);
        // Pigment cells collect along the segment rims and around the gills.
        float colony=clamp(.073+.82*edging+.67*joint+.7*belly+.4*stripe
          +smoothstep(.54,.79,.26*cloud+.74*marble)-.067*head,0.,1.);
        float scarlet=smoothstep(.63,.852,cells*.74+grain*.26)*(.21+.79*colony);
        float dots=scarlet*1.43+stipple*.59*colony;
        float red=clamp(.81*blaze+1.04*dots+.324*joint+.16*channel,.0,1.);
        tint=mix(vec3(.381,.446,.469),vec3(.647,.056,.029),red);
        tint=mix(tint,vec3(.367,.003,.001),min(1.,dots));
        tint=mix(tint,vec3(1.,.29,.04),.82*muscle);
        tint=mix(tint,vec3(.23,.073,.017),.88*gland+.26*channel);
        tint+=vec3(.21,.28,.25)*ribs*(.23+.76*gills);
        diffuseColor.a=clamp(.172+.526*red+.54*dots+.107*joint+.08*cloud+.1*pin,.13,.94);
      }else{
        float tone=smoothstep(.206,.762,mottled+.069*seed-.19*belly);
        tint=mix(vec3(.136,.0009,.0008),vec3(.843,.0078,.0022),tone);
        tint+=vec3(.074,.006,.004)*stripe*(.22+cloud);
        tint*=1.-.47*stipple-.143*channel-.42*gland-.17*vein-.27*gills;
        tint+=vec3(.049,.013,.006)*ribs*gills;
        float orange=smoothstep(.585,.806,mottled+.065*stripe+.077*belly);
        tint=mix(tint,vec3(1.,.178,.017),orange*(.12+.15*seed));
        tint+=vec3(.285,.104,.027)*pin*(.13+.74*marble);
        diffuseColor.a=clamp(1.-peel*.46-belly*.12*marble-.09*stipple,.59,1.);
      }
      float keel=line((flank-.3+.037*sin(p.x*18.)+.018*marble)*38.);
      float lip=line((flank-.84-.083*sin(u*3.14)+.009*marble)*67.);
      float gill_arc=line((flank-.46-.34*(u-.43)*(u-.31)-.044*sin(5.3*u)+.009*cells)*66.)*head;
      tint*=1.-.33*joint-.09*keel-.17*gill_arc;
      tint+=vec3(1.,.42,.21)*(.023*lip+.017*gill_arc);
      float translucentRim=max(.0,edging+.67*peel+.73*keel);
      if(pelagic)diffuseColor.a=min(.99,diffuseColor.a+.17*translucentRim);
      tint=mix(tint,vec3(1.,.547,.247),.127*edging);
      wet=.72+.41*edging;
      rough=.144+.418*mottled;
      height=(.00146*marble+.00046*cells+.000083*grain+.00044*edging
              -.00041*joint+.00035*lip-.00058*gill_arc-.00018*keel)*detail;
    }
  }else if(part==part_eye){
    // The compound eye has a dark corneal centre, a thin umber collar,
    // and small ommatidia under a single continuous specular highlight.
    vec2 facet=vec2(u*54.,v*27.);
    facet.x+=mod(floor(facet.y),2.)*.5;
    float ommatidia=spot((fract(facet)-.5)*3.2);
    float lattice=1.-smoothstep(.28,.85,max(fwidth(facet.x),fwidth(facet.y)));
    tint=(pelagic?vec3(.031,.011,.004):vec3(.008,.002,.002))*mix(1.,.71+.84*ommatidia,lattice);
    rough=.073;
    wet=1.2;
  }else if(part==part_comb){
    float shaft=fibre(182.*u+3.8*v+1.39*sin(6.*u+v));
    float plumose=fibre(v*148.+u*16.);
    tint*=.79+.2*shaft+.13*plumose;
    diffuseColor.a=(.12+.59*shaft+.137*plumose)*(1.-smoothstep(.63,1.,v));
    wet=.22;
  }else if(part==part_fan || part==part_blade){
    bool fan=part==part_fan;
    float rays=fibre((fan?72.:39.)*v+1.51*u+.7*sin(7.*u+1.7*v));
    float rim=line((flank-.96)*25.);
    float f=velvet(local*161.);
    float clear=smoothstep(.11,.94,u);
    vec3 rootColor=pelagic?vec3(.699,.269,.097):vec3(.492,.006,.003);
    vec3 tipColor=pelagic?vec3(.98,.954,.873):vec3(.922,.142,.061);
    tint=mix(rootColor,tipColor,smoothstep(.23,.85,clear+.21*f))*(.74+.36*rays+.19*rim);
    diffuseColor.a=clamp((pelagic?.55:.93)-.36*clear+.3*rays+.24*rim,.18,.95);
    wet=.52;
    height=.00012*rays;
  }else{
    float f=velvet(local*137.);
    float band=fibre(168.*v);
    float lip=line((v-.104)*12.)+line((v-.916)*16.);
    tint*=.42+.84*f+.165*band;
    if(!pelagic){
      tint*=vec3(.85,.258,.21);
      float depth=smoothstep(.01,.104,abs(p.z));
      tint*=.41+.59*depth;
    }else{
      tint*=vec3(.767,.897,.995);
      if(part==part_stem || part==part_basket){
        float base=smoothstep(-.159,-.029,p.y+.029*f);
        float red=smoothstep(.66,.88,f);
        tint=mix(tint,vec3(.518,.036,.017),.53*base+.41*red);
      }
    }
    if(part==part_feeler){
      tint=mix(tint,vec3(.92,.703,.514),.17+.36*band);
      diffuseColor.a=(.93-.32*v)*vTissue.z;
    }else if(part==part_horn){
      diffuseColor.a=pelagic?.73:.94;
      tint+=vec3(.134,.057,.023)*band;
    }else{
      float clear=pelagic?.394:.068;
      if(part==part_walk||part==part_claw){
        float tip=smoothstep(.137,.201,-p.y);
        float banding=.48*lip*tip+.16*tip;
        tint=mix(tint,vec3(.74,.397,.281),banding);
        clear+=.27*tip;
      }
      float fleck=smoothstep(.61,.75,f);
      tint+=vec3(.267,.084,.032)*(lip*.34+fleck*.471);
      diffuseColor.a=clamp(1.-clear-.135*f+.207*lip,.43,.96);
    }
  }
  diffuseColor.rgb=tint;
`

const coat = `
  // A fine surface relief follows the pigment, fading below pixel scale.
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 bx=cross(dy,normal),by=cross(normal,dx);
  float jacobian=dot(dx,bx);
  vec3 grad=bx*dFdx(height)+by*dFdy(height);
  normal=normalize(normal-grad*sign(jacobian)*.57/max(1.e-12,abs(jacobian)));
`

const shine = `
  bool eye=part==part_eye;
  bool tracked=abs(focused-seed)<.00016;
  bool carapace=part==part_shell;
  vec3 view=normalize(vViewPosition);
  float nv=clamp(dot(view,normal),0.,1.);
  float edge=pow(1.-nv,3.);
  vec3 dir=reflect(-view,normal)*mat3(viewMatrix);
  vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
  float travel=(lampYZ.x-world.y)/max(.09,dir.y);
  vec2 onLamp=world.xz+dir.xz*travel-vec2(0.,lampYZ.y);
  vec2 delta=max(vec2(0.),abs(onLamp)-.5*lampSize)/max(1.,travel);
  float upper=smoothstep(.05,.51,dir.y);
  float sharp=upper*exp(-dot(delta,delta)*mix(884.,132.,rough));
  float broad=upper*exp(-dot(delta,delta)*9.4);
  vec3 env=mix(vec3(.115,.106,.078),vec3(.41,.63,.69),smoothstep(-.64,.99,dir.y))*vAnimal.y;
  if(tracked){
    vec3 localLight=textureLod(surroundings,dir,eye?.62:2.4+rough*2.6).rgb;
    env=mix(env,localLight/(1.+.483*localLight),.86);
  }
  vec3 lamp=emitter*vAnimal.y;
  vec3 images=diodeBank(onLamp,eye?.026:.083+rough*.12);
  float dorsal=smoothstep(-.61,.91,(normal*mat3(viewMatrix)).y);
  if(carapace || part==part_core){
    outgoingLight*=.54+.36*dorsal;
  }else if(!eye){
    float inside=smoothstep(-.12,.069,-p.z*ray.z);
    outgoingLight*=(.34+.34*inside+.31*dorsal);
  }
  outgoingLight+=env*wet*(.012+.212*edge)*(eye?.23:1.);
  outgoingLight+=lamp*wet*(.022*broad+.163*sharp+.59*upper*images);
  if(eye){
    // Catchlights move with the reflected ray across the corneal dome.
    vec3 bulb=normalize(vec3(-2.6,lampYZ.x,lampYZ.y)-world);
    float pinLight=pow(max(.0,dot(dir,bulb)),221.);
    outgoingLight+=lamp*pinLight*2.48;
    outgoingLight+=env*(.018+.041*edge)+lamp*upper*images*2.1;
    outgoingLight+=lamp*vec3(.078,.025,.007)*edge;
  }else if(carapace){
    float wrap=max(.0,.29+.57*(normal*mat3(viewMatrix)).y);
    float ridges=.54+.34*grain+.42*detail*velvet(local*69.);
    float cusp=pow(max(.0,dir.y),6.);
    outgoingLight+=lamp*tint*(.075+.146*wrap+.241*edge);
    outgoingLight+=lamp*vec3(.69,.763,.91)*(.113*cusp+.094*sharp)*ridges;
    if(pelagic){
      float scatter=.035+.168*dorsal+.218*edge+.18*sharp;
      outgoingLight+=lamp*vec3(.711,.79,.89)*scatter;
      diffuseColor.a=min(1.,diffuseColor.a+(.31*sharp+.39*edge)*ridges);
    }
    outgoingLight+=lamp*vec3(.051,.012,.003)*(1.-nv)*grain;
    diffuseColor.a=mix(diffuseColor.a,1.,edge*.83);
  }else{
    outgoingLight+=tint*lamp*(.083+.079*edge);
    if(pelagic){
      outgoingLight+=lamp*vec3(.59,.756,.856)*(.056+.221*edge+.129*upper);
    }
  }
  if(tracked && diffuseColor.a<.99){
    // Translucent edges see an already defocused aquarium. Refraction is
    // strongest on the thick lateral shield and tiny on filament tips.
    vec2 coord=gl_FragCoord.xy*throughLens.xy;
    vec2 bend=normal.xy*(carapace?.0029:.00032)*(1.-nv);
    float z=textureLod(behindDepth,coord,0.).r;
    float depth=2./(50.-49.96*z);
    float blur=throughLens.w*clamp(1.43*(1.-1.12*throughLens.z/depth),0.,1.);
    float lod=clamp(log2(max(1.,blur*.009/throughLens.y)),.0,4.6);
    vec3 through=textureLod(throughFin,coord+bend,lod).rgb;
    float veil=smoothstep(.02,.23,blur)*(part==part_core?.45:carapace?.056:.18);
    outgoingLight=mix(outgoingLight,through,veil*(1.-diffuseColor.a));
    diffuseColor.a=mix(diffuseColor.a,1.,veil);
  }
  #include <opaque_fragment>
`

export function shrimpSkin(krill: boolean, ground: GroundUniforms, light: T.Color, film: TransmittedLight) {
  const mat = new T.MeshPhongMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    transparent: true,
    depthWrite: true,
    specular: 0x151110,
    shininess: 77,
    alphaTest: 0.025,
  })
  mat.forceSinglePass = true
  mat.customProgramCacheKey = () => (krill ? 'krill-shell' : 'cherry-shell')
  const viewport = new T.Vector4()
  const cone = { value: 0 }
  mat.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getCurrentViewport(viewport)
    // Single-sample targets can miss a whole feeler between two pixels.
    // Broaden that footprint and lower its opacity by the same ratio.
    const diameter = renderer.getRenderTarget()?.samples ? 0.98 : 1.78
    cone.value = diameter / Math.max(1, viewport.w * Math.abs(camera.projectionMatrix.elements[5]))
  }
  mat.onBeforeCompile = (shader) => {
    const header = parts + varyings + `const bool pelagic=${krill};\n`
    Object.assign(shader.uniforms, ground, { cone })
    shader.vertexShader =
      header +
      bedHeight +
      movement +
      shader.vertexShader
        .replace(
          'void main() {',
          'void main() { vec3 liveNormal=normal; vec3 live=animateShrimp(position,liveNormal);',
        )
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=liveNormal;')
        .replace('#include <begin_vertex>', 'vec3 transformed=live;')
    if (!shader.fragmentShader.includes('#include <opaque_fragment>')) {
      shader.uniforms.cone = { value: 0 }
      return
    }
    Object.assign(shader.uniforms, { ...film.uniforms, focused: film.subject, emitter: { value: light } })
    shader.fragmentShader =
      header +
      lampGLSL +
      surface +
      shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + pigment)
        .replace('#include <normal_fragment_maps>', coat)
        .replace('#include <opaque_fragment>', shine)
  }
  return mat
}
