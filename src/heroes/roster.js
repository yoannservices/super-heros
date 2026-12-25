/* Liste des héros (ordre de la roue Tab). css = couleur du héros dans la roue et le HUD. */
import { SpiderMan } from './spiderman.js';
import { IronMan } from './ironman.js';
import { Flash } from './flash.js';
import { Batman } from './batman.js';
import { Superman } from './superman.js';
import { Hulk } from './hulk.js';
import { Strange } from './strange.js';
import { Cap } from './cap.js';
import { Thor } from './thor.js';

export const HEROES = [
  { id: 'spiderman', name: 'Spider-Man', title: 'Tisseur', blurb: 'Balancement, murs, toiles', css: '#e0353b', color: [1, 0.25, 0.25], hp: 100, cls: SpiderMan },
  { id: 'ironman', name: 'Iron Man', title: 'Armure', blurb: 'Vol, répulseurs, missiles', css: '#e8b33a', color: [1, 0.75, 0.3], hp: 140, cls: IronMan },
  { id: 'flash', name: 'Flash', title: 'Hypervitesse', blurb: 'Vitesse, temps ralenti, éclairs', css: '#f2c230', color: [1, 0.85, 0.3], hp: 90, cls: Flash },
  { id: 'batman', name: 'Batman', title: 'Justicier', blurb: 'Grappin, vol plané, Batmobile', css: '#8a96a8', color: [0.6, 0.65, 0.75], hp: 110, cls: Batman },
  { id: 'superman', name: 'Superman', title: 'Homme d’acier', blurb: 'Vol, vision laser, souffle', css: '#3a72e0', color: [0.3, 0.5, 1], hp: 220, cls: Superman },
  { id: 'hulk', name: 'Hulk', title: 'Colosse', blurb: 'Sauts géants, frappe au sol', css: '#4fae3c', color: [0.35, 0.8, 0.3], hp: 260, cls: Hulk },
  { id: 'strange', name: 'Doctor Strange', title: 'Sorcier', blurb: 'Portails, boucliers, liens', css: '#d8722a', color: [1, 0.55, 0.2], hp: 100, cls: Strange },
  { id: 'cap', name: 'Captain America', title: 'Soldat', blurb: 'Bouclier, parade, charge', css: '#3f63b8', color: [0.3, 0.45, 0.9], hp: 140, cls: Cap },
  { id: 'thor', name: 'Thor', title: 'Dieu du tonnerre', blurb: 'Envol au marteau, foudre', css: '#5aa0ff', color: [0.45, 0.65, 1], hp: 200, cls: Thor },
];
