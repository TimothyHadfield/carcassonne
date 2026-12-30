// Bridge: the shared online.js is an ES module, the rest of the site is plain
// scripts. This hands createOnline to app.js. Firebase itself only loads when a
// room is created or joined.
import { createOnline, findPlayers } from './online.js?v=f6b7aa0c';
self.CarcNet = { createOnline, findPlayers };
window.dispatchEvent(new Event('carcnet'));
