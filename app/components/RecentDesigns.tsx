'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Box, Clock3, Gem, Shirt, Search, SwatchBook } from 'lucide-react';
import { LocalStorageTemplateLibraryRepository } from '@/src/lib/rhinestone-engine/index';
import { getDesignArchived, readWorkspaceVault } from '../lib/workspaceVault';
import { buildRecentDesigns, type RecentDesign } from '../lib/recentDesigns';
import { readLayouts } from '../combine/layoutStorage';
import { readPlans } from '../garment/measuredPlans';
import { readStudio2Local } from '../lib/studio2Local';
import { useLanguage, useT } from '../lib/i18n';
import styles from '../workspace/workspace.module.css';

const studios = {
  rhinestone: { name: 'Rhinestone', Icon: Gem },
  htv: { name: 'HTV', Icon: SwatchBook },
  combine: { name:'Vinyl and stones', Icon: SwatchBook },
  garment: { name: 'Garment', Icon: Shirt },
  papercraft: { name: 'Papercraft', Icon: Box },
};

export default function RecentDesigns({unified=false}: {unified?:boolean}) {
  const t = useT();
  const language = useLanguage();
  const [designs, setDesigns] = useState<RecentDesign[] | null>(null);
  const [issue, setIssue] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let generation = 0;
    let timer: number;
    async function load() {
      const ticket = ++generation;
      const [local, templates, drafts] = await Promise.allSettled([
        readStudio2Local(), new LocalStorageTemplateLibraryRepository().list(),
        unified ? import('../studio3/storage').then(m=>m.listDrafts()) : [],
      ]);
      if (generation !== ticket) return;
      const vault = readWorkspaceVault();
      const saved = templates.status === 'fulfilled' ? templates.value.userTemplates : [];
      const archivedKeys = new Set(saved.filter(d => getDesignArchived(vault, 'rhinestone:' + d.templateId))
        .map(d => 'rhinestone:' + d.templateId));
      setIssue(drafts.status === 'rejected' || templates.status === 'rejected' || local.status === 'rejected' || local.value.unreadable);
      setDesigns(buildRecentDesigns({
        studio3Drafts: drafts.status === 'fulfilled' ? drafts.value : [],
        rhinestoneDesigns: saved, htvDesigns: vault.htvDesigns, papercraftDesigns: vault.papercraftDesigns, archivedKeys,
        layouts: readLayouts(), plans: readPlans(), studio2Designs: vault.studio2Designs, studio2Local: local.status === 'fulfilled' ? local.value.projects : [],
      }, Infinity));
    }
    function refresh() {
      clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => void load().catch(() => setIssue(true)), 50);
    }
    refresh();
    const events = ['focus', 'pageshow', 'storage', 'studio2-projects-changed'];
    events.forEach(event => window.addEventListener(event, refresh));
    document.addEventListener('visibilitychange', refresh);
    return () => {
      generation++;
      clearTimeout(timer);
      events.forEach(event => window.removeEventListener(event, refresh));
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [unified]);

  const key = query.trim().toLocaleLowerCase();
  const shown = (designs ?? []).filter(d => (d.name + ' ' + studios[d.studio].name + (d.key.startsWith('studio3:') ? ' Studio 3' : d.studio === 'garment' ? ' plagg' : '')).toLocaleLowerCase().includes(key))
    .slice(0, key ? 12 : 4);
  const format = new Intl.DateTimeFormat(language === 'sv' ? 'sv-SE' : 'en-GB',
    {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  return (
    <section aria-labelledby="recent-designs-heading" className={styles.recent}>
      <div className={styles.heading}>
        <h2 id="recent-designs-heading">{t('Recent projects')}</h2>
        {!!designs?.length && <label><Search size={16}/>
          <input type="search" value={query} onChange={ev => setQuery(ev.target.value)}
            aria-label={t('Find a project or studio')} placeholder={t('Find a project or studio')}/></label>}
        {unified && <Link prefetch={false} href="/studio3?tool=projects">Alla Studio 3-projekt <ArrowUpRight size={16}/></Link>}
        <Link prefetch={false} href="/designs">{unified ? 'Övriga projekt' : t('All projects')} <ArrowUpRight size={16}/></Link>
      </div>
      {issue && <p role="alert">{t('Some projects could not be read. Check the project list in each studio.')}</p>}
      {shown.length ? <ul>
        {shown.map(design => {
          const { name, Icon } = studios[design.studio];
          return <li key={design.key}>
            <Link prefetch={false} href={design.href} data-studio={design.studio}>
              <span aria-hidden="true">
                {design.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local data: preview
                  <img src={design.thumbnail} alt="" />
                ) : <Icon size={28} strokeWidth={1.6} />}
              </span>
              <div><b title={design.name}>{design.name}</b>
                <small>{design.key.startsWith('studio3:') ? 'Rhinestone Studio 3' : unified && design.key.startsWith('studio2:') ? 'Studio 2 · arkiv' : design.studio === 'garment' ? t('Garment Studio') : design.studio === 'combine' ? t('Vinyl and stones') : name}</small>
                <time dateTime={design.updatedAt}>{Number.isFinite(Date.parse(design.updatedAt)) && format.format(new Date(design.updatedAt))}</time>
              </div>
            </Link>
          </li>;
        })}
      </ul> : <div className={styles.empty}>
        <Clock3 size={22} />
        <span>{query ? t('No matching projects') : !designs && !issue ? t('Loading projects…') :
          t('Saved projects from this browser will appear here.')}</span>
        {query && <button type="button" onClick={()=>setQuery('')}>{t('Clear search')}</button>}
      </div>}
    </section>
  );
}
