import { mount } from 'svelte';
import App from './App.svelte';
import './style.css';
import './analytics';
import { localizePageMetadata } from './page-metadata';

localizePageMetadata('app');
const target = document.getElementById('app')!;
// Replace the static intro that index.html provides for readers without JavaScript.
target.replaceChildren();
mount(App, { target });
