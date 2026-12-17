function initializeShelf(){
  const shelf=document.querySelector('.volumes');
  const wraps=['commercial-wrap','ip-show-wrap','playzone-wrap','carnival-wrap','decor-wrap'].map(id=>document.getElementById(id));
  const titles=['商业美陈','IP主题展','娱乐空间','城市嘉年华','商业软装'];
  const books=titles.map((title,index)=>{
    const wrap=wraps[index];
    const book=document.createElement('div');
    book.className='volume';
    book.setAttribute('role','img');
    book.setAttribute('aria-label',title);
    for(const face of ['front','back','spine','paper','head','tail','board','board reverse']){
      const side=document.createElement('i');
      side.className=face;
      const panel={front:[37,32],back:[0,32],spine:[32,5]}[face];
      if(wrap && panel){
        const [start,length]=panel;
        side.style.background=`url("${wrap.src}") ${100*start/(69-length)}% center / ${6900/length}% 100% no-repeat`;
      }
      book.append(side);
    }
    shelf.append(book);
    return book;
  });
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  // Closed case cross-section in (x,z). Each pair links the outside wrap to
  // the pastedown. Rounded shoulders are tangent to the boards and the spine.
  function bindingGeometry(){
    const vertices=[];
    const quad=(a,b,c,d,material)=>{
      for(const v of [a,b,c,a,c,d]) vertices.push(...v,material);
    };
    const front=[];
    const pair=(x,z,nx,nz,ix,iz,inx,inz)=>front.push([[x,z,nx,nz],[ix,iz,inx,inz]]);
    // Rounded 5-unit fore edge, followed by the pressed hinge.
    for(let i=0;i<=6;i++){
      const a=i*Math.PI/12, c=Math.cos(a),s=Math.sin(a);
      pair(158.8+1.2*c,23.8+1.2*s,c,s,158.8+1.2*c,21.2-1.2*s,c,-s);
    }
    for(let x=-126;x>=-152;x-=.5){
      const d=x+141.5, dip=1.45*Math.exp(-d*d/8);
      const slope=d*dip/4, len=Math.hypot(1,slope);
      pair(x,25-dip,-slope/len,1/len,x,20,0,-1);
    }
    for(let i=1;i<=16;i++){
      const a=i*Math.PI/32, c=Math.cos(a),s=Math.sin(a);
      pair(-152-8*s,17+8*c,-s,c,-152-3*s,17+3*c,s,-c);
    }
    const back=front.slice().reverse().map(row=>row.map(([x,z,nx,nz])=>[x,-z,nx,-nz]));
    const rows=front.concat(back);
    const vertex=([x,z,nx,nz],y)=>[x,y,z,nx,0,nz];
    const cap=([x,z],sign)=>[x,sign*200,z,0,sign,0];
    for(const [a,b] of [front[0],back[back.length-1]]){
      quad(vertex(a,200),vertex(b,200),vertex(b,-200),vertex(a,-200),0);
    }
    for(let i=0;i<rows.length-1;i++){
      const [a,b]=rows[i], [c,d]=rows[i+1];
      quad(vertex(a,-200),vertex(c,-200),vertex(c,200),vertex(a,200),0);
      quad(vertex(b,-200),vertex(d,-200),vertex(d,200),vertex(b,200),1);
      for(const sign of [1,-1]) quad(cap(a,sign),cap(b,sign),cap(d,sign),cap(c,sign),0);
    }
    // Recessed text block, with a shallow hollow across the cut edges.
    function edge(z,y){
      const h=1-(z/20)**2;
      return [153-1.3*h,y*(193.6-.5*h),z];
    }
    for(let i=0;i<24;i++){
      const t=i*40/24-20,u=(i+1)*40/24-20;
      const fore=(z,y)=>[...edge(z,y),1,0,-.0065*z];
      quad(fore(t,-1),fore(t,1),fore(u,1),fore(u,-1),2);
      for(const y of [1,-1]){
        const end=(z,left)=>{
          const p=edge(z,y);
          if(left) p[0]=-149+Math.max(0,Math.abs(z)-17);
          return [...p,0,y,0];
        };
        quad(end(t,true),end(t,false),end(u,false),end(u,true),3);
      }
    }
    return new Float32Array(vertices);
  }

  function makeRenderer(){
    const canvas=document.createElement('canvas');
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true});
    if(!gl) return null;
    function shader(type,source){
      const id=gl.createShader(type);
      gl.shaderSource(id,source);
      gl.compileShader(id);
      if(!gl.getShaderParameter(id,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(id));
      return id;
    }
    const program=gl.createProgram();
    gl.attachShader(program,shader(gl.VERTEX_SHADER,`
      attribute vec3 position, normal;
      attribute float material;
      uniform vec4 pose;
      uniform vec2 viewport;
      uniform float thickness;
      varying vec2 printUV;
      varying vec3 local, world, N;
      varying float surface;
      void main(){
        float c=cos(pose.x),s=sin(pose.x),u=cos(pose.y),v=sin(pose.y);
        mat3 rotation=mat3(c,-s*v,-s*u, 0.,u,-v, s,c*v,c*u);
        local=position;
        // Unroll the rounded shoulders between the flat spine and the two boards.
        float x=position.x, z=abs(position.z);
        float arc=17.+8.*1.5707963;
        float dist=x>=-152. ? arc+x+152. :
          (z<=17. ? z : 17.+8.*atan(z-17.,-152.-x));
        float offset=dist<=25. ? 2.5*dist/25. :
          2.5+32.*(dist-25.)/(arc+312.-25.);
        printUV=vec2(.5+sign(position.z)*offset/69.,.5-position.y/400.);
        world=rotation*(position*vec3(1.,1.,thickness));
        N=rotation*(normal/vec3(1.,1.,thickness));
        surface=material;
        float w=1.-world.z/850.;
        vec2 xy=(world.xy*pose.z+vec2(pose.w*w,0.))*2./viewport;
        gl_Position=vec4(xy,-world.z/420.,w);
      }`));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
      precision highp float;
      uniform sampler2D grain;
      uniform sampler2D jacket;
      uniform sampler2D paperNormal;
      uniform vec4 pose;
      uniform bool printed;
      varying vec2 printUV;
      varying vec3 local, world, N;
      varying float surface;
      void main(){
        vec3 n=normalize(N);
        vec3 light=normalize(vec3(.21,.68,.84));
        vec3 eye=normalize(vec3(0.,0.,850.)-world);
        float diffuse=dot(n,light);
        float sheen=pow(max(dot(normalize(light+eye),n),0.),24.);
        vec2 uv=local.xy+vec2(.68,-.23)*local.z;
        vec3 noise=texture2D(grain,uv/178.).rgb-.5;
        float fiber=noise.r*.078+noise.g*.031;
        float shade=.66+.324*diffuse+.043*sheen+.00015*world.y;
        vec3 base=vec3(.996,.995,.989);
        if(surface>1.5){
          // Grain along the cut paper and shadow from the board overhang.
          float layers=texture2D(grain,vec2(local.z/86.,.5)).b-.5;
          float distanceToBoard=max(0.,20.-abs(local.z));
          float occlusion=.19*exp(-distanceToBoard*.52);
          shade=.665+.155*diffuse+.18*layers-occlusion+.022*noise.r;
          shade-=.18*exp(-max(0.,local.x+149.)*.16);
          base=vec3(1.,.997,.98);
        }else{
          shade+=fiber;
          if(printed && surface<.5 && abs(local.y)<199.999 && local.x<159.999){
            base=texture2D(jacket,printUV).rgb;
            vec2 paperUV=printUV*vec2(5.2,3.0);
            vec3 relief=texture2D(paperNormal,paperUV).rgb;
            vec3 up=vec3(0.,cos(pose.y),-sin(pose.y));
            vec3 across=normalize(cross(up,n));
            vec3 microN=normalize(n+across*(relief.r-.5)*.99
                                    +up*(relief.g-.5)*.99);
            float scatter=dot(microN,light);
            float satin=pow(max(dot(microN,normalize(light+eye)),0.),12.);
            shade=.83+.15*diffuse+.26*(scatter-diffuse)+.026*satin
                  +.043*(relief.b-.5);
          }
          if(surface>.5) shade*=.74;
          float seam=(local.x+141.5)/2.1;
          shade-=.043*exp(-seam*seam);
          float rim=1.-smoothstep(0.,1.35,200.-abs(local.y));
          shade+=rim*(local.y>0. ? .038 : -.036);
        }
        gl_FragColor=vec4(base*shade,1.);
      }`));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const mesh=bindingGeometry();
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
    for(const [name,size,offset] of [['position',3,0],['normal',3,3],['material',1,6]]){
      const location=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location,size,gl.FLOAT,false,28,offset*4);
    }
    // One stable texture in book space. R = tooth, G = short fibres, B = leaves.
    const pixels=new Uint8Array(256*256*4);
    let seed=813;
    const random=()=> (seed=seed*16807%2147483647)/2147483647;
    const layers=Uint8Array.from({length:256},()=>random()*255);
    for(let i=0;i<pixels.length;i+=4){
      pixels[i]=random()*255;
      pixels[i+1]=i%12 ? pixels[i-3] : random()*255;
      pixels[i+2]=layers[(i/4)%256];
      pixels[i+3]=255;
    }
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.enable(gl.DEPTH_TEST);
    // Periodic fibre height field. Store its two slopes and local height so
    // reflections respond to the orientation of the printed sheet.
    const tile=256, relief=new Float32Array(tile*tile);
    const at=(x,y)=>(x&255)+((y&255)*tile);
    for(let i=0;i<relief.length;i++) relief[i]=.08*(random()-.5);
    for(let f=0;f<7000;f++){
      const x=random()*tile,y=random()*tile,angle=random()*Math.PI;
      const dx=Math.cos(angle),dy=Math.sin(angle);
      const span=2+random()*5,amplitude=.18+random()*.42;
      for(let j=-8;j<=8;j++) for(let k=-8;k<=8;k++){
        const u=Math.floor(x)+j-x,v=Math.floor(y)+k-y;
        const along=(u*dx+v*dy)/span,across=(-u*dy+v*dx)/1.1;
        const profile=1-along*along-across*across;
        if(profile>0) relief[at(Math.floor(x)+j,Math.floor(y)+k)]+=amplitude*profile*profile;
      }
    }
    const normalPixels=new Uint8ClampedArray(tile*tile*4);
    for(let y=0;y<tile;y++) for(let x=0;x<tile;x++){
      const k=at(x,y),o=k*4;
      normalPixels[o]=128+135*(relief[at(x-1,y)]-relief[at(x+1,y)]);
      normalPixels[o+1]=128+135*(relief[at(x,y+1)]-relief[at(x,y-1)]);
      normalPixels[o+2]=64+140*relief[k];
      normalPixels[o+3]=255;
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,tile,tile,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(normalPixels.buffer));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.uniform1i(gl.getUniformLocation(program,'paperNormal'),2);
    const printed=gl.getUniformLocation(program,'printed');
    const jackets=[];
    gl.uniform1i(gl.getUniformLocation(program,'jacket'),1);
    gl.activeTexture(gl.TEXTURE1);
    const blank=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,blank);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
    wraps.forEach((wrap,index)=>{
      wrap.decode().then(()=>{
        const sheet=document.createElement('canvas');
        sheet.width=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE));
        sheet.height=sheet.width/2;
        sheet.getContext('2d').drawImage(wrap,0,0,sheet.width,sheet.height);
        const texture=gl.createTexture();
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
        for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
          gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        jackets[index]=texture;
        wake();
      }).catch(error=>console.warn('Cover unavailable',error));
    });
    const viewport=gl.getUniformLocation(program,'viewport');
    const pose=gl.getUniformLocation(program,'pose');
    const thickness=gl.getUniformLocation(program,'thickness');
    shelf.append(canvas);
    shelf.classList.add('is-rendered');
    canvas.addEventListener('webglcontextlost',()=>{
      renderer=null;
      canvas.remove();
      shelf.classList.remove('is-rendered');
      wake();
    });
    return {
      resize(w,h){
        const ratio=Math.min(devicePixelRatio*1.5,2,4096/w);
        canvas.width=Math.round(w*ratio);
        canvas.height=Math.round(h*ratio);
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.uniform2f(viewport,w,h);
      },
      begin(){gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)},
      coverSnapshot(index){
        // Use the same projection, jacket UVs and paper lighting as the shelf.
        this.begin();
        this.book(0,0,height/400,0,1,index);
        const cover=document.createElement('canvas');
        const projected=height*850/825;
        const w=projected*.8*canvas.width/shelf.clientWidth;
        const h=projected*canvas.height/shelf.clientHeight;
        cover.width=Math.round(w);
        cover.height=Math.round(h);
        cover.getContext('2d').drawImage(canvas,(canvas.width-w)/2,(canvas.height-h)/2,
          w,h,0,0,cover.width,cover.height);
        return cover;
      },
      book(yaw,pitch,scale,x,depth,index){
        gl.bindTexture(gl.TEXTURE_2D,jackets[index] || blank);
        gl.uniform1i(printed,jackets[index] ? 1 : 0);
        gl.uniform4f(pose,yaw*Math.PI/180,pitch*Math.PI/180,scale,x);
        gl.uniform1f(thickness,depth);
        gl.drawArrays(gl.TRIANGLES,0,mesh.length/7);
      }
    };
  }
  let renderer;
  try { renderer=makeRenderer(); }
  catch(error){ console.warn('3D binding unavailable',error); }
  let pos=0,goal=0,drag=null,speed=0,frame=0,last=0;
  let tilt=0,pitch=0,tx=0,ty=0,step,width,height;
  function resize(){
    width=shelf.clientWidth;
    renderer?.resize(width,shelf.clientHeight);
    height=Math.min(shelf.clientHeight*.78,width*.48);
    step=width*.5-height*.065;
    wake();
  }
  function wake(){
    if(frame) return;
    last=performance.now();
    frame=requestAnimationFrame(draw);
  }
  let facing=0;
  function draw(now){
    frame=0;
    const dt=clamp((now-last)/1000,.001,.05);
    last=now;
    const ease=1-Math.exp(-dt*10);
    pos+=(goal-pos)*(drag?1-Math.exp(-dt*32):ease);
    tilt+=(tx-tilt)*ease;
    pitch+=(ty-pitch)*ease;
    renderer?.begin();
    books.forEach((book,i)=>{
      const d=((i-pos+2.5)%5+5)%5-2.5;
      book.hidden=Math.abs(d)>1.65||(i===readerIndex&&reader&&facing===1);
      if(book.hidden) return;
      const focus=Math.max(0,1-Math.abs(d));
      const t=clamp(d,0,1);
      const left=clamp(-d,0,1);
      const exposure=left*left*(3-2*left);
      const angleFactor=i===readerIndex?1-facing:1;
      const yaw=angleFactor*(18-39*left-22*exposure+
        144*t*t*(3-2*t)+tilt*focus);
      const pitchAngle=angleFactor*(pitch*focus-2);
      const scale=height/400*(.855+.145*focus);
      if(renderer){
        renderer.book(yaw,pitchAngle,scale,d*step,1+.48*exposure,i);
        return;
      }
      book.style.transform='translateX('+d*step+'px) scale('+scale+') perspective(850px) rotateX('+
        pitchAngle+'deg) rotateY('+yaw+'deg) scaleZ('+(1+.48*exposure)+')';
      book.style.zIndex=String(1000-Math.round(Math.abs(d)*200));
      const light=.74+.26*Math.abs(Math.cos(yaw*Math.PI/180));
      book.children[0].style.filter=book.children[1].style.filter='brightness('+light+')';
    });
    if(nearShelf&&!drag&&Math.abs(pos-goal)<.04)prepareReader(selectedBook());
    if(Math.abs(pos-goal)>.0001||Math.abs(tilt-tx)+Math.abs(pitch-ty)>.01)
      frame=requestAnimationFrame(draw);
  }
  let reader=null;
  const pages=['display','ip-show','playzone','carnival','decor'];
  const prepared=new Map();
  let readerIndex=0;
  function selectedBook(){
    return ((Math.round(pos)%books.length)+books.length)%books.length;
  }
  let closeReader=null;
  function prepareReader(index){
    if(prepared.has(index)||reader||!pages[index])return;
    const layer=document.createElement('div');

    layer.style.cssText='position:fixed;inset:0;z-index:2147483647;overflow:hidden;touch-action:none';
    const page=document.createElement('iframe');
    page.title=titles[index]+'案例';
    const embedded=document.getElementById(pages[index]+'-document');
    if(embedded)page.srcdoc=embedded.content.textContent;
    else page.src=pages[index]+'.html';
    page.style.cssText='position:absolute;inset:0;width:100%;height:100%;border:0;background:#f8f7f2;pointer-events:none';
    layer.hidden=true;
    layer.append(page);
    page.onload=()=>{
      try{
        page.contentWindow.addEventListener('keydown',event=>{
          if(reader===layer&&event.key==='Escape'&&!page.contentDocument.querySelector('dialog[open]')) history.back();
        });
      }catch{/* File previews may isolate frame origins. */}
    };
    prepared.set(index,{layer,page});
    document.body.append(layer);
  }
  let nearShelf=false;
  new IntersectionObserver(entries=>{
    nearShelf=entries.some(entry=>entry.isIntersecting);
    if(nearShelf)prepareReader(selectedBook());
  },{rootMargin:'75% 0px'}).observe(shelf);
  function openBook(index,push=true){
    if(reader||!pages[index])return;
    prepareReader(index);
    const {layer,page}=prepared.get(index);
    prepared.delete(index);
    readerIndex=index;
    reader=layer;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const savedY=scrollY;
    const restoration=history.scrollRestoration;
    history.scrollRestoration='manual';
    const shade=document.createElement('div');
    shade.style.cssText='position:absolute;inset:0;background:linear-gradient(90deg,#24150666,transparent 12%),linear-gradient(90deg,#36271c55,transparent);pointer-events:none';
    const lid=document.createElement('div');
    lid.style.cssText='position:absolute;transform-origin:left center;transform-style:preserve-3d;pointer-events:none';
    const front=renderer?renderer.coverSnapshot(index):books[index].firstElementChild.cloneNode();
    front.style.cssText+=';position:absolute;inset:0;width:100%;height:100%;backface-visibility:hidden;filter:none';
    const lining=document.createElement('div');
    lining.style.cssText='position:absolute;inset:0;background:linear-gradient(90deg,#f8f7f2 80%,#cecac0 99%,#898378);transform:rotateY(180deg) translateZ(3px);backface-visibility:hidden';
    lid.append(front,lining);
    layer.append(shade,lid);
    layer.addEventListener('wheel',event=>event.preventDefault(),{passive:false});
    const box=shelf.getBoundingClientRect();
    const startX=box.left+box.width/2;
    const startY=box.top+box.height/2;
    const initial=height*850/825*box.height/shelf.clientHeight;
    const initialWidth=height*.8*850/825*box.width/shelf.clientWidth;
    const alignDuration=400;
    const duration=alignDuration+1350;
    const initialTilt=tilt;
    const initialPitch=pitch;
    let start=performance.now();
    let closing=false;
    let elapsed=0;
    let reverseFrom=0;
    let animation;
    layer.hidden=false;
    closeReader=()=>{
      if(closing)return;
      closing=true;
      lid.hidden=shade.hidden=false;
      cancelAnimationFrame(animation);
      page.style.pointerEvents='none';
      page.blur();
      if(scrollY!==savedY)window.scrollTo({top:savedY,behavior:'instant'});
      reverseFrom=elapsed;
      start=performance.now();
      turn(start);
    };
    wake();
    if(push)history.pushState({displayReader:true,index},'',location.href);
    const smooth=t=>t*t*(3-2*t);
    function turn(now){
      if(reader!==layer)return;
      elapsed=clamp(closing?reverseFrom-(now-start):now-start,0,duration);
      if(reduced)elapsed=closing?0:duration;
      const alignment=smooth(Math.min(1,elapsed/alignDuration));
      if(facing!==alignment || elapsed===0){
        facing=alignment;
        // Turn the actual bound book before handing off to the hinged cover.
        tilt=tx=closing?0:initialTilt;
        pitch=ty=closing?0:initialPitch;
        cancelAnimationFrame(frame);
        draw(now);
      }
      lid.hidden=facing<1;
      const opening=Math.max(0,elapsed-alignDuration);
      const secondHalf=clamp((opening-750)/600,0,1);
      const t=clamp((opening+150*secondHalf**2)/1500,0,1);
      const flip=smooth(clamp((t-.18)/.66,0,1));
      const zoom=smooth(t);
      const W=innerWidth,H=innerHeight;
      const h=initial*Math.pow(Math.max(H,W/.8)*1.015/initial,zoom);
      const w=h*(initialWidth/initial*(1-zoom)+.8*zoom);
      const x=startX+(W/2-startX)*zoom-w/2;
      const y=startY+(H/2-startY)*zoom-h/2;
      const scale=Math.min(1,Math.max(w/W,h/H));
      const insetX=Math.max(0,(W-w/scale)/2);
      const insetY=Math.max(0,(H-h/scale)/2);
      page.style.clipPath='inset('+insetY+'px '+insetX+'px)';
      page.style.transform='translate('+(x+w/2-W/2)+'px,'+(y+h/2-H/2)+'px) scale('+scale+')';
      for(const node of [shade,lid]){
        node.style.left=x+'px';
        node.style.top=y+'px';
        node.style.width=w+'px';
        node.style.height=h+'px';
      }
      shade.style.right=shade.style.bottom='auto';
      shade.style.opacity=1-zoom;
      page.style.visibility=shade.style.visibility=t<=.18?'hidden':'visible';
      lid.style.transform='perspective('+w*2.5+'px) rotateY('+(-178*flip)+'deg)';
      if(closing?elapsed>0:elapsed<duration){
        animation=requestAnimationFrame(turn);
        return;
      }
      if(closing){
        reader=null;
        closeReader=null;
        history.scrollRestoration=restoration;
        shelf.focus({preventScroll:true});
        level();
        requestAnimationFrame(()=>layer.remove());
        return;
      }
      lid.hidden=shade.hidden=true;
      page.style.clipPath=page.style.transform='none';
      page.style.pointerEvents='auto';
      page.contentWindow.focus();
    }
    turn(start);
  }
  window.addEventListener('message',event=>{
    if(reader && event.source===reader.querySelector('iframe').contentWindow && event.data==='muzi:home'){
      history.back();
    }
  });
  window.addEventListener('popstate',event=>{
    if(!event.state?.displayReader)closeReader?.();
    else if(!reader){
      const index=event.state.index??0;
      pos=goal=index;
      openBook(index,false);
    }
  });
  function level(){tx=ty=0;wake()}
  shelf.addEventListener('pointerdown',e=>{
    if(drag||e.button!==0)return;
    shelf.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,start:e.clientX,y:e.clientY,moved:false,x:e.clientX,time:e.timeStamp,base:pos};
    goal=pos;speed=0;level();
  });
  shelf.addEventListener('pointermove',e=>{
    if(!drag){
      if(e.pointerType==='touch')return;
      const box=shelf.getBoundingClientRect();
      const x=(e.clientX-box.left-width/2)/height;
      const y=(e.clientY-box.top-box.height/2)/height;
      const strength=clamp((.74-Math.max(Math.abs(x),Math.abs(y)))*4,0,1);
      tx=x*42*strength;ty=-y*23*strength;
    }else{
      if(drag.id!==e.pointerId)return;
      if(Math.hypot(e.clientX-drag.start,e.clientY-drag.y)>6)drag.moved=true;
      const dt=Math.max(8,e.timeStamp-drag.time);
      speed=.55*speed+.45*(drag.x-e.clientX)*1000/(dt*step);
      goal=drag.base+(drag.start-e.clientX)/step;
      drag.x=e.clientX;drag.time=e.timeStamp;
    }
    wake();
  });
  function release(e){
    if(!drag||e.pointerId!==drag.id)return;
    const rect=shelf.getBoundingClientRect();
    const tap=e.type==='pointerup'&&!drag.moved&&Math.hypot(e.clientX-drag.start,e.clientY-drag.y)<7;
    const onCover=Math.abs(e.clientX-rect.left-width/2)<height*.39&&
      Math.abs(e.clientY-rect.top-rect.height/2)<height*.5;
    if(tap&&onCover&&pages[selectedBook()]&&Math.abs(pos-Math.round(pos))<.04){
      drag=null;
      goal=Math.round(pos);
      openBook(selectedBook());
      return;
    }
    const flick=e.type==='pointerup'&&e.timeStamp-drag.time<100?clamp(speed*.16,-.65,.65):0;
    goal=Math.round(goal+flick);
    drag=null;wake();
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])shelf.addEventListener(type,release);
  shelf.addEventListener('pointerleave',level);
  shelf.addEventListener('keydown',e=>{
    if(reader||drag)return;
    if(e.key==='Enter'&&pages[selectedBook()]&&Math.abs(pos-Math.round(pos))<.04){
      openBook(selectedBook());
      return;
    }
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    goal+=e.key==='ArrowRight'?1:-1;
    level();
  });
  new ResizeObserver(resize).observe(shelf);
  resize();
}

// Load the jackets and allocate WebGL textures as the shelf approaches.
const shelfObserver=new IntersectionObserver(entries=>{
  if(!entries.some(entry=>entry.isIntersecting))return;
  shelfObserver.disconnect();
  for(const img of document.querySelectorAll('img[data-jacket]'))img.src=img.dataset.jacket;
  initializeShelf();
},{rootMargin:Math.round(innerHeight*1.6)+'px 0px'});
shelfObserver.observe(document.querySelector('.volumes'));
