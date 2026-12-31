import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

const container = document.getElementById('root');

if (!container) {
  document.body.innerHTML =
    '<div class="boot-fallback">The booth UI could not start: #root is missing from index.html.</div>';
} else {
  try {
    createRoot(container).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  } catch (error) {
    console.error('[booth] failed to mount', error);
    container.innerHTML =
      '<div class="boot-fallback">The booth UI failed to start. Reload the page or ask the event staff.</div>';
  }
}
