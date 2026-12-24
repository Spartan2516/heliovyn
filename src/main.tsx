import '@fontsource-variable/hanken-grotesk/wght.css';
import '@fontsource-variable/jost/wght.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, type Start } from './app/App';
import { registerServiceWorker } from './pwa/register';
import { EXAMPLES } from './rooms/examples';
import { blankRoom, type Room } from './rooms/model';
import { loadPreferences, loadRooms } from './rooms/store';
import { localUnits } from './rooms/units';
import { ErrorBoundary } from './ui/ErrorBoundary';

async function prepare(): Promise<Start> {
  const first: Room = EXAMPLES[0]?.room ?? blankRoom();
  try {
    const [library, preferences] = await Promise.all([loadRooms(), loadPreferences()]);
    const candidates = [...library, ...EXAMPLES.map((e) => e.room)];
    return {
      room: candidates.find((r) => r.id === preferences.lastRoom) ?? first,
      library,
      units: preferences.units ?? localUnits(),
      storageWorks: true,
    };
  } catch {
    return { room: first, library: [], units: localUnits(), storageWorks: false };
  }
}

const root = document.getElementById('root');
if (!root) throw new Error('The page is missing its root element.');
const start = await prepare();
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App start={start} />
    </ErrorBoundary>
  </StrictMode>,
);
registerServiceWorker();
