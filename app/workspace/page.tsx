'use client';

import Link from 'next/link';
import { ArrowUpRight, Box, Camera, ChevronDown, FolderOpen, Gem, ImagePlus, LibraryBig, Ruler, Settings2, Shirt, Sparkles, SwatchBook, Type, WandSparkles } from 'lucide-react';
import WorkspaceRecoveryPanel from '../components/WorkspaceRecoveryPanel';
import RecentDesigns from '../components/RecentDesigns';
import StarterGallery from '../components/StarterGallery';
import LanguageSwitch from '../components/LanguageSwitch';
import SyncStatusPill from '../components/SyncStatusPill';
import { useT } from '../lib/i18n';
import { studio3Default as unified, studioStart } from '../lib/studioRoutes';
import LocalStatus from './LocalStatus';
import { useArchive } from '../studio3/profile/LocalCopies';
import StudioArt from './StudioArt';
import styles from './workspace.module.css';

export default function Workspace() {
  const t = useT();
  const failed = useArchive();
  const studio = (tool:string, legacy:string) => unified ? '/studio3?tool='+tool : '/rhinestone?tool='+legacy;
  const studios = [
    { id:'crystal', icon:Gem, title:unified?'Rhinestone Studio 3':t('Rhinestone Studio'), copy:t('Design with stones on a canvas or garment.'), href:studioStart },
    { id:'htv', icon:SwatchBook, title:t('HTV Studio'), copy:t('Layer text and shapes for heat transfers.'), href:'/htv' },
    { id:'garment', icon:Shirt, title:t('Garment Studio'), copy:t('Plan measurements, stone sheets and seams.'), href:'/garment' },
    { id:'paper', icon:Box, title:t('Papercraft Studio'), copy:t('Build 3D models with folds and tabs.'), href:'/papercraft' },
  ] as const;
  const actions = [
    {icon:SwatchBook, name:t('Vinyl and stones'), description:t('Combine on a garment'), href:'/combine'},
    {icon:LibraryBig, name:unified?'Pinterest & inspiration':t('Stone patterns'), description:t('Browse motifs'), href:studio('inspiration','library')},
    {icon:Shirt, name:t('Choose a garment'), description:t('Position or cover'), href:studio('garment','wardrobe')},
    {icon:Type, name:unified?'Strasstypsnitt':t('Stone lettering'), description:unified?'Alfabet och schabloner':t('Spell it exactly'), href:studio('alphabets','atelier&mode=text')},
    {icon:WandSparkles, name:t('Motif atelier'), description:t('Vary a shape'), href:studio('motif','atelier&mode=form')},
    {icon:Sparkles, name:t('AI image'), description:t('Describe any idea'), href:studio('image','atelier&mode=image')},
    {icon:ImagePlus, name:unified?'Bild till strass':t('Upload artwork'), description:t('Image or SVG'), href:studio('reference','svg')},
    {icon:Camera, name:t('Photo & 3D'), description:t('Preview the fit'), href:studio('preview','fitting')},
  ];
  return <div className={styles.hub} data-no-translate="">
    <header>
      <div className={styles.wrap}>
        <Link prefetch={false} href="/workspace" className={styles.brand} aria-label={t('Start page')}>
          <span><Gem size={24} strokeWidth={1.7}/></span> Rhinestone Studio
        </Link>
        <nav aria-label={t('Start page')}>
          <Link prefetch={false} href="/designs"><FolderOpen/>{t('My Designs')}</Link>
          <Link prefetch={false} href="/library"><LibraryBig/>{t('My uploads')}</Link>
          <Link prefetch={false} href="/fonts"><Type/>{t('Fonts')}</Link>
          <Link prefetch={false} href="/setup"><Ruler/>{t('Calibration')}</Link>
        </nav>
        <div className={styles.tools}>
          <LocalStatus/>
          <Link prefetch={false} href="/settings" aria-label={t('Settings')} title={t('Settings')}><Settings2 size={20}/></Link>
        </div>
      </div>
    </header>
    <div className={styles.wrap}>
      <div className={styles.title}>
        <h1>{t('What do you want to make?')}</h1>
        <Link prefetch={false} href={studio('projects','projects')}><FolderOpen size={17}/>{t('Open a Studio project')}</Link>
      </div>
      <nav className={styles.studios} aria-label={t('Studios')}>
        {studios.map(({id, icon:Icon, title, copy, href}) =>
          <Link prefetch={false} key={id} href={href}>
            <StudioArt studio={id}/>
            <div className={styles.caption}>
              <h2><Icon size={18}/>{title}<ArrowUpRight size={18}/></h2>
              <p>{copy}</p>
            </div>
          </Link>)}
      </nav>
      <section className={styles.shortcut}>
        <h2>{t('Quick start')}</h2>
        <nav aria-label={t('Quick start')}>
          {actions.map(({icon:Icon,name,description,href})=>
            <Link prefetch={false} href={href} key={href}>
              <span><Icon size={20} strokeWidth={1.8}/></span>
              <div><b>{name}</b><small>{description}</small></div>
            </Link>)}
        </nav>
      </section>
      {failed&&unified&&<p role="alert"><Link href="/studio3?tool=projects">Kontrollera säkerhetskopiorna i Studio 3</Link></p>}
      <RecentDesigns unified={unified}/>
      <details className={styles.examples}>
        <summary>{t('Examples, recovery and calibration')}<ChevronDown size={18}/></summary>
        <div><StarterGallery/><WorkspaceRecoveryPanel/></div>
      </details>
      <footer>
        {unified && <Link prefetch={false} href="/rhinestone/studio/?tool=projects"><FolderOpen size={16}/>Studio 2-arkiv</Link>}
        <Link prefetch={false} href="/designs"><FolderOpen size={16}/>{t('Projects and backups')}</Link>
        <Link prefetch={false} href="/setup"><Ruler size={16}/>{t('Setup & Calibration')}</Link>
        <SyncStatusPill className={styles.sync}/>
        <LanguageSwitch className={styles.languages}/>
      </footer>
    </div>
  </div>;
}
