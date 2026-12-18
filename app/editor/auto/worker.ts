import { compute } from './compute';
self.onmessage = async e => {
  try { self.postMessage({ value: await compute(e.data) }); }
  catch (error) { self.postMessage({ error: error instanceof Error ? error.message : 'Beräkningen avbröts.' }); }
};
