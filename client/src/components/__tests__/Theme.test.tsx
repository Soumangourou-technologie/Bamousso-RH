import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../../context/ThemeContext';

function Control() { const { theme, toggleTheme } = useTheme(); return <button onClick={toggleTheme}>{theme}</button>; }
afterEach(() => { cleanup(); localStorage.clear(); document.documentElement.className = ''; });
describe('Continuité du thème', () => {
  it('utilise le thème clair pour une nouvelle visite', () => {
    render(<ThemeProvider><Control /></ThemeProvider>);
    expect(document.documentElement.classList.contains('light')).toBe(true);
  });
  it('préserve le choix sombre existant sans migration forcée', () => {
    localStorage.setItem('theme', 'dark');
    const view = render(<ThemeProvider><Control /></ThemeProvider>);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    fireEvent.click(screen.getByRole('button'));
    expect(localStorage.getItem('theme')).toBe('light');
    view.unmount(); render(<ThemeProvider><Control /></ThemeProvider>);
    expect(document.documentElement.classList.contains('light')).toBe(true);
  });
  it('écarte un thème stocké invalide', () => {
    localStorage.setItem('theme', 'invalid');
    render(<ThemeProvider><Control /></ThemeProvider>);
    expect(document.documentElement.classList.contains('light')).toBe(true);
  });
});
