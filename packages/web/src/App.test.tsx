import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './App.js';

describe('Web App Component', () => {
  it('renders without crashing', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('Valopankki');
    expect(html).toContain('Riihimäen seurakunta');
  });
});
