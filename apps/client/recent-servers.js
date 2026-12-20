const recentKey='b5.recentServers';

export function serverUrl(input){
  const text=input.trim();
  const url=new URL(/^[\w+.-]+:\/\//.test(text)?text:location.protocol+'//'+text);
  if(!['http:','https:'].includes(url.protocol) || url.username || url.password ||
    !['/','/index.html'].includes(url.pathname))throw Error('Enter a server address or a game invite link.');
  return url;
}

export function recentServers(){
  try{
    const rows=JSON.parse(localStorage.getItem(recentKey) || '[]');
    return rows.filter(r=>typeof r?.origin==='string' && serverUrl(r.origin).origin===r.origin);
  }catch{return [];}
}

export function rememberServer(origin,saved){
  const rows=[{origin,saved},...recentServers().filter(r=>r.origin!==origin)].slice(0,6);
  try{localStorage.setItem(recentKey,JSON.stringify(rows));}catch{}
}

