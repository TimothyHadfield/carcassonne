// Bridge: the shared online.js is an ES module, the rest of the site is plain
// scripts. This hands createOnline to app.js. Firebase itself only loads when a
// room is created or joined.
import { createOnline, findPlayers } from './online.js?v=9e5f984d';
self.CarcNet = { createOnline, findPlayers };
window.dispatchEvent(new Event('carcnet'));
