// Ordinary traffic on the circuit. No rendering here, so it can be tested headless. js/street.js draws whatever is in `list`.
/** Size of each kind in metres: length, width, height. */
export const KINDS={moto:[2.0,.8,1.75],bus:[7.0,2.1,2.6],car:[4.4,1.8,1.5],truck:[7.6,2.4,3.0],bike:[1.8,.7,1.75]};
export class Traffic{
  constructor(track,{n=0,seed=1}={}){Object.assign(this,{t:track,n,seed});this.list=[]} // {kind,seed,x,y,z,yaw,pitch,roll,v,steer,brake,dir}
  step(dt,race){}
}
