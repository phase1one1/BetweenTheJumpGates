import {ELITE_RARITY,eliteDesignFor} from './elite-item-presentation.mjs';

const svgDocument='http://www.w3.org/2000/svg';
const shapes={
  laser:{body:'M47 91 82 69 151 69 182 87 182 122 151 141 76 134 47 115Z',parts:'M77 74 77 130 M92 80 92 129 M112 80 112 130 M133 79 133 129',muzzle:'<ellipse cx="178" cy="105" rx="13" ry="18"/><ellipse cx="180" cy="104" rx="6" ry="10" class="core"/>'},
  pulse:{body:'M45 93 77 67 145 66 183 79 183 125 150 142 75 137 45 120Z',parts:'M76 73 76 132 M91 73 91 132 M106 73 106 132 M121 73 121 132 M136 73 136 132',muzzle:'<ellipse cx="175" cy="89" rx="14" ry="13"/><ellipse cx="175" cy="115" rx="14" ry="13"/><ellipse cx="180" cy="89" rx="6" ry="6" class="core"/><ellipse cx="180" cy="115" rx="6" ry="6" class="core"/>'},
  lance:{body:'M28 98 60 84 91 86 113 74 152 74 161 86 206 95 206 106 160 118 147 132 109 134 91 123 53 121 28 112Z',parts:'M55 86 55 122 M67 85 67 121 M89 88 89 123 M115 77 115 130 M135 76 135 130 M157 87 157 118',muzzle:'<path class="core" d="M171 94 209 95 209 105 171 110Z"/>'},
  screen:{body:'M58 71 105 54 162 65 181 89 182 127 145 153 84 151 51 121Z',parts:'M65 80 97 68 101 138 M80 74 113 64 117 139 M97 68 129 62 133 137 M115 64 145 66 149 138',muzzle:'<ellipse cx="147" cy="106" rx="28" ry="29"/><ellipse cx="148" cy="106" rx="19" ry="20"/><ellipse cx="150" cy="106" rx="10" ry="11" class="core"/>'},
  launcher:{body:'M36 84 74 64 145 58 186 78 187 126 148 149 70 139 36 118Z',parts:'M54 78 54 128 M69 70 69 135 M95 67 95 139 M121 63 121 143',muzzle:'<ellipse cx="168" cy="98" rx="28" ry="29"/><circle cx="161" cy="86" r="8"/><circle cx="180" cy="95" r="8"/><circle cx="164" cy="111" r="8"/><path class="core" d="M153 118 170 118 168 122 154 123Z"/>'},
  coilgun:{body:'M31 92 72 80 108 83 132 75 190 84 206 96 206 111 174 120 120 117 104 135 68 136 62 118 32 112Z',parts:'M76 84 76 130 M87 84 87 130 M100 87 100 127 M118 83 118 118 M134 81 134 117 M149 82 149 117 M164 85 164 115 M179 87 179 112',muzzle:'<ellipse cx="199" cy="102" rx="7" ry="9"/><path class="core" d="M112 93 189 93 189 98 112 101Z"/>'},
  rotary:{body:'M37 88 73 64 106 65 131 77 171 73 203 86 203 114 164 128 121 125 104 143 65 139 36 119Z',parts:'M63 74 63 136 M79 69 79 138 M112 78 112 130 M132 84 190 88 M132 94 190 97 M132 108 190 109 M132 120 187 119',muzzle:'<ellipse cx="192" cy="100" rx="19" ry="22"/><circle cx="190" cy="90" r="5"/><circle cx="201" cy="99" r="5"/><circle cx="190" cy="110" r="5"/><circle cx="181" cy="100" r="5"/>'},
  missile:{body:'M29 116 36 98 51 97 40 76 75 88 93 84 116 64 149 74 144 80 177 73 209 81 219 91 190 108 151 111 131 135 105 131 118 116 74 122 62 143 37 145 46 128Z',parts:'M59 98 73 118 M101 86 112 114 M138 81 151 108 M171 77 184 107 M181 76 194 102',muzzle:'<path class="core" d="M194 83 208 85 213 91 199 99Z"/>'},
  rod:{body:'M34 110 54 92 150 74 200 80 220 89 202 101 144 113 61 128 35 122Z',parts:'M66 92 69 126 M76 89 80 124 M112 82 116 117 M157 76 162 109',muzzle:'<path class="core" d="M160 85 203 81 213 87 181 95Z"/>'},
  rounds:{body:'M45 77 128 68 151 75 154 91 170 87 191 97 194 110 166 119 174 125 155 146 58 147 39 134 37 117 48 109 31 104 29 89Z',parts:'M43 86 119 80 129 93 46 101 M51 112 146 102 155 111 53 123 M55 134 142 124 151 136 58 143',muzzle:'<path class="core" d="M129 78 146 82 142 92 129 95Z M155 101 174 96 182 104 159 112Z M151 128 166 126 158 138 151 138Z"/>'},
  reactor:{body:'M40 104 58 67 112 50 160 62 182 88 182 119 147 147 91 153 49 130Z',parts:'M62 81 106 66 149 75 M53 93 96 81 145 90 M51 113 97 102 144 110 M60 125 105 114 148 122 M82 140 121 127 154 131',muzzle:'<ellipse cx="148" cy="104" rx="21" ry="29"/><path class="core" d="M143 79 151 79 158 92 157 111 149 126 142 123 139 108 143 96Z"/>'},
  drive:{body:'M35 94 60 62 105 56 131 72 180 73 193 91 193 122 175 141 119 137 101 151 54 141 36 118Z',parts:'M56 74 57 134 M72 66 73 139 M90 62 91 141 M111 68 111 138 M130 77 130 130 M149 79 149 133',muzzle:'<ellipse cx="177" cy="106" rx="23" ry="30"/><ellipse cx="181" cy="106" rx="15" ry="21"/><ellipse cx="184" cy="106" rx="7" ry="14" class="core"/>'},
  plating:{body:'M34 114 58 76 139 50 187 75 204 115 178 132 90 151 55 140Z',parts:'M42 113 110 89 183 74 M49 123 116 103 192 86 M57 135 125 116 198 101 M110 89 125 116 129 142 M161 78 176 107 180 128',muzzle:'<path class="core" d="M70 101 116 83 140 80 113 92 74 106Z"/>'},
  scanner:{body:'M46 112 68 86 79 76 68 45 109 52 151 71 167 92 176 113 165 130 120 151 71 140Z',parts:'M62 118 82 108 147 102 161 112 M71 133 92 118 156 113 M82 56 91 78 128 89 145 82 M91 63 119 72 132 83',muzzle:'<ellipse cx="134" cy="98" rx="24" ry="12"/><ellipse cx="137" cy="98" rx="14" ry="6" class="core"/>'},
  marines:{body:'M48 126 55 85 74 61 131 58 169 75 185 94 183 132 151 149 74 151Z',parts:'M56 94 84 108 171 94 M55 109 83 121 178 105 M57 126 84 135 178 120 M86 65 91 92 132 92 148 79',muzzle:'<path class="core" d="M115 111 142 106 143 118 116 123Z"/>'},
};

let serial=0;
export function equipmentArtSelection(id,{base,variant,modifiedId,rarity,eliteId}={}) {
  const elite=eliteDesignFor({id,rarity,eliteId},variant??base);
  if(elite)return {asset:elite.art,grade:ELITE_RARITY,serializedId:elite.id};
  return {asset:modifiedId?variant?.uniqueArt||base?.uniqueArt:base?.art,
    grade:modifiedId?'Unique':rarity??variant?.rarity??variant?.tier??base?.tier,serializedId:modifiedId};
}

export function equipmentArt(id,kind,options={}) {
  const {base}=options;
  const {asset,grade,serializedId}=equipmentArtSelection(id,options);
  function frame(art){
    if(grade===ELITE_RARITY||grade==='Unique'||grade==='Rare')art.dataset.outfitRarity=grade;
    return art;
  }
  const fallback=()=>frame(illustrate(id,kind,base,serializedId));
  if(asset) {
    const img=document.createElement('img');
    img.className='equipment-illustration';
    img.alt='';
    img.src=import.meta.env.BASE_URL+asset.replace(/^\/+/, '')+'?edition=illustrated-1';
    img.addEventListener('error',()=>img.replaceWith(fallback()),{once:true});
    return frame(img);
  }
  return fallback();
}

function illustrate(id,kind,base,modifiedId) {
  const seed=[...id].reduce((value,char)=>(Math.imul(value,31)+char.charCodeAt(0))>>>0,0);
  const known=base;
  const type=known?.model || (kind==='shield'?'screen':kind);
  const baseAccent=/^[0-9a-f]{6}$/i.test(known?.color) ? known.color : ['a4d8e0','8ce2c8','e8bd86','c9b4eb','e4a38c','b8d196'][seed%6];
  const accent=modifiedId ? ['f3c481','f9a36d','e8a8eb','8be0c9','bac5ff','f2d690'][[...modifiedId].reduce((n,c)=>n+c.charCodeAt(0),0)%6] : baseAccent;
  const reinforcement=modifiedId ? uniqueFrame(type,accent) : '';
  const model=shapes[type] || shapes.reactor;
  const svg=document.createElementNS(svgDocument,'svg');
  const key='component-'+(++serial);
  svg.classList.add('equipment-illustration');
  svg.setAttribute('viewBox','0 0 240 184');
  svg.setAttribute('aria-hidden','true');
  const rings=Array.from({length:3+seed%4},(_,index)=>'<path d="M'+(61+index*14)+' 129 l 14 -3"/>').join('');
  svg.innerHTML=`
    <defs>
      <linearGradient id="${key}-metal" x1="0" y1="0" x2=".42" y2="1">
        <stop stop-color="#98adb2"/><stop offset=".27" stop-color="#4b6169"/>
        <stop offset=".58" stop-color="#273b44"/><stop offset=".82" stop-color="#172830"/><stop offset="1" stop-color="#3d535c"/>
      </linearGradient>
      <radialGradient id="${key}-bay"><stop stop-color="#29404b"/><stop offset="1" stop-color="#101b25"/></radialGradient>
      <pattern id="${key}-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#486370" stroke-width=".35"/></pattern>
    </defs>
    <rect width="240" height="184" fill="url(#${key}-bay)"/>
    <rect width="240" height="184" fill="url(#${key}-grid)"/>
    <path d="M12 35V13h25m166 0h25v22M12 150v21h25m166 0h25v-21" fill="none" stroke="#63808b"/>
    <ellipse cx="120" cy="147" rx="89" ry="14" fill="#081016" opacity=".58"/>
    <g transform="rotate(${[-3,0,2][seed%3]} 120 100)">
      <path d="${model.body}" transform="translate(2 5)" fill="#0c141a" stroke="#080f14" stroke-width="4"/>
      ${reinforcement}
      <path d="${model.body}" fill="url(#${key}-metal)" stroke="#a8bcc0" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="${model.parts}" fill="none" stroke="#111f29" stroke-width="3"/>
      <path d="${model.parts}" transform="translate(2 0)" fill="none" stroke="#abc0c6" opacity=".5" stroke-width=".65"/>
      <g fill="#14242a" stroke="#8ca0a4" stroke-width="1.15" color="#${accent}">${model.muzzle}</g>
      <g fill="none" stroke="#${accent}" opacity=".8" stroke-width="1.3">${rings}</g>
      ${modifiedId ? `<path d="M75 82 96 76 133 75 142 81 96 83 76 91Z" fill="#${accent}" opacity=".87"/><path d="M79 118 94 125 123 126 136 119" stroke="#${accent}" stroke-width="4" fill="none"/>` : ""}
    </g>
    <path d="M20 162h24m-24 4h12m5 0h4M210 162h10m-17 4h17" fill="none" stroke="#${accent}" opacity=".69"/>`;
  return svg;
}

function uniqueFrame(type,accent) {
  const wings={
    drive:'M38 92 28 58 66 40 119 45 144 65 131 77 75 71 52 92Z M45 124 67 154 121 154 143 135 180 139 151 161 75 164 46 147Z',
    reactor:'M31 108 36 66 67 43 142 34 178 54 196 83 192 133 155 158 90 170 46 147 58 134 91 151 146 144 177 120 178 87 151 66 113 56 63 69 54 112Z',
    screen:'M37 86 64 51 113 37 165 51 196 74 204 107 194 138 157 166 75 170 39 138 52 125 87 151 154 143 176 119 180 89 145 62 110 57 66 71 51 104Z',
    scanner:'M58 40 118 37 153 51 182 74 197 100 189 122 157 139 155 156 124 163 57 155 34 122 49 103 69 110 59 126 78 138 124 144 139 126 172 111 175 96 159 77 117 57 72 57Z',
  };
  const shape=wings[type] || 'M27 78 66 49 144 46 181 63 198 76 194 92 152 67 92 71 61 83 43 105 47 124 82 142 163 141 190 123 200 135 169 157 78 161 32 138 22 112Z';
  return `<path d="${shape}" fill="#2f4550" stroke="#${accent}" stroke-width="2.3" stroke-linejoin="round"/><path d="M30 81 65 59 89 58m64 95 15 -1 25 -17" fill="none" stroke="#${accent}" stroke-width="5"/><circle cx="38" cy="101" r="3" fill="#${accent}"/><circle cx="69" cy="151" r="3" fill="#${accent}"/>`;
}




