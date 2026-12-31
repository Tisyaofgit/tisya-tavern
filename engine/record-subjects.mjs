// A role describes which object to read. It does not change that object's
// table, its identity, or the set of fields that may be written.
const numbers=new Set(['NUMBER','INTEGER','INT','DECIMAL','FLOAT','RATIO']);
export const numericType=type=>numbers.has(type);

import {foundationRoots} from './worldbook-foundation.mjs';
const scene='T_DYN_SCENE_SPACE',place=foundationRoots.place;
const scenePlace=Object.freeze({table:scene,field:'place_ref',subject:'scene'});
const cast=Object.freeze(['player','focus','interaction','record']);
const subjects=new Map([
 ['T_CHAR_DOSSIER',cast],['T_SYS_ENTITIES',cast],
 [scene,['scene','record']],[place,['record','scene']]
]);

export function subjectProjection(table,subject){
 return table===place&&subject==='scene'?scenePlace:null;
}
export function recordSubjects(table,{via=false,links=false,matching=false}={}){
 const roles=subjects.get(table)??['record'];
 // A source must resolve to exactly one object without another join.
 if(via)return roles.filter(role=>role!=='focus'&&!subjectProjection(table,role));
 return [...roles,...(links?['linked']:[]),...(matching?['matching']:[])];
}
export function singleSubject(subject){
 return ['record','player','interaction','scene','linked'].includes(subject);
}
