import type { Kind } from '../world/catalog.ts'
export const markings: Partial<Record<Kind, { skin: string; iris?: string }>> = {
  seahorse: {
    iris: `
      iris=vec3(.273,.128,.027);
      pupil=.652;
      iris*=1.+.61*sin(13.*angle+.9*radius);
    `,
    skin: `
      if(part.w>.5){
        float fan=part.y,base=1.-smoothstep(.023,.52,fan);
        float splay=(part.z-.5)*(.949+.127*fan)+.5;
        float spin=6.283185*splay*(part.w>1.5?10.:18.);
        float ray=threads(spin+.79*fan);
        float detailRay=threads(spin*2.-1.3*fan);
        float ribs=.62*ray+.28*detailRay;
        float rim=smoothstep(.89,.997,fan);
        tint=mix(vec3(.731,.457,.13),vec3(.98,.86,.48),ribs+rim*.42);
        diffuseColor.a=.133+.399*base+.47*ribs+.14*rim;
        rough=.365;
        wet=.436;
        height=.00087*ribs;
        wrap=.17;
      }else{
        float granule=smoothstep(.58,.75,.23*cloud+.53*fleck+.24*grain);
        float pigment=smoothstep(.04,.24,tint.g-tint.b);
        float pale=smoothstep(.674,.84,cloud+.17*(fleck-.5));
        if(part.w==0.){
          // The spines and ridges are in the mesh. Keep the smaller
          // stellate freckles and the edges of the ossicles on the skin.
          float q=part.x*26.;
          float v=6.283185*(min(q-5.,8.)*1.39+max(0.,q-13.)*2.29);
          float joint=threads(v);
          float trunk=smoothstep(4.5,6.,q);
          tint=mix(vec3(.612,.206,.021),tint,.37+.56*pigment);
          float saddle=mottling(local*vec3(14.,26.,19.));
          float umber=smoothstep(.493,.867,saddle+.15*(cloud-.5));
          tint*=vec3(.98,.95,.951)*(.892+.14*cloud+.142*joint*trunk);
          tint*=1.-vec3(.22,.46,.41)*umber;
          tint+=vec3(.214,.119,.038)*joint*trunk;
          height=.00134*joint*trunk+.00087*tone;
        }
        tint=mix(tint,vec3(.974,.701,.269),granule*.41);
        tint=mix(tint,vec3(.358,.059,.013),pale*.59);
        tint*=vec3(.939,.83,.812);
        rough=.507-.097*cloud;
        height+=.00117*granule+.00051*cloud;
        wet=.47;
        wrap=.067;
      }
    `,
  },
  crab: {
    iris: `
      float facet=threads(57.*q.x+.19*sin(q.y*41.))*threads(63.*q.y);
      iris=vec3(.039,.016,.006)*(.82+facet*.79);
      pupil=.36;
    `,
    skin: `
      float spot=smoothstep(.57,.76,cloud*.43+fleck*.57);
      float pebble=smoothstep(.58,.79,fleck*.69+grain*.31);
      if(part.w==0.){
        float bands=threads(p.x*314.+sin(p.z*61.)*1.3+cloud*.76);
        tint=mix(tint,vec3(.456,.047,.012),.17);
        tint*=.463+.416*cloud+.117*bands;
        height=.0024*tone+.00087*bands;
      }else if(part.w==1.){
        float plates=threads(p.x*144.+abs(p.z)*29.);
        tint*=.69+.211*plates;
        height=.0023*plates;
      }else if(part.w==3.||part.w==4.){
        float joint=abs(sin(part.x*3.14159));
        float band=threads(174.*p.x+91.*p.z+147.*p.y+4.6*cloud);
        vec2 shellUV=vec2(311.,913.)+vec2(86.*sin(p.z*17.+p.y*14.),61.*sin(p.x*21.+p.y*36.));
        vec3 shell=texture2D(map,vec2(shellUV.x,1254.-shellUV.y)/1254.).rgb;
        float pigment=dot(shell,vec3(.33,.54,.13));
        float ivory=smoothstep(.37,.87,fleck*.41+cloud*.59);
        tint=mix(tint,shell,part.w==3.?.52:.63)*vec3(.83,.67,.56);
        tint=mix(tint,vec3(.862,.289,.061),.14*band+.113*ivory);
        tint*=.58+.184*joint+.293*cloud;
        float slot=1.-smoothstep(.0,.26,joint);
        if(part.w==3.||part.x<1.93)tint*=1.-.62*slot;
        if(part.w==3.)tint+=vec3(.076,.032,.017)*threads(35.*part.x+.56*cloud);
        if(part.w==4.&&part.y!=0.)tint*=vec3(.589,.46,.38);
        float end=part.w==4.?smoothstep(2.14,2.57,part.x):smoothstep(4.04,4.91,part.x);
        tint=mix(tint,vec3(.024,.009,.005)*(.63+cloud),end);
        height=.00061*band+.00066*cloud+.0013*pigment;
        wet=.61+.25*end;
        rough=.49-.26*end;
      }else tint*=.69+.37*cloud;
      float lightDot=part.w==0.?.28:.095;
      tint=mix(tint,vec3(.983,.521,.216),spot*lightDot);
      height+=.00113*pebble;
      wrap=.08;
    `,
  },
  snail: {
    iris: `iris=vec3(.088,.043,.009); pupil=.749;`,
    skin: `
      if(part.w==0.){
        float a=part.x, ca=part.y,sa=part.z;
        float thread=a-ca*.61+.046*sin(a*2.2+ca*4.)+.035*sa*ca;
        float ribs=threads(168.*thread+.41*sin(36.*a));
        float incise=threads(451.*thread+.84*cloud);
        float scroll=10.65*a-9.1*ca+1.54*sa+1.16*sin(a*2.2-5.2*ca)
             +.61*sin(sa*11.+3.1*a)+.66*cloud+.24*fleck
             +.89*sin(2.8*a+3.7*ca+6.2*seed)+.72*seed;
        float pattern=sin(scroll)+.218*sin(2.72*scroll+3.*ca)+.084*(grain-.5);
        float w=.071+min(1.6,.62*fwidth(pattern));
        float dark=smoothstep(-.143-w,-.143+w,pattern);
        float groove=threads(a*57.+cos(ca*4.8)*2.);
        vec3 caramel=mix(vec3(.261,.061,.004),vec3(.836,.414,.039),
               .41+.29*sin(7.*thread)+.23*cloud);
        vec3 ebony=mix(vec3(.003,.002,.004),vec3(.029,.006,.004),cloud);
        float wear=smoothstep(3.,10.,a);
        float stain=smoothstep(.47,.88,mottling(local*vec3(12.,18.,13.))+.16*cloud);
        float edge=exp(-4.*abs(pattern+.143));
        caramel*=vec3(1.,.88,.85)*(1.-.23*stain);
        ebony+=vec3(.029,.007,.002)*stain;
        tint=mix(caramel,ebony,dark)*(1.-.24*edge);
        tint+=vec3(.084,.041,.014)*incise*(.44+.56*dark);
        tint=mix(tint,vec3(.315,.17,.074),.73*wear);
        tint*=.887+.171*cloud+.057*incise-.219*ribs-.065*groove;
        tint+=vec3(.134,.092,.056)*smoothstep(.67,.87,fleck)*grain;
        height=.000078*incise-.00019*ribs-.00017*groove+.000074*cloud;
        wet=1.55-.59*wear; rough=.072+.23*wear+.048*fleck;
      }else{
        float dotCell=smoothstep(.542,.78,.61*mottling(local*vec3(82.,126.,83.))+.39*fleck);
        if(part.w==7.){
          tint*=.68+.38*threads(part.x*83.)+.18*cloud;
        }else if(part.w==5.){
          float lip=1.-smoothstep(.04,.39,abs(part.z));
          tint*=.65+.27*cloud+.19*threads(25.*part.z);
          tint=mix(tint,vec3(.256,.117,.047),dotCell*.56);
          tint*=1.-.44*lip*part.x;
          height=.0011*dotCell-.0015*lip;
        }else if(part.w==2.||part.w==4.||part.w==6.){
          float pale=.52*(1.-smoothstep(-.211,-.162,p.y));
          float shellShadow=.53+.47*smoothstep(.13,.36,length(p.xz-vec2(.037,.012)));
          tint=mix(tint*vec3(.41,.498,.641),vec3(.771,.571,.31),.66*dotCell+pale*.56)*shellShadow;
          height=.00151*dotCell;
        }
        tint*=.68+.32*smoothstep(-.216,-.191,p.y);
        rough=.39;
        wet=.73;
        wrap=.08;
      }
    `,
  },
  star: {
    skin: `
      float d=length(p.xz);
      float u=part.x, v=part.y;
      float cell=smoothstep(.57,.817,fleck*.79+grain*.21);
      if(part.w==0.){
        float folds=threads(u*107.+1.8*sin(12.*v)+1.32*cloud);
        float wart=smoothstep(.116,.54,tint.g);
        float spots=smoothstep(.56,.836,cloud+.28*fleck-.14);
        float outer=smoothstep(.61,.985,abs(v))*smoothstep(.109,.184,d);
        vec3 skin=mix(vec3(.447,.012,.003),vec3(.862,.059,.009),cloud);
        tint=mix(skin,tint,.665)*vec3(.836,.731,.79);
        tint*=.77+.31*cloud+.13*folds;
        tint=mix(tint,vec3(.802,.336,.061),cell*.39+wart*.241);
        tint=mix(tint,vec3(.793,.361,.128),outer*(.48+.23*folds));
        height=.00164*cell+.0021*wart+.0016*spots+.00116*folds;
      }else if(part.w==1.){
        float channel=stripe(v*6.);
        tint*=.62+.24*cloud-.39*channel;
        height=-.0021*channel;
      }else if(part.w==5.){
        float stria=threads(18.*atan(p.z-.038,p.x+.052));
        tint*=.81+.19*stria;
        height=.00047*stria;
      }else{
        tint*=.49+.32*cloud;
        height=.00082*fleck;
      }
      rough=.679;
      wrap=.06;
      wet=.229;
    `,
  },
  ray: {
    iris: `
      iris=vec3(.513,.342,.063);
      lens=length(q*vec2(.83,1.96))+.061*sin(q.x*16.)*q.y;
      pupil=.594;
    `,
    skin: `
      float lateral=abs(p.z);
      if(part.w==0.||part.w==2.){
        float edge=1.-smoothstep(.0,.157,min(part.x,1.-part.x));
        float band=smoothstep(.16,.416,lateral)+edge;
        float muscle=threads(151.*atan(p.x-.038,lateral+.04)+1.3*sin(p.x*31.));
        float ridge=stripe((lateral-.016)*93.)*stripe(p.x*4.);
        float grit=smoothstep(.47,.84,fleck+.26*(grain-.5));
        if(part.w==0.){
          float cobalt=smoothstep(.035,.295,tint.b-tint.r);
          tint*=vec3(.87,.942,.897)*(.84+.255*cloud+.156*grit);
          tint=mix(tint,vec3(.014,.265,.612)*(.71+.59*cloud),.69*cobalt);
          tint+=vec3(.017,.079,.144)*cobalt*grit;
          tint*=1.-.122*ridge;
          wet=.59+.18*cobalt;
          rough=.348+.186*fleck-.11*cobalt;
          height=.00069*grit+.0006*cloud;
        }else{
          float jaw=stripe((p.x+.219)*11.)*stripe(p.z*6.);
          float tracer=threads(118.*p.x+37.*lateral+cloud*1.41);
          float pores=threads(p.z*288.)*stripe((p.x+.329-1.42*p.z*p.z)*159.);
          tint=mix(tint,vec3(.448,.25,.134),edge*.426);
          tint=mix(tint,vec3(.679,.395,.282),jaw*(.31+.46*tracer));
          tint*=.932+.15*cloud-.352*pores;
          wrap=.23;
          wet=.46;
          height=.00093*(cloud-pores);
        }
        tint*=1.-.098*band*muscle;
        height+=.00042*band*muscle;
        wrap+=.09*band;
      }else if(part.w<.0){
        float stripeBlue=smoothstep(.022,.26,tint.b-tint.r);
        wet=.59;
        tint+=vec3(.013,.09,.1)*stripeBlue;
        height=.00026*threads(317.*part.z);
      }else if(part.w==3.||part.w==4.){
        float orbit=length((p.xz-vec2(-.25,sign(p.z)*.088))*vec2(26.,44.));
        float socket=1.-smoothstep(.31,1.02,orbit);
        float edge=part.w==4.?1.-smoothstep(.41,.93,part.x):socket;
        float grit=smoothstep(.49,.84,fleck+.14*grain);
        tint*=vec3(.795,.861,.877)*(.61+.47*cloud+.31*grit);
        tint=mix(tint,vec3(.248,.202,.094)*(.57+.63*cloud),.66*(1.-edge));
        tint*=1.-.31*socket;
        height=.00087*grit+.00036*cloud;
        wet=.79;
        rough=.356;
      }else{
        tint*=.83+.27*cloud;
        wet=.74;
        wrap=.09;
      }
    `,
  },
  turtle: {
    iris: `iris=vec3(.102,.058,.024);pupil=.681;`,
    skin: `
    if(part.w<.5){
      float shellLine=smoothstep(.21,.46,tone);
      float scar=threads(635.*p.x+91.*p.z+cloud*5.);
      float striae=threads(763.*p.z+41.*p.x+8.*cloud);
      float rim=1.-smoothstep(.03,.25,part.z);
      tint*=vec3(.89,.983,1.04)*(.935+.163*cloud+.095*scar);
      tint=mix(tint,vec3(.54,.361,.132),rim*.28);
      height=.0028*min(.48,tone)-.0014*shellLine
          +.0013*(cloud-.5)+.00034*(striae+scar);
      rough=.338+.197*cloud;
      wet=.63;
    }else if(part.w<1.5){
      float section=part.x*5.93+.37-.245*abs(part.y)+cloud*.037;
      float flank=abs(part.y)-.72-.044*sin(part.x*41.);
      float seam=min(min(abs(sin(3.14159*section))*.058,abs(p.z+.002*sin(p.x*62.))),abs(flank)*.12);
      float groove=linework(seam,.0022);
      float bevel=stripe((seam-.005)*311.);
      float patina=.41*grain+.36*cloud+.23*fleck;
      float amber=smoothstep(.19,.87,patina);
      float border=smoothstep(.66,1.,abs(part.y));
      tint*=vec3(.974,.989,.944)*(.72+.37*amber+.13*bevel-.49*groove);
      tint=mix(tint,vec3(.29,.138,.041)*(.64+cloud),border*.64);
      height=.0011*patina+.0007*bevel-.0018*groove;
      rough=.495;
      wrap=.14;
    }else if(part.w<2.5){
      float edge=threads(part.x*77.);
      tint*=.87-.38*edge+.28*cloud;
      height=-.0013*edge;
    }else if(part.w<5.5||part.w==10.){
      if(part.w==3.){
        vec2 eyeOffset=(uv*vec2(1254.,-1254.)+vec2(-817.,1254.-257.))/vec2(49.,43.);
        float orbit=1.-smoothstep(.74,1.19,length(eyeOffset));
        tint=mix(tint,vec3(.086,.051,.022)*(.64+.72*cloud),orbit);
      }
      if(part.w==10.){
        float pleat=threads(19.*abs(part.y)+1.7*cloud);
        tint*=.57+.38*cloud+.21*abs(part.y)+.26*pleat;
        height+=.00064*pleat;
      }
      float scales=smoothstep(.064,.29,tone);
      tint*=.94+.084*cloud;
      height+=.0023*scales+.00028*cloud;
      rough=.486;
      wet=.49;
    }else if(part.w<7.5){
      float pale=smoothstep(.059,.2,tone);
      float under=1.-smoothstep(-.043,-.037,p.y+.016*part.x);
      tint=mix(tint,vec3(.772,.578,.308)*(.79+.22*cloud+.21*pale),under*.74);
      float edge=smoothstep(.79,.99,abs(part.z));
      tint=mix(tint,vec3(.418,.274,.104),edge*.35);
      height=.0016*pale+.0011*cloud;
      rough=.428;
      wrap=.13;
    }`,
  },
}
