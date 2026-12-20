// Keep the practice targets off Babylon 5's public gate and Kilo approaches. Epsilon's gate was turned (gate phase 2), so they sit beside the gate's inner lane, over 1 km off its axis.
const records=[
 {id:'drone-1',name:'Jammer Drone 1',position:[2019,160,358]},
 {id:'drone-2',name:'Jammer Drone 2',position:[2179,190,488]},
 {id:'drone-3',name:'Jammer Drone 3',position:[1969,130,648]},
];
export const epsilonTrainingRange=Object.freeze(records.map(record=>Object.freeze({...record,position:Object.freeze(record.position)})));
export const trainingPosition=id=>epsilonTrainingRange.find(record=>record.id===id).position;
