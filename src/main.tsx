import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { chargerReferentiels } from './lib/referentiels';

// Les libellés des postes et niveaux doivent être connus avant le premier affichage
chargerReferentiels().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});
