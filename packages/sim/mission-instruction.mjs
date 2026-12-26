// What a flown step tells the pilot to do, in one line (node field `instruction`): a verb first, then the place or ship by name. The step's
// `title` is its story heading and never replaces this. No game imports: the graph validator, the server and the client read this file.
export const INSTRUCTION_CHARS=90;
export const readableInstruction=value=>typeof value==='string'&&value.length>0&&value.length<=INSTRUCTION_CHARS&&value===value.trim()&&!/\p{Cc}/u.test(value);
