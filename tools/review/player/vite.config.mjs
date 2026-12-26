// Builds the real client with one thing changed: the network link is a recorded flight (playback.mjs) instead of a server.
import {fileURLToPath} from 'node:url';
export default {resolve:{alias:{'@colyseus/sdk':fileURLToPath(new URL('./playback.mjs',import.meta.url))}}};
