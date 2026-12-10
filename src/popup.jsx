import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.jsx';
import { Upgrade } from './features/upgrade/Upgrade.jsx';
import './popup.css';

const oldVersion = /^1\.[0-3]\./.test(chrome.runtime.getManifest().version);
createRoot(document.getElementById('root')).render(oldVersion ? <Upgrade /> : <App />);
