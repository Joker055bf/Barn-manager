/** @type {import('tailwindcss').Config} */

// Every colour below reads a CSS variable defined in index.css (":root" = the design tokens), so
// the palette lives in one place. Channels are stored as "R G B" so Tailwind's opacity modifiers
// (bg-brand-500/10) keep working.
const scale = (name, steps) =>
    Object.fromEntries(steps.map((s) => [s, `rgb(var(--${name}-${s}) / <alpha-value>)`]));
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

export default {
    darkMode: 'class',
    content: [
        "./index.html",
        "./*.{js,ts,jsx,tsx}",
        "./components/**/*.{js,ts,jsx,tsx}",
        "./utils/**/*.{js,ts,jsx,tsx}",
        "./services/**/*.{js,ts,jsx,tsx}",
        "./constants/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['"Readex Pro"', 'Tajawal', 'system-ui', 'sans-serif'],
            },
            colors: {
                // Coffee brown — the brand.
                brand: scale('brand', STEPS),
                // Warm sand neutrals (light UI) — replaces Tailwind's cool grays.
                gray: scale('sand', STEPS),
                // Espresso darks (dark UI) — the app's dark: classes use slate.
                slate: scale('night', STEPS),
                // Caramel accent — used for highlights and as the dark-mode brand.
                orange: scale('caramel', STEPS),
                // Sand paper surfaces.
                paper: {
                    DEFAULT: 'rgb(var(--paper) / <alpha-value>)',
                    tint: 'rgb(var(--paper-tint) / <alpha-value>)',
                    edge: 'rgb(var(--paper-edge) / <alpha-value>)',
                },
            },
            borderRadius: {
                card: 'var(--radius-card)',
                sheet: 'var(--radius-sheet)',
            },
            boxShadow: {
                sm: 'var(--shadow-1)',
                DEFAULT: 'var(--shadow-1)',
                md: 'var(--shadow-2)',
                lg: 'var(--shadow-3)',
                xl: 'var(--shadow-3)',
                '2xl': 'var(--shadow-4)',
                'premium-sm': 'var(--shadow-1)',
                premium: 'var(--shadow-3)',
                brand: 'var(--shadow-brand)',
            },
            transitionTimingFunction: {
                DEFAULT: 'var(--ease-out)',
                out: 'var(--ease-out)',
                spring: 'var(--ease-spring)',
            },
        },
    },
    plugins: [],
}
