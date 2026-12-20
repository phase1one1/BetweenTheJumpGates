// Hyperspace: an eerie low drone on open fifths in D Phrygian, a red heartbeat pulse, wordless air, and distant glints:
// the Vorlon fifths in glass, once each half, and the Shadow cell plucked far off with its chitter. Never melodic for
// long. 32 bars at 60 BPM (about 2 min 8 s).
export default {
  id:'hyperspace',tempo:60,meter:4,key:'D',mode:'phrygian',loop:true,loopBars:32,phraseBars:4,gainDb:-6,
  harmony:[{name:'drift',bars:32,key:'D',mode:'phrygian',chords:'05:8 15:4 05:4 65:4 05:4 15:4 05:4'}],
  stems:{
    drone:{instrument:'drone',levels:[0,1,1,1],reverb:.5,highpass:110,parts:[{kind:'pad',range:[41,57],voices:2,vel:.65}]},
    air:{instrument:'choir',levels:[0,.55,.55,.55],reverb:.75,pan:.2,parts:[{kind:'pad',from:8,to:28,range:[57,72],voices:2,vel:.35,restrike:4}]},
    pulse:{instrument:'pulse',levels:[0,.55,.55,.55],reverb:.3,highpass:70,parts:[{kind:'drums',cycle:4,vel:.7,
      patterns:[{pulse:'X..x............'},{pulse:'X..x........x...'}]}]},
    glints:{instrument:'glass',levels:[0,.8,.8,.8],reverb:.85,pan:-.35,parts:[{kind:'line',phrases:[
      {bar:5,motif:'vorlon',octave:5,vel:.5},
      {bar:20,motif:'vorlon',transform:{fragment:[0,2],transpose:5},octave:5,vel:.45},
    ]}]},
    shadow:{instrument:'pluck',levels:[0,.7,.7,.7],reverb:.65,pan:.4,parts:[
      {kind:'line',phrases:[
        {bar:13,motif:'shadow',octave:4,vel:.45},
        {bar:29,motif:'shadow',transform:{transpose:1},octave:3,vel:.45},
      ]},
      {kind:'drums',from:14,to:15,patterns:[{chitter:'....x...........'}],vel:.6},
      {kind:'drums',from:29,to:31,patterns:[{chitter:'........x.......'},{chitter:'..x.............'}],vel:.6},
    ]},
    swell:{instrument:'swell',levels:[0,.6,.6,.6],reverb:.6,parts:[
      {kind:'drums',from:7,to:8,patterns:[{swell:'.x'}],vel:.7},
      {kind:'drums',from:15,to:16,patterns:[{swell:'.x'}],vel:.6},
      {kind:'drums',from:23,to:24,patterns:[{swell:'.x'}],vel:.7},
      {kind:'drums',from:31,to:32,patterns:[{swell:'.x'}],vel:.6},
    ]},
  },
};
