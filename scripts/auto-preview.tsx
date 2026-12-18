import { createRoot } from 'react-dom/client';
import AutoStudio, { type Example } from '../app/editor/auto/AutoStudio';
declare const samples: Example[];
declare const workerSource: string;
const url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
createRoot(document.getElementById('root')!).render(<AutoStudio start={() => new Worker(url)} examples={samples} />);
