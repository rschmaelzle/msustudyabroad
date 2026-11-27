// config.js — ALL content lives here. Code never hard-codes a country.
// To add a 4th country: copy one entry, change the text and colours, drop media into assets/. Done.
//
// media:  tried in order; the first file that exists wins. 360 video (.mp4/.webm) or equirectangular image
//         (2:1, .jpg/.png/.webp). If none exist, a procedural placeholder panorama is painted instead.
// panoYaw: degrees to rotate the panorama so its most interesting part faces the user on arrival.
// hotspots: yaw = degrees right of straight ahead, pitch = degrees above the horizon.
//           These are the coaching anchors: each one pins a conversation topic to a place in the scene.

export const GUIDE = {
  name: 'Mira',
  avatar: './assets/avatars/brunette.glb',
  body: 'F',
  // Later: URL of a small server-side proxy to an LLM. Contract: POST { place, messages:[{role,content}] } -> { reply }.
  // null = offline scripted replies (src/guide/dialogue.js). Never put an API key in this file.
  llmEndpoint: null,
};

export const HUB = {
  id: 'hub',
  name: 'The Portal',
  greeting: "Hi, I'm Mira, your study abroad guide. Three doors, three countries. Pick one, and I'll take you there.",
  goalPrompt: 'Where will you study?',
};

export const COUNTRIES = {
  china: {
    id: 'china',
    name: 'China',
    native: '中国',
    city: 'Shanghai',
    portal: ['#c8382f', '#f6c344'],
    tint: '#ffe9c2',
    palette: {
      skyTop: '#6fa8dc', skyHorizon: '#f4e6cf', ground: '#8f8a82', groundFar: '#b9b3a8',
      buildings: ['#5d6670', '#717b86', '#4c545d', '#8a939c'], accent: '#c8382f', window: '#cfe3f2',
    },
    style: 'china',
    media: ['assets/panoramas/china.mp4', 'assets/panoramas/china.jpg', 'assets/panoramas/china.png'],
    ambient: 'assets/audio/china.mp3',
    panoYaw: 0,
    greeting: "Welcome to Shanghai. I brought you here early, before the morning rush, so we can hear each other. Look around, then tap one of the glowing markers.",
    hotspots: [
      { id: 'language', label: 'Language', yaw: -48, pitch: 12,
        line: "Picture your first week: ordering breakfast, topping up a metro card. What level of Mandarin do you want before you land?" },
      { id: 'culture', label: 'Daily life', yaw: -18, pitch: 20,
        line: "Life here moves fast, and much of it runs on your phone: paying, messaging, ordering food. What would you most like to understand about how people live here?" },
      { id: 'career', label: 'Career', yaw: 52, pitch: 16,
        line: "Many global companies have teams in China. What is one experience from this semester you would like to put on your résumé?" },
      { id: 'goal', label: 'Your goal', yaw: 82, pitch: 6,
        line: "If you came back from China with one thing, what would it be? Type it or say it in the chat, and I'll keep it for you." },
    ],
  },

  spain: {
    id: 'spain',
    name: 'Spain',
    native: 'España',
    city: 'Sevilla',
    portal: ['#e0a030', '#b8402a'],
    tint: '#fff0d6',
    palette: {
      skyTop: '#3d8fd6', skyHorizon: '#f7dcb0', ground: '#c9a77c', groundFar: '#e0c49c',
      buildings: ['#d99a55', '#c97b4a', '#e2b26b', '#efe1c4'], accent: '#a8432a', window: '#3b2a20',
    },
    style: 'spain',
    media: ['assets/panoramas/spain.mp4', 'assets/panoramas/spain.jpg', 'assets/panoramas/spain.png'],
    ambient: 'assets/audio/spain.mp3',
    panoYaw: 0,
    greeting: "Bienvenido a Sevilla! It is siesta time, so the plaza is quiet for a while. Look around, then tap one of the glowing markers.",
    hotspots: [
      { id: 'language', label: 'Language', yaw: -48, pitch: 12,
        line: "Spanish is everywhere here, from the café menu to the bus stop. What would you like to be able to do in Spanish by the end of your stay?" },
      { id: 'culture', label: 'Daily life', yaw: -18, pitch: 20,
        line: "Days start late here, and dinner is often after nine. Which part of daily life in Spain are you most curious about?" },
      { id: 'career', label: 'Career', yaw: 52, pitch: 16,
        line: "Tourism, business, design, international relations: Spain links Europe and Latin America. Where could this semester take you?" },
      { id: 'goal', label: 'Your goal', yaw: 82, pitch: 6,
        line: "If you came back from Spain with one thing, what would it be? Type it or say it in the chat, and I'll keep it for you." },
    ],
  },

  nigeria: {
    id: 'nigeria',
    name: 'Nigeria',
    native: 'Naìjíríà',
    city: 'Lagos',
    portal: ['#1f8a4c', '#e9e4d4'],
    tint: '#e9ffe9',
    palette: {
      skyTop: '#58a6d8', skyHorizon: '#f2e8c9', ground: '#a66a4a', groundFar: '#c48a66',
      buildings: ['#9b4a33', '#d9d2c3', '#6d7f6a', '#b8b0a0'], accent: '#1f8a4c', window: '#2c3a40',
    },
    style: 'nigeria',
    media: ['assets/panoramas/nigeria.mp4', 'assets/panoramas/nigeria.jpg', 'assets/panoramas/nigeria.png'],
    ambient: 'assets/audio/nigeria.mp3',
    panoYaw: 0,
    greeting: "Welcome to Lagos! Classes are in session, so the courtyard is calm for now. Look around, then tap one of the glowing markers.",
    hotspots: [
      { id: 'language', label: 'Language', yaw: -48, pitch: 12,
        line: "English is the official language, but you will hear Yoruba, Pidgin, Igbo and Hausa everywhere. Which greeting would you like to learn first?" },
      { id: 'culture', label: 'Daily life', yaw: -18, pitch: 20,
        line: "Lagos runs on energy: music, food, and long conversations. What would you like to understand about life here?" },
      { id: 'career', label: 'Career', yaw: 52, pitch: 16,
        line: "Lagos is a hub for fintech, film and music. What kind of work would you love to see up close?" },
      { id: 'goal', label: 'Your goal', yaw: 82, pitch: 6,
        line: "If you came back from Nigeria with one thing, what would it be? Type it or say it in the chat, and I'll keep it for you." },
    ],
  },
};
