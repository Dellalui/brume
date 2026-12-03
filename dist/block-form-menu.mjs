import {BLOCK_FORMS,formId,slotShape,cycleForm,formAllowed,formIconPolygons} from './block-forms.mjs';
import {PORTAL_SHAPE_OPTIONS,PORTAL_SHAPES,isPortalItem,portalSlotShape,portalShapeIndex,portalShapeOutline} from './portal-shapes.mjs';
export const variantMenuAllowed=item=>formAllowed(item)||isPortalItem(item);
export function createBlockFormMenu({getItem,onChange,active,materialName,materialColor=()=>'#bca779'}){
 let root=null;
 function mount(){if(root)return;root=document.createElement('aside');root.id='blockFormMenu';root.className='block-form-menu';root.hidden=true;root.setAttribute('role','status');root.setAttribute('aria-live','polite');document.body.append(root)}
 function hide(){if(root)root.hidden=true}
 function show(){const item=getItem();if(!active()||!variantMenuAllowed(item)){hide();return false}mount();if(isPortalItem(item))return showPortals(item);root.className='block-form-menu';const id=formId(item.shape),i=BLOCK_FORMS.findIndex(f=>f.id===id);root.replaceChildren();const head=document.createElement('div');head.className='block-form-title';head.textContent=materialName(item)+' · Forme '+(i+1)+' / '+BLOCK_FORMS.length;root.append(head);const row=document.createElement('div');row.className='block-form-strip';for(let j=-3;j<=3;j++){const f=BLOCK_FORMS[(i+j+BLOCK_FORMS.length)%BLOCK_FORMS.length],el=document.createElement('div');el.className='block-form-choice'+(j===0?' current':'');const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('class','block-form-symbol');icon.setAttribute('viewBox','0 0 64 56');icon.setAttribute('aria-hidden','true');for(const face of formIconPolygons(f.id)){const poly=document.createElementNS('http://www.w3.org/2000/svg','polygon');poly.setAttribute('points',face.points);poly.setAttribute('fill',materialColor(item));poly.setAttribute('fill-opacity',String(face.shade));poly.setAttribute('stroke','#18201c');poly.setAttribute('stroke-width','.65');icon.append(poly)}const label=document.createElement('span');label.textContent=f.name;el.append(icon,label);row.append(el)}root.append(row);const foot=document.createElement('div');foot.className='block-form-help';foot.textContent='Alt + molette : forme  •  Relâcher Alt : fermer  •  Rotation automatique à la visée';root.append(foot);root.hidden=false;return true}
 function showPortals(item){
  root.className='block-form-menu portal-form-menu'+(!document.pointerLockElement?' clickable':'');root.replaceChildren();
  const id=portalSlotShape(item),head=document.createElement('div');head.className='block-form-title';head.textContent='Portail · Forme '+(portalShapeIndex(id)+1)+' / '+PORTAL_SHAPES.length;root.append(head);
  const row=document.createElement('div');row.className='block-form-strip';
  for(const [shape,name]of PORTAL_SHAPE_OPTIONS){
   const el=document.createElement('button');el.type='button';el.className='block-form-choice'+(shape===id?' current':'');el.setAttribute('aria-pressed',String(shape===id));
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','block-form-symbol');svg.setAttribute('viewBox','0 0 64 56');svg.setAttribute('aria-hidden','true');
   const poly=document.createElementNS('http://www.w3.org/2000/svg','polygon');poly.setAttribute('points',portalShapeOutline(shape).map(([x,y])=>(32+x*20)+','+(28-y*23)).join(' '));poly.setAttribute('fill','#203941');poly.setAttribute('stroke','#b5e6ff');poly.setAttribute('stroke-width','1.8');poly.setAttribute('stroke-linejoin','round');svg.append(poly);
   const label=document.createElement('span');label.textContent=name;el.append(svg,label);el.onmousedown=e=>e.preventDefault();el.onclick=()=>{if(!active()||root.hidden||document.pointerLockElement||getItem()!==item)return;selectPortal(item,shape);};row.append(el);
  }
  root.append(row);const foot=document.createElement('div');foot.className='block-form-help';foot.textContent='Alt + molette : variante  •  Clic direct hors capture  •  Relâcher Alt : fermer';root.append(foot);root.hidden=false;return true;
 }
 function selectPortal(item,shape){if(portalSlotShape(item)!==shape){item.portalShape=shape;onChange(item);}show();}
 function scroll(delta){const item=getItem();if(!active()||!variantMenuAllowed(item)||!delta)return false;if(isPortalItem(item)){const i=portalShapeIndex(portalSlotShape(item));selectPortal(item,PORTAL_SHAPES[(i+Math.sign(delta)+PORTAL_SHAPES.length)%PORTAL_SHAPES.length]);return true;}item.shape=slotShape(cycleForm(item.shape,delta));onChange(item);show();return true}
 function wheel(e){if(!e.altKey||e.ctrlKey||e.metaKey)return false;if(!scroll(e.deltaY))hide();return true}
 return {show,hide,scroll,wheel};
}
