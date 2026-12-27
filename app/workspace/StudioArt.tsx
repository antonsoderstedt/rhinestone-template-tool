import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import '@fontsource/pacifico/latin-400.css';
import styles from './workspace.module.css';

// Decorative cover artwork only. It never enters the editor or cutting files.
function Wings() {
  return <svg viewBox="0 0 320 180" fill="none">
    <defs>
      <linearGradient id="glass" x1="0" x2="0.88" y2="0.72">
        <stop stopColor="#c1d9ff"/><stop offset="0.28" stopColor="#fff"/>
        <stop offset="0.5" stopColor="#d3c3ff"/><stop offset="0.65" stopColor="white"/>
        <stop offset="1" stopColor="#b6ceff"/>
      </linearGradient>
      <path id="glint" fill="white" d="M0 -14Q1 -1 11 0Q1 1 0 14Q-1 1 -11 0Q-1 -1 0 -14"/>
      <g id="wing" strokeLinecap="round" strokeWidth="4.3" strokeDasharray=".01 6" stroke="url(#glass)">
        <path d="M-5 0C-22 -35 -68 -53 -94 -58C-105 -60 -96 -23 -82 -8Q-72 2 -57 4C-72 9 -78 25 -63 42Q-56 49 -52 63Q-37 48 -22 43Q-11 38 -5 12"/>
        <path d="M-14 -1Q-43 -31 -84 -46Q-70 -6 -37 -5Q-33 -5 -20 -2M-21 7Q-57 7 -55 20Q-48 38 -28 20Z" stroke="#f8a9d8" strokeWidth="3.7" strokeDasharray=".01 5.6"/>
        <path d="M-34 -15Q-60 -29 -68 -34M-47 20L-35 15M-13 22Q-27 40 -46 41"/>
        <path d="M-4 -9Q-9 -29 -27 -36" strokeWidth="3.1" strokeDasharray=".01 5"/>
        <circle cx="-28" cy="-37" r="2.4" fill="white" stroke="none"/>
      </g>
    </defs>
    <g transform="translate(160 93) rotate(-8) scale(1.09)">
      <use href="#wing"/><use href="#wing" transform="scale(-1 1)"/>
      <path d="M0 -10V19" stroke="url(#glass)" strokeWidth="5.6" strokeLinecap="round" strokeDasharray=".01 6.5"/>
      <use href="#glint" x="-83" y="-10"/><use href="#glint" x="34" y="39"/>
      <use href="#glint" x="86" y="-53"/><use href="#glint" x="-38" y="-25"/>
    </g>
    <use href="#glint" transform="translate(49 136) scale(.53)"/>
    <use href="#glint" transform="translate(269 104) scale(.8)"/>
    <use href="#glint" transform="translate(138 42) scale(.4)"/>
  </svg>;
}

function PaperFox() {
  return <svg viewBox="0 0 320 180">
    <g transform="translate(0 3)">
      <path fill="#984221" d="M80 10L145 44H176L240 10L221 76L250 110L160 160L70 110L99 76Z"/>
      <path fill="#e97336" d="M80 10L145 44L101 77Z"/>
      <path fill="#ffb365" d="M240 10L176 44L218 78Z"/>
      <path fill="#643044" d="M91 22L113 69L129 48ZM229 22L205 69L190 48Z"/>
      <path fill="#ffedd0" d="M70 110L111 64L160 146L209 64L250 110L159 160Z"/>
      <path fill="#e89c75" d="M70 110L129 119L160 160Z"/>
      <path fill="#fff5ea" d="M250 110L191 119L160 160Z"/>
      <path fill="#e47839" d="M70 110L124 43L160 40L196 43L250 110L207 92L160 150L113 92Z"/>
      <path fill="#ffb969" d="M160 40L196 43L207 92L160 150Z"/>
      <path fill="#fe9350" d="M124 43L160 40L160 150L113 92Z"/>
      <path fill="#bd4627" d="M124 43L113 92L70 110Z"/>
      <path fill="#ff9044" d="M196 43L207 92L250 110Z"/>
      <path fill="#f97336" d="M160 40L160 150L145 107Z"/>
      <path fill="#2b2235" d="M113 85L134 95L125 100ZM207 85L186 95L195 100ZM145 133L175 133L160 150Z"/>
    </g>
  </svg>;
}

export default function StudioArt({ studio }: {studio: 'crystal' | 'htv' | 'garment' | 'paper'}) {
  return <div aria-hidden="true" className={styles.art} data-cover={studio}>
    {studio === 'crystal' ? <Wings/> : studio === 'paper' ? <PaperFox/> :
      <div>
        {/* eslint-disable-next-line @next/next/no-img-element -- same-origin cutouts, including the offline static export */}
        <img src={withBasePath('/press-studio-mockups/' + (studio === 'htv' ? 'tee' : 'hoodie') + '-front.png')} alt="" />
        {studio === 'htv' ? <span>Habibi</span> : <i/>}
      </div>}
  </div>;
}
