import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './styles/global.css';
import { mount } from 'svelte';
import App from './App.svelte';

document.documentElement.classList.add('motion-enabled');

const target = document.getElementById('app');
if (!target) {
  throw new Error('Root element #app was not found');
}

mount(App, { target });
