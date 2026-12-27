import { studio3Default, studio3Title } from '../lib/studioRoutes';
import Archive, { metadata as archiveMetadata } from './studio/page';
import PrivateEntry from './PrivateEntry';

export const metadata = studio3Default
  ? { title: studio3Title, robots: { index: false, follow: false } }
  : archiveMetadata;

export default function StudioEntry() {
  return studio3Default ? <PrivateEntry /> : <Archive />;
}
