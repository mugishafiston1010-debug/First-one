// Street life: people, moto taxis, minibuses, stalls and the ordinary traffic from js/traffic.js.
import {THREE} from './core.js';
export class Street{
  constructor(scene,track,world,city,Q){Object.assign(this,{scene,track,world,city,Q});this.group=new THREE.Group();scene.add(this.group)}
  async load(){}
  /** Called when the time of day changes. `L` is the entry of WEATHER in main.js. */
  setNight(L){}
  /** Every frame. `race` is js/race.js Race, `traffic` the list from js/traffic.js or null, `frustum` the view. */
  update(dt,cam,car,race,traffic,frustum){}
}
