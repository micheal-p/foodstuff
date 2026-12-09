import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter';
import './styles.css';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { LocationProvider } from './context/LocationContext';
import { SeasonProvider } from './context/SeasonContext';
import { registerWorker } from './lib/push';
import { installKeyboardHelper } from './lib/keyboard';

installKeyboardHelper();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <SeasonProvider>
          <LocationProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </LocationProvider>
        </SeasonProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

// The service worker only shows notifications (no offline caching), so it's safe to register on every visit.
window.addEventListener('load', () => { registerWorker(); });
