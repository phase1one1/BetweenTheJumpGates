// The "Ship disabled" banner, shown while the pilot's ship is disabled (any cause).
export function createDisableWarning() {
 const warning=document.querySelector('#disableWarning');
 return pilot=>{
  warning.hidden=!pilot.disabled;
  if(pilot.disabled && !warning.textContent)warning.textContent='Ship disabled. Emergency repairs underway. Other pilots can board until flight control returns.';
 };
}
