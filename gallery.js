const reduced=matchMedia('(prefers-reduced-motion: reduce)');

const homeLink=document.querySelector('.home');
homeLink.addEventListener('click',event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey)return;
  event.preventDefault();
  if(homeLink.classList.contains('returning'))return;
  homeLink.classList.add('returning');
  if(!reduced.matches){
    homeLink.querySelector('svg').animate([
      {transform:'scale(1)'},{transform:'scale(.76)',offset:.32},
      {transform:'scale(1.08)',offset:.74},{transform:'scale(1)'}
    ],{duration:400,easing:'ease-in-out'});
  }
  if(parent!==window)parent.postMessage('muzi:home','*');
  else location.assign(homeLink.href);
});
addEventListener('pageshow',()=>homeLink.classList.remove('returning'));
const gallery=document.querySelector('main');
const detail=document.querySelector('dialog');
const full=detail.querySelector('.layout');
const artwork=full.querySelector('img');

// Crop coordinates use a 960 × 540 artboard. Keep the artwork at its original aspect ratio.
function crop(node,id,[x,y,w,h]){
  node.style.aspectRatio=w+'/'+h;
  node.style.backgroundImage='url('+board(id)+')';
  node.style.backgroundSize=96000/w+'% auto';
  node.style.backgroundPosition=(100*x/(960-w))+'% '+(100*y/(540-h))+'%';
}
crop(document.querySelector('h1'),1,heading);
const cards=projects.map((name,i)=>{
  const button=document.createElement('button');
  button.ariaLabel=name;
  const aspect=aspects[i];
  button.style.aspectRatio=String(aspect);
  const photo=new Image();
  photo.alt='';
  photo.draggable=false;
  photo.src=preview(i);
  button.append(photo);
  button.style.visibility='hidden';
  photo.decode().then(()=>{button.style.visibility='visible'}).catch(()=>{
    if(photo.naturalWidth) button.style.visibility='visible';
    else photo.onload=()=>{button.style.visibility='visible'};
  });
  gallery.append(button);
  button.onclick=()=>openCase(button,photo,i);
  button.hidden=true;
  return {button,aspect};
});
// Spawn offsets from the viewport centre, in vw and vh.
const lanes=[
  [-29,-19],[23,23],[11,-16],
  [-28,19],[33,-3],[-6,27],
  [27,-26],[-18,5],[-10,-27]
];
const interval=3.2;
let next=0;
function place(lane,age){
  lane.exitFrame=![2,5,8].includes(next%10);
  const card=cards[next++%cards.length];
  // Older cards stay in front until they leave the scene.
  card.button.style.zIndex=-next;
  card.button.hidden=false;
  lane.card=card;
  lane.age=age;
  lane.x=lane.left+Math.random()*7-3.5;
  lane.y=lane.top+Math.random()*6-3;
  lane.horizontal=Math.abs(lane.x)>Math.abs(lane.y);
  if(lane.exitFrame){
    // Keep the cross-axis position clear of the corners throughout the flight.
    if(lane.horizontal) lane.y*=.46;
    else lane.x*=.56;
  }
  lane.size=5.5+Math.random()*2;
}
const scene=lanes.map(([left,top],index)=>{
  const lane={left,top};
  place(lane,(lanes.length-1-index)*interval);
  return lane;
});
const paper=detail.querySelector('.paper');
let active=null;
function openCase(button,photo,index){
  if(active) return;
  const state={button,photo,index,animations:[],closing:false};
  active=state;
  artwork.alt=projects[index];
  artwork.src=board(boards[index]);
  full.classList.toggle('correct-year',correctYears.includes(boards[index]));
  full.style.visibility='hidden';
  full.style.opacity=0;
  paper.style.opacity=0;
  detail.showModal();
  artwork.decode().then(()=>{
    if(active!==state) return;
    full.style.visibility='visible';
    transition(state,false);
  }).catch(()=>{if(active===state) finishCase(state)});
}
function finishCase(state){
  for(const animation of state.animations) animation.cancel();
  state.button.append(state.photo);
  state.photo.className='';
  state.button.style.visibility='visible';
  active=null;
  detail.close();
}
function transition(state,closing){
  const {button,photo,index}=state;
  const origin=button.getBoundingClientRect();
  const layout=full.getBoundingClientRect();
  const [x,y,w,h]=slots[index];
  const left=x/332*100, right=(x+w)/332*100;
  const top=y/proofHeight*100, bottom=(y+h)/proofHeight*100;
  const cut='polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,'+
    left+'% '+top+'%,'+right+'% '+top+'%,'+right+'% '+bottom+'%,'+
    left+'% '+bottom+'%,'+left+'% '+top+'%)';
  const target={left:layout.left+layout.width*x/332,top:layout.top+layout.height*y/proofHeight,
    width:layout.width*w/332,height:layout.height*h/proofHeight};
  function box(rect){
    return {left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'};
  }
  if(!closing){
    button.style.visibility='hidden';
    photo.className='traveller';
    detail.append(photo);
  }
  const timing={duration:reduced.matches?0:closing?640:820,
    direction:closing?'reverse':'normal',fill:'both'};
  const landed={...box(target),filter:'blur(0px)',boxShadow:'0 0 0 transparent'};
  const motion=photo.animate([
    {...box(origin),filter:'blur(.15px)',boxShadow:'0 10px 18px -10px #251d1770',easing:'cubic-bezier(.22,.72,.22,1)'},
    {...landed,offset:.86},landed
  ],timing);
  const fade=paper.animate([{opacity:0},{opacity:1,offset:.63},{opacity:1}],timing);
  const reveal=full.animate([
    {opacity:0,clipPath:cut},{opacity:0,clipPath:cut,offset:.18},
    {opacity:1,clipPath:cut,offset:.86},
    {opacity:1,clipPath:'none',offset:.861},{opacity:1,clipPath:'none'}
  ],timing);
  const blend=photo.animate([{opacity:1},{opacity:1,offset:.87},{opacity:0}],timing);
  state.animations=[motion,fade,reveal,blend];
  motion.onfinish=()=>{
    if(state.closing) finishCase(state);
  };
}
function closeCase(){
  if(!active||active.closing) return;
  if(!active.animations.length) return finishCase(active);
  active.closing=true;
  const [motion]=active.animations;
  if(motion.playState==='finished'){
    for(const animation of active.animations) animation.cancel();
    transition(active,true);
  }else{
    for(const animation of active.animations) animation.reverse();
  }
}
detail.onclick=closeCase;
detail.oncancel=event=>{event.preventDefault();closeCase()};
let previous=performance.now();
let step=1/60;
function frame(now){
  const dt=Math.min(.04,(now-previous)/1000);
  step+=(dt-step)*.22;
  previous=now;
  const portrait=innerHeight>innerWidth;
  const moving=!detail.open&&!reduced.matches&&!gallery.matches(':has(:focus-visible)');
  const duration=scene.length*interval;
  for(const lane of scene){
    if(moving) lane.age+=step;
    if(lane.age>=duration){
      lane.card.button.hidden=true;
      place(lane,lane.age-duration);
    }
    const {card,x,y,age,size}=lane;
    const {button,aspect}=card;
    const w=Math.min(size*Math.sqrt(aspect)*(portrait?1.65:1),15*aspect*innerHeight/innerWidth);
    const t=reduced.matches?1:Math.min(1,age/1.1);
    const pop=1+(t-1)**2*(2.1*t-1);
    const progress=Math.max(0,(age-1.1)/(duration-1.1));
    const eased=progress<.08 ? progress*progress/.16 : progress-.04;
    const travel=eased/(3.3*.96-2.3*eased);
    const baseWidth=Math.min(26*Math.sqrt(aspect)*(portrait?1.6:1),43*aspect*innerHeight/innerWidth);
    const finalWidth=baseWidth*(lane.exitFrame?1:1.2);
    let cx=x*(1+.52*travel);
    let cy=y*(1+.52*travel);
    if(lane.exitFrame){
      const finalHeight=finalWidth*innerWidth/(aspect*innerHeight);
      const glide=progress*progress*(2-progress);
      const endX=lane.horizontal ? Math.sign(x)*(50+finalWidth/2+3200/innerWidth) : x*1.1;
      const endY=lane.horizontal ? y*1.1 : Math.sign(y)*(50+finalHeight/2+3200/innerHeight);
      cx=x+(endX-x)*glide;
      cy=y+(endY-y)*glide;
    }
    // Keep the image at its full display resolution and animate only its transform.
    const width=finalWidth*innerWidth/100;
    if(card.renderWidth!==width){
      button.style.width=width+'px';
      card.renderWidth=width;
    }
    const scale=(w/finalWidth+(1-w/finalWidth)*travel)*pop;
    button.style.transform='translate3d('+(50+cx)+'vw,'+(50+cy)+'vh,0) translate(-50%,-50%) scale('+scale+')';
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
