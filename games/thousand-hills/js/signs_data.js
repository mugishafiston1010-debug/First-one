// Real places on the two circuits. Street names, junctions and bus stops come from the same open map data as the streets.
// Kigali: [sample index, side (-1 left, 1 right), street that joins there]
export const JUNCTIONS=[[116,1,'KG 6 Ave'],[128,1,'KN 5 Rd'],[134,1,'KG 230 St'],[187,1,'KG 8 Ave'],[234,1,'KG 9 Ave'],[250,-1,'KG 527 St'],[287,-1,'KG 529 St'],[541,1,'KG 552 St'],[688,1,'KG 554 St'],[795,1,'KG 556 St'],[925,1,'KG 558 St'],[940,-1,'KG 535 St'],[991,1,'KG 13 Ave'],[1132,1,'KG 598 St'],[1135,-1,'KG 592 St'],[1184,-1,'KG 590 St'],[1217,-1,'KG 588 St'],[1251,-1,'KG 565 St'],[1251,1,'KG 573 St'],[1272,-1,'KG 586 St'],[1289,1,'KG 571 St'],[1359,1,'KG 567 St'],[1360,-1,'KG 563 St'],[1402,1,'KG 7 Ave'],[1535,-1,'KG 546 St'],[1611,-1,'KG 544 St'],[1701,-1,'KG 7 Ave'],[1722,1,'KG 543 St'],[1748,-1,'KG 501 St'],[1878,-1,'KG 566 St'],[1880,1,'KG 501 St'],[2005,1,'KG 622 St'],[2028,1,'KG 624 St']];
/** Name of the street the circuit itself follows, by sample. */
export const MAIN=[[0,'KN 5 Rd'],[121,'KG 9 Ave'],[230,'KG 13 Ave'],[993,'KG 548 St'],[1408,'KG 7 Ave'],[1699,'KN 5 Rd']];
export const mainName=i=>{let n=MAIN[0][1];for(const[a,s]of MAIN)if(i>=a)n=s;return n};
/** Bus stops with a shelter: [sample, side, name, routes] */
export const STOPS=[[92,-1,'Gishushu',['302','305']],[205,1,'Nyarutarama',['302','305']],[1312,1,'Kacyiru',['305']],[1470,-1,'Kacyiru',['302','305']],[1664,1,'Kimihurura',['305']],[1812,-1,'Kimihurura',['302']],[1846,1,'Kimihurura',['302','305']],[1984,1,'Rugando',['302','305']]];
/** Big junctions with traffic lights: [sample of the stop line, control group] */
export const LIGHTS=[[112,0],[224,1],[1398,2],[1607,3]];
/** Direction signs: [sample, side, picture id] */
export const DIRS=[[84,1,'d_gishushu'],[170,1,'d_kg8'],[212,1,'d_kg9'],[968,1,'d_kg13'],[1378,1,'d_kg7'],[1670,1,'d_kbc'],[1866,1,'d_kcc'],[1958,1,'d_kn5']];
/** Speed cameras stand a little after their limit sign: [sample, limit km/h] */
export const CAMERAS={kigali:[[52,60],[660,60],[1562,60]],kivu:[[700,60],[1240,60]]};
/** Parts of the kerb line that hedges, poles and planting must leave free: [from, to, side] */
export const CLEAR=[...STOPS.map(([i,s])=>[i-3,i+3,s]),...LIGHTS.map(([i])=>[i-1,i+2,1])];
export const isClear=(i,s)=>CLEAR.some(([a,b,q])=>q==s&&i>=a&&i<=b);
// Shop boards: [text, ground, ink, lettering, second line, picture]. Plain trade words in Kinyarwanda, French and English.
export const SHOPS=[
  ['Farumasi','#0b8a45','#ffffff',0,'Pharmacy','cross'],['Amata Meza','#1f5fae','#ffffff',0,'Amata n\u2019ikivuguto','cow'],['Alimentation','#c4161c','#ffffff',0,'Ibiribwa n\u2019ibinyobwa'],['Boutique','#e8b90c','#16233a',2],['Salon de coiffure','#7a2a6c','#ffffff',3,'Inzu itunganya imisatsi','scissors'],['Resitora','#8e3a20','#fff3d6',0,'Amafunguro','plate'],
  ['Ikawa','#3a1a0c','#f1c879',3,'Coffee shop','cup'],['Quincaillerie','#16457e','#fad201',2,'Ibikoresho by\u2019ubwubatsi'],['Garage','#22262b','#f5f5f1',0,'Mechanics \u00b7 Pneus','spanner'],['Boulangerie','#f1e2c0','#7c3a1c',3,'Imigati','bread'],['Imbuto n\u2019imboga','#2f7d32','#ffffff',1,'Fruits & vegetables','veg'],['Papeterie','#0a6b8a','#ffffff',1,'Ibikoresho by\u2019ishuri','book'],
  ['Ubudozi','#a3123f','#ffffff',3,'Atelier de couture'],['Ivuriro','#ffffff','#0b4ea2',1,'Clinic','cross'],['Super March\u00e9','#0c7a46','#fad201',0],['Indabo','#f6d9e4','#96104f',3,'Fleuriste'],['Electronics','#101820','#38c0f0',2,'Repair \u00b7 Gusana'],['Bookshop','#efe9da','#20382c',1,'Ibitabo']];
/** Which boards suit a location, by index into SHOPS; real streets have more of some trades. */
export const TRADES=[0,1,2,3,4,5,6,7,9,10,11,12,13,14,2,3,15,16,17,8];
