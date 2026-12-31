import type { BorderDefinition } from '../types';
export const BORDERS: BorderDefinition[] = [
  {
    "id": "aurora",
    "name": "Aurora",
    "description": "Luminous green gradients",
    src: 'borders/aurora.svg',
    "accent": "#65dca4"
  },
  {
    "id": "cosmic",
    "name": "Cosmic",
    "description": "Deep blue starfield",
    src: 'borders/cosmic.svg',
    "accent": "#69b8ff"
  },
  {
    "id": "neon",
    "name": "Neon",
    "description": "Vivid cyan geometry",
    src: 'borders/neon.svg',
    "accent": "#5eead4"
  },
  {
    "id": "sunset",
    "name": "Sunset",
    "description": "Warm orange and coral",
    src: 'borders/sunset.svg',
    "accent": "#fb923c"
  },
  {
    "id": "midnight",
    "name": "Midnight",
    "description": "Indigo and violet",
    src: 'borders/midnight.svg',
    "accent": "#a78bfa"
  },
  {
    "id": "celebrate",
    "name": "Celebrate",
    "description": "Festive gold confetti",
    src: 'borders/celebrate.svg',
    "accent": "#facc15"
  },
  {
    "id": "rose",
    "name": "Rose",
    "description": "Vibrant pink accents",
    src: 'borders/rose.svg',
    "accent": "#f472b6"
  },
  {
    "id": "mono",
    "name": "Mono",
    "description": "Minimal silver lines",
    src: 'borders/mono.svg',
    "accent": "#cbd5e1"
  }
];
export const DEFAULT_BORDER_ID = BORDERS[0].id;
export function findBorder(id:string):BorderDefinition {return BORDERS.find(border=>border.id===id)??BORDERS[0];}

