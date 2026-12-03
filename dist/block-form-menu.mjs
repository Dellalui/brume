import {BLOCK_FORMS,formId,slotShape,cycleForm,formAllowed,formIconPolygons} from './block-forms.mjs';
import {PORTAL_SHAPE_OPTIONS,isPortalItem,portalItemShape,cyclePortalShape,portalIconPoints} from './portal-shapes.mjs';
export const variantMenuAllowed=item=>isPortalItem(item)||formAllowed(item);
export function createBlockFormMenu({getItem,onChange,active,materialName,materialColor=()=>'#bca779'}){
 let root=null;
 function mount(){if(root)return;root=document.createElement('aside');root.id='blockFormMenu';root.className='block-form-menu';root.hidden=true;root.setAttribute('role','status');root.setAttribute('aria-live','polite');document.body.append(root)}
 function hide(){if(root)root.hidden=true}
 function show(){
  const item=getItem();if(!active()||!variantMenuAllowed(item)){hide();return false}
  mount();const portal=isPortalItem(item),forms=portal?PORTAL_SHAPE_OPTIONS.map(([id,name])=>({id,name})):BLOCK_FORMS,id=portal?portalItemShape(item):formId(item.shape),i=forms.findIndex(f=>f.id===id);
  root.replaceChildren();const head=document.createElement('div');head.className='block-form-title';head.textContent=(portal?'Portail':materialName(item))+' · Forme '+(i+1)+' / '+forms.length;root.append(head);
  const row=document.createElement('div');row.className='block-form-strip';
  for(let j=-3;j<=3;j++){
   const f=forms[(i+j+forms.length)%forms.length],el=document.createElement('div');el.className='block-form-choice'+(j===0?' current':'');
   const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('class','block-form-symbol');icon.setAttribute('viewBox','0 0 64 56');icon.setAttribute('aria-hidden','true');
   const faces=portal?[{points:portalIconPoints(f.id).map(([x,y])=>(32+x*22)+','+(28-y*23)).join(' '),shade:.8}]:formIconPolygons(f.id);
   for(const face of faces){const poly=document.createElementNS('http://www.w3.org/2000/svg','polygon');poly.setAttribute('points',face.points);poly.setAttribute('fill',portal?'#47788d':materialColor(item));poly.setAttribute('fill-opacity',String(face.shade));poly.setAttribute('stroke',portal?'#b5e6ff':'#18201c');poly.setAttribute('stroke-width',portal?'1.5':'.65');icon.append(poly)}
   const label=document.createElement('span');label.textContent=f.name;el.append(icon,label);row.append(el)
  }
  root.append(row);const foot=document.createElement('div');foot.className='block-form-help';foot.textContent='Alt + molette : forme  •  Relâcher Alt : fermer'+(portal?'':'  •  Rotation automatique à la visée');root.append(foot);root.hidden=false;return true
 }
 function scroll(delta){const item=getItem();if(!active()||!variantMenuAllowed(item)||!delta)return false;if(isPortalItem(item))item.portalShape=cyclePortalShape(portalItemShape(item),delta);else item.shape=slotShape(cycleForm(item.shape,delta));onChange(item);show();return true}
 function wheel(e){if(!e.altKey||e.ctrlKey||e.metaKey)return false;if(!scroll(e.deltaY))hide();return true}
 return {show,hide,scroll,wheel};
}
