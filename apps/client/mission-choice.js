// Keep the button's accessible name stable and attach its stakes as a description.
let nextId=0;
export function describeChoice(button,impact){
  const text=document.createElement('p');
  text.id='choice-impact-'+(++nextId);
  text.className='choice-impact';
  text.textContent=impact;
  button.after(text);
  button.setAttribute('aria-describedby',text.id);
}
