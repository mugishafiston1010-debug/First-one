// Street furniture: road signs, street names, traffic lights, bus stops, billboards, shop fronts.
import {THREE} from './core.js';
export class Signs{
  constructor(scene,track,world,city,Q){Object.assign(this,{scene,track,world,city,Q});this.group=new THREE.Group();scene.add(this.group)}
  async load(){}
  setNight(L){}
  update(dt,cam,car,race,frustum){}
}
